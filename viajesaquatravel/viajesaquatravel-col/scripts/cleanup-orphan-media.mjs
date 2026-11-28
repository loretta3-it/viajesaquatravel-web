#!/usr/bin/env node
/**
 * Limpieza de archivos huérfanos en Firebase Storage (carpeta media/).
 *
 * Compara los objetos de Storage contra TODAS las URLs referenciadas en Firestore
 * (destinations, offers, aquawoman_retreats, services, banners y, por seguridad, settings:
 * logos/portadas de agencia o AquaWoman no deben borrarse aunque no estén en las 5 colecciones).
 * Se escanean todos los documentos, también borradores y pausados.
 *
 * Por defecto es DRY-RUN: solo lista huérfanos y el espacio que liberarían.
 * Solo borra si se pasa --execute.
 *
 * Uso:
 *   node scripts/cleanup-orphan-media.mjs                    # simulación
 *   node scripts/cleanup-orphan-media.mjs --execute          # borra de verdad
 *
 * Opciones:
 *   --prefix <ruta/>        Carpeta a revisar (por defecto "media/")
 *   --min-age-hours <n>     No toca archivos más recientes que n horas (por defecto 24): protege
 *                           subidas hechas en el editor que todavía no se han guardado.
 *   --execute               Habilita el borrado real
 *
 * Credenciales: ver scripts/_shared.mjs (variables de entorno; nunca en el repo).
 */
import {
  extractStoragePaths,
  fail,
  formatBytes,
  getArgValue,
  hasFlag,
  initFirebaseAdmin,
} from './_shared.mjs';

const COLLECTIONS = ['destinations', 'offers', 'aquawoman_retreats', 'services', 'banners', 'settings'];
const execute = hasFlag('--execute');
const prefix = getArgValue('--prefix', 'media/');
const minAgeHours = Number(getArgValue('--min-age-hours', '24'));
const DELETE_CONCURRENCY = 10;

if (!prefix.endsWith('/')) fail('--prefix debe terminar en "/" (ej. media/).');
if (!Number.isFinite(minAgeHours) || minAgeHours < 0) fail('--min-age-hours debe ser un número >= 0.');

const { bucket, db, projectId } = await initFirebaseAdmin();

console.log(`Proyecto: ${projectId} | Bucket: ${bucket.name} | Prefijo: ${prefix}`);
console.log(`Modo: ${execute ? 'EJECUCIÓN REAL (--execute)' : 'DRY-RUN (no se borra nada)'}\n`);

// 1) Referencias en Firestore
const bucketNames = [bucket.name, `${projectId}.appspot.com`, `${projectId}.firebasestorage.app`];
const referenced = new Set();
let docsScanned = 0;

for (const collectionName of COLLECTIONS) {
  const snapshot = await db.collection(collectionName).get();
  docsScanned += snapshot.size;
  for (const docSnap of snapshot.docs) {
    for (const storagePath of extractStoragePaths(docSnap.data(), { bucketNames, plainPrefixes: [prefix] })) {
      referenced.add(storagePath);
    }
  }
  console.log(`  ${collectionName.padEnd(20)} ${String(snapshot.size).padStart(4)} documentos`);
}
console.log(`\nDocumentos escaneados: ${docsScanned} | Rutas de Storage referenciadas: ${referenced.size}`);

// 2) Archivos en Storage
const storedFiles = [];
let pageToken;
do {
  const [files, nextQuery] = await bucket.getFiles({
    prefix,
    autoPaginate: false,
    maxResults: 1000,
    pageToken,
  });
  for (const file of files) {
    if (file.name.endsWith('/')) continue; // marcador de carpeta
    storedFiles.push({
      file,
      name: file.name,
      size: Number(file.metadata.size || 0),
      createdMs: Date.parse(file.metadata.timeCreated || '') || 0,
    });
  }
  pageToken = nextQuery?.pageToken;
} while (pageToken);

// Salvaguarda: una lectura vacía de Firestore (proyecto/permisos equivocados) marcaría TODO como huérfano.
if (execute && (docsScanned === 0 || referenced.size === 0)) {
  fail(
    'Firestore no devolvió documentos o referencias. Se aborta el borrado para evitar eliminar archivos en uso. ' +
      'Verifica el proyecto de la cuenta de servicio y los permisos.'
  );
}

// 3) Clasificación
const cutoffMs = Date.now() - minAgeHours * 3600 * 1000;
const orphans = [];
const tooRecent = [];
let usedBytes = 0;
let usedCount = 0;

for (const item of storedFiles) {
  if (referenced.has(item.name)) {
    usedBytes += item.size;
    usedCount += 1;
  } else if (item.createdMs > cutoffMs) {
    tooRecent.push(item);
  } else {
    orphans.push(item);
  }
}

const storedPaths = new Set(storedFiles.map((item) => item.name));
const missing = [...referenced].filter((p) => p.startsWith(prefix) && !storedPaths.has(p));

const orphanBytes = orphans.reduce((sum, item) => sum + item.size, 0);
const recentBytes = tooRecent.reduce((sum, item) => sum + item.size, 0);

console.log(`\nArchivos en ${prefix}: ${storedFiles.length}`);
console.log(`  En uso:                 ${usedCount} (${formatBytes(usedBytes)})`);
console.log(`  Recientes (< ${minAgeHours} h):     ${tooRecent.length} (${formatBytes(recentBytes)}) — se conservan`);
console.log(`  HUÉRFANOS:              ${orphans.length} (${formatBytes(orphanBytes)})`);

if (orphans.length > 0) {
  console.log('\nHuérfanos (más pesados primero):');
  for (const item of [...orphans].sort((a, b) => b.size - a.size)) {
    const created = item.createdMs ? new Date(item.createdMs).toISOString().slice(0, 10) : 'sin fecha';
    console.log(`  ${(item.size / 1024 ** 2).toFixed(2).padStart(9)} MB  ${created}  ${item.name}`);
  }
}

if (missing.length > 0) {
  console.log(`\nAVISO: ${missing.length} ruta(s) referenciadas en Firestore NO existen en Storage (imágenes rotas):`);
  missing.slice(0, 20).forEach((p) => console.log(`  - ${p}`));
  if (missing.length > 20) console.log(`  ... y ${missing.length - 20} más`);
}

if (orphans.length === 0) {
  console.log('\nNada que limpiar.');
  process.exit(0);
}

if (!execute) {
  console.log(`\nDRY-RUN: se liberarían ${formatBytes(orphanBytes)} al borrar ${orphans.length} archivo(s).`);
  console.log('Para borrar de verdad vuelve a correr el script con --execute.');
  process.exit(0);
}

// 4) Borrado real
console.log(`\nBorrando ${orphans.length} archivo(s)...`);
let deleted = 0;
let deletedBytes = 0;
const failures = [];
const queue = [...orphans];

const worker = async () => {
  while (queue.length > 0) {
    const item = queue.pop();
    try {
      await item.file.delete({ ignoreNotFound: true });
      deleted += 1;
      deletedBytes += item.size;
    } catch (error) {
      failures.push({ name: item.name, message: error?.message || String(error) });
    }
  }
};

await Promise.all(Array.from({ length: DELETE_CONCURRENCY }, worker));

console.log(`\nEliminados: ${deleted}/${orphans.length} — espacio liberado: ${formatBytes(deletedBytes)}`);
if (failures.length > 0) {
  console.error(`Fallaron ${failures.length}:`);
  failures.forEach((f) => console.error(`  - ${f.name}: ${f.message}`));
  process.exit(1);
}
