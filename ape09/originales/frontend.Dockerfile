FROM node:20
WORKDIR /app

ARG REACT_APP_API_URL=http://localhost:8080
ARG REACT_APP_STRIPE_PUBLISHABLE_KEY=

ENV REACT_APP_API_URL=$REACT_APP_API_URL \
    REACT_APP_STRIPE_PUBLISHABLE_KEY=$REACT_APP_STRIPE_PUBLISHABLE_KEY \
    CI=false

COPY package*.json ./
RUN npm ci --legacy-peer-deps --no-audit --no-fund

COPY . .
RUN npm run build

RUN apt-get update && \
    apt-get install -y --no-install-recommends nginx && \
    rm -rf /var/lib/apt/lists/* /etc/nginx/sites-enabled/default

RUN mkdir -p /usr/share/nginx/html && \
    cp -a /app/build/. /usr/share/nginx/html/

COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

ENTRYPOINT ["nginx"]
CMD ["-g", "daemon off;"]
