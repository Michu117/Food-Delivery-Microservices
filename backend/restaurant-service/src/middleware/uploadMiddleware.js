// backend/restaurant-service/src/middleware/uploadMiddleware.js
import multer from 'multer';

// Las imágenes llegan en memoria y guardarImagen() decide dónde escribirlas:
// así la ruta de guardado queda centralizada (hoy uploads/, mañana Blob).
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const permitidos = ['image/jpeg', 'image/png', 'image/webp'];
    if (permitidos.includes(file.mimetype)) {
      cb(null, true);
    } else {
      // MulterError para que server.js lo responda con 400 y no 500.
      const error = new multer.MulterError('LIMIT_UNEXPECTED_FILE');
      error.message = 'Solo se permiten imágenes .jpg, .jpeg, .png o .webp.';
      cb(error);
    }
  },
});

export default upload;
