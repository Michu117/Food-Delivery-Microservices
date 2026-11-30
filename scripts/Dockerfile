# Imagen del seed: corre una vez y termina (restart: "no" en compose).
FROM node:20-alpine
WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY seed.js .
CMD ["node", "seed.js"]
