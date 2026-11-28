import fs from 'node:fs';
import path from 'node:path';
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function getArgValue(flag) {
  const index = process.argv.indexOf(flag);
  if (index === -1 || index + 1 >= process.argv.length) return '';
  return process.argv[index + 1];
}

const targetEmail = getArgValue('--email') || process.env.ADMIN_EMAIL || '';
const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || getArgValue('--key') || '';

if (!targetEmail) {
  console.error('Error: Debes indicar el correo con --email admin@viajesaquatravel.com');
  process.exit(1);
}

if (!keyPath) {
  console.error(
    'Error: Define la variable de entorno GOOGLE_APPLICATION_CREDENTIALS apuntando a tu archivo .json fuera del repositorio.'
  );
  process.exit(1);
}

const resolvedKeyPath = path.resolve(keyPath);
if (!fs.existsSync(resolvedKeyPath)) {
  console.error(`Error: No se encontró el archivo de credenciales en: ${resolvedKeyPath}`);
  process.exit(1);
}

const serviceAccount = JSON.parse(fs.readFileSync(resolvedKeyPath, 'utf8'));

initializeApp({
  credential: cert(serviceAccount),
});

const auth = getAuth();

try {
  const user = await auth.getUserByEmail(targetEmail);
  const currentClaims = user.customClaims || {};

  await auth.setCustomUserClaims(user.uid, {
    ...currentClaims,
    admin: true,
  });

  const updatedUser = await auth.getUser(user.uid);
  console.log('Custom Claim asignado correctamente.');
  console.log(`UID:    ${updatedUser.uid}`);
  console.log(`Email:  ${updatedUser.email}`);
  console.log(`Claims: ${JSON.stringify(updatedUser.customClaims)}`);
} catch (error) {
  console.error('Error asignando Custom Claim:', error.message);
  process.exit(1);
}