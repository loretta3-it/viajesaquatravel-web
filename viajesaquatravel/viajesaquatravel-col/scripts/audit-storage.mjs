#!/usr/bin/env node
/**
 * Auditoría de consumo de Firebase Storage (solo lectura).
 *
 * Uso:
 *   FIREBASE_SERVICE_ACCOUNT_JSON='{"type":"service_account",...}' node scripts/audit-storage.mjs
 *   GOOGLE_APPLICATION_CREDENTIALS=/ruta/fuera/del/repo/key.json node scripts/audit-storage.mjs
 *
 * Opciones:
 *   --limit-gb <n>     Límite gratuito de referencia (por defecto 5)
 *   --top <n>          Cuántos archivos pesados listar (por defecto 10)
 *   --fail-over <pct>  Sale con código 2 si el uso supera ese porcentaje (útil en CI/cron)
 *
 * Nota: mide los objetos VIGENTES. Versiones antiguas o retención de borrado temporal (soft delete)
 * del bucket pueden sumar almacenamiento facturable que este conteo no incluye.
 */
import { fail, formatBytes, getArgValue, initFirebaseAdmin } from './_shared.mjs';

const limitGb = Number(getArgValue('--limit-gb', '5'));
const topN = Number(getArgValue('--top', '10'));
const failOver = getArgValue('--fail-over', '');

if (!Number.isFinite(limitGb) || limitGb <= 0) fail('--limit-gb debe ser un número positivo.');
if (!Number.isInteger(topN) || topN < 0) fail('--top debe ser un entero >= 0.');

const { bucket, projectId } = await initFirebaseAdmin();

let pageToken;
let totalBytes = 0;
let fileCount = 0;
let folderMarkers = 0;
const byFolder = new Map();
const byKind = new Map();
const biggest = [];

const bump = (map, key, size) => {
  const current = map.get(key) || { count: 0, bytes: 0 };
  current.count += 1;
  current.bytes += size;
  map.set(key, current);
};

do {
  const [files, nextQuery] = await bucket.getFiles({
    autoPaginate: false,
    maxResults: 1000,
    pageToken,
  });

  for (const file of files) {
    const size = Number(file.metadata.size || 0);

    if (file.name.endsWith('/') && size === 0) {
      folderMarkers += 1; // marcador de carpeta creado desde la consola
      continue;
    }

    totalBytes += size;
    fileCount += 1;

    const topFolder = file.name.includes('/') ? `${file.name.split('/')[0]}/` : '(raíz)';
    bump(byFolder, topFolder, size);

    const contentType = String(file.metadata.contentType || 'desconocido');
    bump(byKind, contentType.split('/')[0], size);

    biggest.push({ name: file.name, size });
    biggest.sort((a, b) => b.size - a.size);
    if (biggest.length > topN) biggest.length = topN;
  }

  pageToken = nextQuery?.pageToken;
} while (pageToken);

const limitBytes = limitGb * 1024 ** 3;
const percentUsed = (totalBytes / limitBytes) * 100;
const status = percentUsed >= 90 ? 'CRÍTICO (>= 90 %)' : percentUsed >= 70 ? 'ATENCIÓN (>= 70 %)' : 'OK';

const printGroup = (title, map) => {
  console.log(`\n${title}`);
  const rows = [...map.entries()].sort((a, b) => b[1].bytes - a[1].bytes);
  if (rows.length === 0) console.log('  (sin datos)');
  for (const [key, { count, bytes }] of rows) {
    console.log(`  ${key.padEnd(18)} ${String(count).padStart(6)} archivos   ${formatBytes(bytes)}`);
  }
};

console.log('=== Auditoría de Firebase Storage ===');
console.log(`Proyecto:         ${projectId}`);
console.log(`Bucket:           ${bucket.name}`);
console.log(`Archivos:         ${fileCount}${folderMarkers ? ` (más ${folderMarkers} marcadores de carpeta ignorados)` : ''}`);
console.log(`Peso total:       ${formatBytes(totalBytes)}`);
console.log(`Límite gratuito:  ${limitGb} GB`);
console.log(`Porcentaje usado: ${percentUsed.toFixed(2)} %   [${status}]`);
console.log(`Disponible:       ${formatBytes(Math.max(limitBytes - totalBytes, 0))}`);

printGroup('Por carpeta raíz:', byFolder);
printGroup('Por tipo de contenido:', byKind);

if (topN > 0) {
  console.log(`\nTop ${biggest.length} archivos más pesados:`);
  for (const { name, size } of biggest) {
    console.log(`  ${(size / 1024 ** 2).toFixed(2).padStart(9)} MB   ${name}`);
  }
}

if (failOver !== '') {
  const threshold = Number(failOver);
  if (!Number.isFinite(threshold)) fail('--fail-over debe ser un número (porcentaje).');
  if (percentUsed > threshold) {
    console.error(`\nUso (${percentUsed.toFixed(2)} %) supera el umbral ${threshold} %.`);
    process.exit(2);
  }
}
