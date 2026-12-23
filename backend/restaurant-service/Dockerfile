# Etapa 1: instalacion de dependencias
FROM node:20-alpine AS dependencies
WORKDIR /app/restaurant-service

COPY restaurant-service/package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY common/package*.json /app/common/
RUN cd /app/common && npm ci --omit=dev --no-audit --no-fund

# Etapa 2: ejecucion
FROM node:20-alpine AS runtime
WORKDIR /app/restaurant-service
ENV NODE_ENV=production PORT=5002

COPY --from=dependencies /app/restaurant-service/node_modules ./node_modules
COPY --from=dependencies /app/common/node_modules /app/common/node_modules

COPY common /app/common
COPY restaurant-service/ ./

RUN mkdir -p uploads && chown node:node uploads

USER node
EXPOSE 5002

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://localhost:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/server.js"]
