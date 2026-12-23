# APE 09 - Construcción de Dockerfiles y Docker Compose

**Estudiante:** Cristhian Danghelo Valverde Villamagua  
**Proyecto:** SkyDish - Patio de comidas

## Objetivo

Empaquetar y optimizar los servicios de SkyDish mediante Dockerfiles
multi-stage y comprobar su funcionamiento utilizando Docker Compose.

## Requisitos

- Docker.
- Docker Compose.
- Git.

Las pruebas se realizaron en Kubuntu con Docker 29.10.1
y Docker Compose 5.8.1.

Todos los comandos deben ejecutarse desde la raíz del repositorio.

## Construcción de las imágenes del frontend

Imagen de una sola etapa:

```bash
docker build -f ape09/originales/frontend.Dockerfile \
  -t skydish-web:single-stage ./frontend
```

Imagen multi-stage:

```bash
docker build -f frontend/Dockerfile \
  -t skydish-web:multi-stage ./frontend
```

## Construcción de los microservicios

```bash
for servicio in auth restaurant order payment; do
  docker build \
    -f "ape09/originales/${servicio}.Dockerfile" \
    -t "skydish-${servicio}:single-stage" backend

  docker build \
    -f "backend/${servicio}-service/Dockerfile" \
    -t "skydish-${servicio}:multi-stage" backend
done
```

## Resultados obtenidos

Los tamaños se obtuvieron mediante docker image inspect.
Los valores de la tabla están expresados en MB decimales.

| Servicio | Original | Optimizada | Reducción |
|---|---:|---:|---:|
| Frontend | 2329.68 MB | 79.64 MB | 96.58 % |
| Auth | 313.99 MB | 216.86 MB | 30.93 % |
| Restaurant | 315.53 MB | 218.40 MB | 30.78 % |
| Order | 320.42 MB | 225.12 MB | 29.74 % |
| Payment | 324.89 MB | 227.76 MB | 29.90 % |

La reducción del backend se consiguió mediante la separación de etapas
y el cambio de la imagen base Node.js Slim a Alpine.

## Ejecución con Docker Compose

```bash
[ -f .env ] || cp .env.example .env

docker compose -f docker-compose.yml \
  -f docker-compose.ape09.yml \
  -p skydish-ape09 up -d --build
```

Acceso local:

- Frontend: http://localhost:3000
- API Gateway: http://localhost:8080

MongoDB y los microservicios se comunican mediante la red interna.
Los datos de MongoDB y las imágenes de productos utilizan volúmenes
persistentes.

## Verificación

```bash
docker compose -f docker-compose.yml \
  -f docker-compose.ape09.yml \
  -p skydish-ape09 ps -a

docker network ls --filter name=skydish-ape09
docker volume ls --filter name=skydish-ape09

curl http://127.0.0.1:8080/health

docker logs skydish-ape09-order-1
```

## Prueba de persistencia

Consultar los pedidos almacenados:

```bash
docker exec skydish-ape09-mongo-1 mongosh --quiet \
  --eval 'db.getSiblingDB("skydish").pedidos.find().toArray()'
```

Recrear el contenedor de MongoDB:

```bash
docker compose -f docker-compose.yml \
  -f docker-compose.ape09.yml \
  -p skydish-ape09 up -d --no-deps --force-recreate --wait mongo
```

Después se repite la consulta para verificar que los datos
se mantienen en el volumen.

Durante la práctica se completó un pedido de dos locales con un
total de $10.30 y se comprobó que permaneció almacenado después
de recrear el contenedor.

## Detener los servicios

```bash
docker compose -f docker-compose.yml \
  -f docker-compose.ape09.yml \
  -p skydish-ape09 down
```

No utilizar la opción -v si se desea conservar los datos.

## Proyecto original

https://github.com/Michu117/Food-Delivery-Microservices

Rama base: patio-comidas.
Commit base: 4788e78.

Las modificaciones de esta práctica corresponden al empaquetamiento
y la configuración del despliegue local.
