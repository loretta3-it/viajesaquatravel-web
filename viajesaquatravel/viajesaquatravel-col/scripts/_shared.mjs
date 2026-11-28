/**
 * Utilidades compartidas por los scripts de protección de caja (Firebase Admin SDK).
 *
 * CREDENCIALES (nunca en código ni en el repo). Se lee UNA de estas variables de entorno:
 *   - FIREBASE_SERVICE_ACCOUNT_JSON       JSON de la cuenta de servicio (texto plano o base64)
 *   - GOOGLE_APPLICATION_CREDENTIALS      ruta a un .json guardado FUERA del repositorio
 *
 * BUCKET (opcional): FIREBASE_STORAGE_BUCKET. Si no se define, se prueba
 *   <project_id>.firebasestorage.app y luego <project_id>.appspot.com.
 */
import fs from 'node:fs';
import path from 'node:path';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

export function fail(message) {
  console.error(`\nError: ${message}`);
  process.exit(1);
}

export function hasFlag(flag) {
  return process.argv.includes(flag);
}

export function getArgValue(flag, fallback = '') {
  const index = process.argv.indexOf(flag);
  if (index === -1 || index + 1 >= process.argv.length) return fallback;
  return process.argv[index + 1];
}

function loadServiceAccount() {
  const inline = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (inline && inline.trim()) {
    try {
      const text = inline.trim().startsWith('{')
        ? inline
        : Buffer.from(inline.trim(), 'base64').toString('utf8');
      return JSON.parse(text);
    } catch {
      fail('FIREBASE_SERVICE_ACCOUNT_JSON no es un JSON válido (ni base64 de un JSON).');
    }
  }

  const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (keyPath && keyPath.trim()) {
    const resolved = path.resolve(keyPath.trim());
    if (!fs.existsSync(resolved)) {
      fail(`No se encontró el archivo de credenciales en: ${resolved}`);
    }
    try {
      return JSON.parse(fs.readFileSync(resolved, 'utf8'));
    } catch {
      fail(`El archivo de credenciales no es un JSON válido: ${resolved}`);
    }
  }

  return fail(
    'Define FIREBASE_SERVICE_ACCOUNT_JSON o GOOGLE_APPLICATION_CREDENTIALS (ruta a un .json fuera del repo).'
  );
}

/** Inicializa Firebase Admin y resuelve el bucket por defecto. */
export async function initFirebaseAdmin() {
  const serviceAccount = loadServiceAccount();
  const projectId = serviceAccount.project_id;
  if (!projectId) fail('La cuenta de servicio no incluye project_id.');

  const app = initializeApp({ credential: cert(serviceAccount), projectId });
  const storage = getStorage(app);

  const candidates = [
    process.env.FIREBASE_STORAGE_BUCKET,
    `${projectId}.firebasestorage.app`,
    `${projectId}.appspot.com`,
  ].filter(Boolean);

  let bucket = null;
  for (const name of candidates) {
    const candidate = storage.bucket(name);
    try {
      const [exists] = await candidate.exists();
      if (exists) {
        bucket = candidate;
        break;
      }
    } catch {
      // Se prueba el siguiente candidato.
    }
  }

  if (!bucket) {
    fail(
      `No se pudo acceder al bucket. Probé: ${candidates.join(', ')}. ` +
        'Define FIREBASE_STORAGE_BUCKET y verifica que la cuenta de servicio tenga rol de Storage.'
    );
  }

  return { app, projectId, bucket, db: getFirestore(app) };
}

export function formatBytes(bytes) {
  const mb = bytes / 1024 ** 2;
  const gb = bytes / 1024 ** 3;
  return `${mb.toFixed(2)} MB (${gb.toFixed(3)} GB)`;
}

/**
 * Extrae rutas de objetos de Storage referenciadas dentro de cualquier valor (string, array u objeto anidado).
 * Reconoce: URLs de firebasestorage.googleapis.com, storage.googleapis.com, <bucket>.storage.googleapis.com,
 * gs://bucket/ruta y rutas planas que empiecen por uno de `plainPrefixes` (ej. "media/").
 *
 * @param {unknown} value
 * @param {{ bucketNames: string[], plainPrefixes?: string[] }} options
 * @returns {Set<string>} rutas decodificadas (sin querystring)
 */
export function extractStoragePaths(value, { bucketNames, plainPrefixes = ['media/'] }) {
  const found = new Set();
  const buckets = new Set(bucketNames);

  const add = (bucket, rawPath) => {
    if (bucket && !buckets.has(bucket)) return;
    try {
      const decoded = decodeURIComponent(rawPath).replace(/^\/+/, '');
      if (decoded) found.add(decoded);
    } catch {
      found.add(String(rawPath).replace(/^\/+/, ''));
    }
  };

  const scanString = (text) => {
    for (const m of text.matchAll(/https?:\/\/firebasestorage\.googleapis\.com\/v0\/b\/([^/\s"'<>]+)\/o\/([^?\s"'<>]+)/gi)) {
      add(m[1], m[2]);
    }
    for (const m of text.matchAll(/https?:\/\/storage\.googleapis\.com\/([^/\s"'<>]+)\/([^?\s"'<>]+)/gi)) {
      add(m[1], m[2]);
    }
    for (const m of text.matchAll(/https?:\/\/([a-z0-9._-]+)\.storage\.googleapis\.com\/([^?\s"'<>]+)/gi)) {
      add(m[1], m[2]);
    }
    for (const m of text.matchAll(/gs:\/\/([^/\s"'<>]+)\/([^\s"'<>]+)/gi)) {
      add(m[1], m[2]);
    }
    const trimmed = text.trim();
    if (plainPrefixes.some((prefix) => trimmed.startsWith(prefix)) && !/\s/.test(trimmed)) {
      add(null, trimmed);
    }
  };

  const walk = (node) => {
    if (typeof node === 'string') {
      scanString(node);
    } else if (Array.isArray(node)) {
      node.forEach(walk);
    } else if (node && typeof node === 'object') {
      // Los Timestamp/GeoPoint/DocumentReference de Firestore no contienen URLs; se recorren solo objetos planos.
      const proto = Object.getPrototypeOf(node);
      if (proto === Object.prototype || proto === null) {
        Object.values(node).forEach(walk);
      }
    }
  };

  walk(value);
  return found;
}
