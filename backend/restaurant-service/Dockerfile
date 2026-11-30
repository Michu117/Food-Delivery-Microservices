# Imagen de producción para Azure Container Apps y Docker Compose.
# El contexto de build es `backend/` para que entre `common/` (middlewares
# compartidos: verificarToken y verificarInterno).
FROM node:20-slim
WORKDIR /app/restaurant-service
ENV NODE_ENV=production
ENV PORT=5002

# Dependencias primero (aprovecha la caché de capas)
COPY restaurant-service/package*.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force

# Rutas relativas idénticas a las del repositorio: desde /app/restaurant-service
# se require '../common/...' igual que desde backend/restaurant-service. `common`
# vive fuera del node_modules del servicio, así que instala las suyas.
COPY common /app/common
RUN cd /app/common && npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY restaurant-service/ ./

# Carpeta para imágenes subidas (almacenamiento efímero del contenedor).
# En Compose se monta un volumen encima; en la primera creación Docker copia
# aquí las imágenes seed-*.jpg que trae la imagen.
RUN mkdir -p uploads && chown node:node uploads
USER node
EXPOSE 5002
CMD ["node", "src/server.js"]
