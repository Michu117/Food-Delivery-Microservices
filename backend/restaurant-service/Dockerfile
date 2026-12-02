# Imagen de producción para Azure Container Apps y Docker Compose.
# Contexto de build: `backend/`, para que entre `common/` (verificarToken y
# verificarInterno). Se conserva la estructura del repositorio: desde
# /app/restaurant-service se importa '../common/...' igual que en backend/.
FROM node:20-slim
WORKDIR /app/restaurant-service
ENV NODE_ENV=production PORT=5002

# Dependencias primero (aprovecha la caché de capas).
COPY restaurant-service/package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

# `common` vive fuera del node_modules del servicio: instala las suyas.
COPY common/package*.json /app/common/
RUN cd /app/common && npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY common /app/common

COPY restaurant-service/ ./

# Imágenes subidas. En Compose se monta un volumen encima y, al crearlo,
# Docker copia aquí las imágenes seed-*.jpg que trae la imagen.
RUN mkdir -p uploads && chown node:node uploads
USER node
EXPOSE 5002
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://localhost:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "src/server.js"]
