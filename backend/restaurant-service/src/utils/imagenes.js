// backend/restaurant-service/src/utils/imagenes.js
//
// Único punto donde se guardan las imágenes de locales y platos. Hoy escribe
// en disco dentro de `uploads/`; al pasar a Blob Storage (Unidad 2) solo hay
// que cambiar el interior de guardarImagen().
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

// Debe coincidir con el volumen que se monta en docker-compose.yml.
export const DIR_UPLOADS = process.env.UPLOADS_DIR || path.join(process.cwd(), 'uploads');

// Prefijo con el que se sirven las imágenes (express.static).
export const RUTA_UPLOADS = '/uploads';

const EXTENSIONES = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const EXTENSIONES_POR_MIME = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function extensionDe(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (EXTENSIONES.has(ext)) return ext;
  return EXTENSIONES_POR_MIME[file.mimetype] || '.jpg';
}

// Recibe un archivo de multer (memoryStorage) y lo escribe en DIR_UPLOADS.
// Devuelve la ruta pública, p. ej. /uploads/1764500000000-ab12cd34ef56.jpg,
// o null si no había archivo.
export async function guardarImagen(file) {
  if (!file || !file.buffer) return null;

  const nombre = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${extensionDe(file)}`;
  await fs.mkdir(DIR_UPLOADS, { recursive: true });
  await fs.writeFile(path.join(DIR_UPLOADS, nombre), file.buffer);

  return `${RUTA_UPLOADS}/${nombre}`;
}
