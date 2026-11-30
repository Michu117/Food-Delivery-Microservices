# Imagen de producción para Azure Container Apps y Docker Compose.
# El contexto de build es `backend/` para que entre `common/` (middlewares
# compartidos: verificarToken y verificarInterno).
FROM node:20-slim
WORKDIR /app/auth-service
ENV NODE_ENV=production
ENV PORT=5001

# Dependencias primero (aprovecha la caché de capas)
COPY auth-service/package*.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force

# Rutas relativas idénticas a las del repositorio: desde /app/auth-service
# se require '../common/...' igual que desde backend/auth-service. `common`
# vive fuera del node_modules del servicio, así que instala las suyas.
COPY common /app/common
RUN cd /app/common && npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY auth-service/ ./

USER node
EXPOSE 5001
CMD ["node", "server.js"]
