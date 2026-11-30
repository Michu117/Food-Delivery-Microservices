# frontend/Dockerfile — build de producción (CRA) servido con Nginx.
# Solo se usa en Docker Compose; en Azure el frontend se publica en Storage
# desde GitHub Actions (.github/workflows/deploy-frontends.yml).

FROM node:20 AS build
WORKDIR /app

# La URL pública del gateway y la clave publicable de Stripe se inyectan en el
# momento del build (las variables REACT_APP_* se sustituyen al compilar).
ARG REACT_APP_API_URL=http://localhost:8080
ARG REACT_APP_STRIPE_PUBLISHABLE_KEY=
ENV REACT_APP_API_URL=$REACT_APP_API_URL \
    REACT_APP_STRIPE_PUBLISHABLE_KEY=$REACT_APP_STRIPE_PUBLISHABLE_KEY \
    CI=false

COPY package*.json ./
RUN npm ci --legacy-peer-deps || npm install --legacy-peer-deps

COPY . .
RUN npm run build

# --- Sirve el build estático con Nginx ------------------------------
FROM nginx:1.27-alpine
COPY --from=build /app/build /usr/share/nginx/html
# Configuración con fallback a index.html (rutas de React Router).
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
