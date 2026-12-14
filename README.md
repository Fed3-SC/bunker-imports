# BUNKER IMPORTS

Tienda online de perfumes árabes y de diseñador (Lattafa, Armaf, Afnan, Rasasi, Armani, Valentino, entre otras) con panel de administración y gestión de entregas.

## 1. Descripción

El repositorio tiene tres partes:

- **API REST** en Node.js, Express 5 y MongoDB (Mongoose).
- **Tienda web** (`index.html`, `src/`): catálogo con filtros, ficha de producto, carrito y checkout.
- **Panel de administración** (`admin/`): catálogo, stock, pedidos, entregas y repartidores.

El backend incluye carga de archivos con Multer, manejo centralizado de errores, logs con Winston, rate limiting, paginación, documentación con Swagger, tests con Mocha/Chai/Supertest y Docker.

## 2. Tecnologías

- Node.js 20.11+ (probado con Node 22) y npm.
- Express 5, Mongoose 9, MongoDB 7.
- Multer 2, jsonwebtoken, bcryptjs.
- helmet, cors, compression, express-rate-limit.
- winston, swagger-jsdoc, swagger-ui-express, @faker-js/faker.
- mocha, chai 4, supertest, mongodb-memory-server, cross-env.
- Docker y Docker Compose (`node:22-alpine` y `mongo:7.0`).

## 3. Requisitos

- Node.js 20.11 o superior.
- MongoDB local, Atlas o Docker. En desarrollo es opcional: si MongoDB no responde, el servidor usa una base en memoria (`MONGO_MEMORY_FALLBACK=true`) con el catálogo de ejemplo. Esos datos se pierden al cerrar el servidor.
- Docker y Docker Compose, solo si se quiere correr todo en contenedores.

## 4. Instalación

```bash
git clone https://github.com/Fed3-SC/bunker-imports.git
cd bunker-imports
npm install
cp .env.example .env    # en Windows: copy .env.example .env
```

Con una MongoDB real, cargar el catálogo:

```bash
npm run seed         # perfumes de la tienda + admin y repartidor de prueba (no en producción)
npm run seed:admin   # crea o actualiza el admin inicial (en producción pide ADMIN_INITIAL_PASSWORD)
```

## 5. Archivo `.env`

`.env.example` tiene todas las variables con valores de ejemplo. El `.env` está en `.gitignore`.

Para generar un `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

La configuración se valida al arrancar (`src-backend/config/env.config.js`). En producción el servidor no inicia si falta `MONGO_URI` o si `JWT_SECRET` tiene menos de 32 caracteres; el mensaje `[CONFIG]` indica qué falta.

## 6. Variables de entorno

| Variable | Por defecto | Descripción |
|---|---|---|
| `PORT` | `5000` | Puerto de la API. |
| `NODE_ENV` | `development` | `development`, `production` o `test`. |
| `MONGO_URI` | | Base principal. Obligatoria en producción. También se acepta `MONGODB_URI`. |
| `MONGO_URI_TEST` | | Base para tests: con "test" en el nombre y distinta de la principal. También `MONGODB_TEST_URI`. |
| `MONGO_MEMORY_FALLBACK` | `true` | En desarrollo, usar MongoDB en memoria si la base no responde. |
| `JWT_SECRET` | | Mínimo 32 caracteres en producción. |
| `JWT_EXPIRES_IN` | `8h` | Duración del token. |
| `LOG_LEVEL` | `info` | `fatal`, `error`, `warning`, `info`, `http`, `debug`. |
| `LOG_DIR` | `./logs` | Carpeta de `error.log` y `combined.log`. |
| `LOG_CONSOLE` | `false` | Logs por consola fuera de desarrollo. |
| `UPLOADS_DIR` | `./uploads` | Carpeta de archivos subidos. |
| `MAX_FILE_SIZE_MB` | `5` | Tamaño máximo por archivo (1 a 5). |
| `CORS_ORIGIN` | `*` | Orígenes permitidos, separados por coma. |
| `TRUST_PROXY` | `false` | `true`, cantidad de saltos o IPs si hay un proxy adelante. |
| `RATE_LIMIT_WINDOW_MINUTES` | `15` | Ventana del rate limiter. |
| `RATE_LIMIT_MAX` | `300` | Requests por IP a toda la API. |
| `RATE_LIMIT_AUTH_MAX` | `10` | Logins fallidos y registros por IP. |
| `RATE_LIMIT_SENSITIVE_MAX` | `30` | Creación de pedidos y subida de archivos. |
| `RATE_LIMIT_INTERNAL_MAX` | `30` | Mocks y logger, por minuto. |
| `TRANSFER_DISCOUNT_PERCENT` | `10` | Descuento por transferencia. |
| `FREE_SHIPPING_THRESHOLD` | `80000` | Subtotal desde el que el envío Andreani es gratis. |
| `ADMIN_INITIAL_NAME` / `_EMAIL` / `_PASSWORD` | | Admin inicial para `npm run seed:admin`. |
| `API_PORT` | `5000` | Docker: puerto publicado en la máquina. |
| `MONGO_ROOT_USERNAME` / `MONGO_ROOT_PASSWORD` | `bunker_admin` / | Docker: usuario root de MongoDB. La contraseña es obligatoria. |
| `MONGO_DB_NAME` | `bunker_imports` | Docker: nombre de la base. |

## 7. Ejecución

```bash
npm run dev    # desarrollo con nodemon
npm start      # node server.js
```

| | URL |
|---|---|
| Tienda | http://localhost:5000/ |
| Panel | http://localhost:5000/admin/index.html |
| Swagger | http://localhost:5000/api/docs |
| OpenAPI (JSON) | http://localhost:5000/api/docs.json |
| Health check | http://localhost:5000/api/health |

Con `Ctrl+C` o `SIGTERM` el servidor cierra las conexiones antes de salir.

## 8. Estructura del backend

```text
server.js              arranque, conexión a MongoDB y apagado
src-backend/
  app.js               middlewares, estáticos, rutas y manejo de errores
  routes/              endpoints, autenticación, roles, rate limit y Multer
  controllers/         leen la request y arman la respuesta
  services/            reglas de negocio (precios, stock, permisos, estados)
  repositories/        consultas a MongoDB y paginación
  models/              schemas de Mongoose e índices
  middlewares/         auth, errores, uploads, rate limit, logs de requests
  config/              variables de entorno, base de datos, Multer y Swagger
  errors/              CustomError y diccionario de errores
  logger/              configuración de Winston
  utils/               paginación y control de acceso
  scripts/             seed y creación del admin
tests/                 suite de Mocha
```

Cada request pasa por route → controller → service → repository → model.

## 9. Reglas de negocio

### Catálogo
- El catálogo público oculta productos inactivos y nunca devuelve `costPrice`; `/api/products/admin` los muestra al staff.
- Filtros: `brand` (sin distinguir mayúsculas), `gender`, `category`, `minPrice`, `maxPrice`, `inStock`, `search` (texto escapado, sin expresiones regulares del cliente), `featured`, `sort` (`price-asc`, `price-desc`, `name-asc`, `name-desc`, `rating`, `bestseller`, `newest`).
- Ajustar el stock a 0 marca el producto como agotado (`soldout`); reponerlo lo reactiva.

### Pedidos
- El servidor calcula precios, descuento, envío y total; se ignoran los precios enviados por el cliente.
- El dueño del pedido se toma del token (o es invitado); un `user` enviado en el body se ignora.
- Cantidad entera de 1 a 20 por ítem y hasta 30 ítems; los ítems repetidos se unifican.
- El stock se descuenta en una sola operación por producto: si dos compras piden el último stock a la vez, una recibe 409. Si algo falla, se devuelve lo reservado.
- Transiciones permitidas: `pending → paid | cancelled`, `paid → preparing | cancelled`, `preparing → ready | cancelled`, `ready → shipped | delivered | cancelled`, `shipped → delivered`. Otras responden `409 INVALID_STATUS_TRANSITION`.
- Cancelar repone el stock y cancela la entrega pendiente.
- Seguimiento público por código (`GET /api/orders/code/:code`): devuelve solo estado, ítems y totales, sin datos personales. El dueño y el staff ven el pedido completo.

### Entregas
- Se crea junto con el pedido cuando es con envío a domicilio; hay una sola entrega activa por pedido.
- Un repartidor ve y opera solo sus entregas. Para pasar a `in_transit` hace falta repartidor asignado.
- `in_transit` marca el pedido como `shipped` y `delivered` como entregado.

### Roles
| Rol | Permisos |
|---|---|
| `USER` | Su perfil, sus documentos, sus pedidos y el tracking de sus pedidos. No puede cambiar su rol, estado ni email. |
| `EDITOR` | Gestión de catálogo, pedidos y entregas. No elimina usuarios ni productos. |
| `ADMIN` | Todo, incluido asignar roles y eliminar. |
| `COURIER` | Sus entregas asignadas y sus comprobantes. Solo un ADMIN puede crear repartidores (el registro público crea siempre `USER`). |

## 10. Endpoints

Todas están documentadas en Swagger (`/api/docs`); un test comprueba que la documentación coincida con las rutas reales.

### Health
| Método | Ruta | Acceso |
|---|---|---|
| GET | `/api/health` | Público (exento de rate limiting) |

### Usuarios (`/api/users`)
| Método | Ruta | Acceso |
|---|---|---|
| POST | `/register` | Público (limitador de registro) |
| POST | `/login` | Público (limitador de intentos fallidos) |
| GET | `/me` | Autenticado |
| GET | `/` | ADMIN, EDITOR (paginado, `search`, `role`, `status`) |
| GET | `/couriers` | ADMIN, EDITOR |
| GET | `/:id` | El propio usuario o staff |
| PUT | `/:id` | El propio usuario (datos personales) o staff; rol/estado/email solo ADMIN |
| DELETE | `/:id` | ADMIN |
| POST | `/:id/documents` | El propio usuario o staff — `multipart/form-data`, campo `document` + `documentType` |
| GET | `/:id/documents` | El propio usuario o staff |

### Productos (`/api/products`)
| Método | Ruta | Acceso |
|---|---|---|
| GET | `/` | Público (paginado y filtros) |
| GET | `/slug/:slug` | Público |
| GET | `/:id` | Público |
| GET | `/admin` | ADMIN, EDITOR (incluye inactivos y `costPrice`) |
| POST | `/` | ADMIN, EDITOR |
| PUT | `/:id` | ADMIN, EDITOR |
| PATCH | `/:id/stock` | ADMIN, EDITOR |
| DELETE | `/:id` | ADMIN |

### Pedidos (`/api/orders`)
| Método | Ruta | Acceso |
|---|---|---|
| POST | `/` | Público o autenticado (limitador sensible) |
| GET | `/code/:code` | Público (vista limitada) / dueño o staff (completa) |
| GET | `/my-orders` | Autenticado (paginado) |
| GET | `/` | ADMIN, EDITOR (paginado, filtros `status`, `user`, `paymentMethod`) |
| GET | `/:id` | Dueño o staff |
| PATCH | `/:id/status` | ADMIN, EDITOR |
| POST | `/:id/receipt` | Dueño o staff; invitado si el pedido es de invitado — campo `receipt` |
| GET | `/:id/receipts` | Dueño o staff |

### Entregas (`/api/deliveries`)
| Método | Ruta | Acceso |
|---|---|---|
| GET | `/` | ADMIN, EDITOR, COURIER (el repartidor ve solo las suyas) |
| GET | `/order/:orderId` | Dueño del pedido, repartidor asignado o staff |
| GET | `/:id` | Repartidor asignado, dueño del pedido o staff |
| POST | `/` | ADMIN, EDITOR |
| PATCH | `/:id/courier` | ADMIN, EDITOR |
| PATCH | `/:id/status` | ADMIN, EDITOR, repartidor asignado |
| POST | `/:id/receipt` | ADMIN, EDITOR, repartidor asignado — campo `receipt` |
| GET | `/:id/receipts` | Repartidor asignado, dueño del pedido o staff |

### Internos (`/api/mocks`, `/api/logger`)
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/mocks/users?qty=` | Usuarios simulados (no se guardan) |
| GET | `/api/mocks/couriers?qty=` | Repartidores simulados |
| GET | `/api/mocks/products?qty=` | Perfumes simulados |
| GET | `/api/mocks/orders?qty=` | Pedidos simulados con totales coherentes |
| GET | `/api/mocks/deliveries?qty=` | Entregas simuladas |
| POST | `/api/mocks/seed` | Inserta datos relacionados en la base (bloqueado en producción) |
| GET | `/api/logger/test` | Emite un log de cada nivel |

En desarrollo y test son libres. En producción piden token de ADMIN y `POST /api/mocks/seed` está bloqueado.

### Formato de errores
```json
{ "status": "error", "code": "VALIDATION_ERROR", "message": "El apellido es requerido",
  "details": [{ "field": "lastName", "message": "El apellido es requerido" }] }
```
Códigos frecuentes: `400` validación / JSON inválido / ID inválido, `401` sin token o token inválido/vencido, `403` sin permisos, `404` recurso o ruta inexistente, `409` stock insuficiente, duplicado o transición inválida, `413` cuerpo o archivo demasiado grande, `429` demasiadas solicitudes, `503` base de datos no disponible. En producción los errores 500 responden un mensaje genérico, sin stack.

## 11. Carga de archivos (Multer)

| Uso | Ruta | Campo | Carpeta |
|---|---|---|---|
| Documento de usuario | `POST /api/users/:id/documents` | `document` (+ `documentType`) | `uploads/users/` |
| Comprobante de pago | `POST /api/orders/:id/receipt` | `receipt` (+ `documentType` opcional) | `uploads/receipts/` |
| Comprobante de entrega | `POST /api/deliveries/:id/receipt` | `receipt` (+ `documentType` opcional) | `uploads/delivery-receipts/` |

Por compatibilidad también se acepta el campo genérico `file`.

Validaciones:
- Máximo 5 MB y un archivo por request (`413 FILE_TOO_LARGE`).
- Extensiones `.jpg`, `.jpeg`, `.png`, `.webp` y `.pdf`. La extensión tiene que coincidir con el MIME y con el contenido real del archivo: un `.jpg` que no es una imagen se rechaza y se borra.
- El nombre lo genera el servidor (`users-<timestamp>-<aleatorio>.jpg`); el nombre original no se usa como ruta.
- Si la operación falla, el archivo se borra.
- Los archivos no son públicos: se consultan con `GET .../documents` o `.../receipts`, que verifican permisos.

En MongoDB se guarda: `originalName`, `filename`, `path` (relativo, ej. `uploads/users/...`), `mimetype`, `size`, `documentType`, `uploadedBy`, `uploadedAt`.

```bash
curl -X POST http://localhost:5000/api/users/<ID>/documents \
  -H "Authorization: Bearer <TOKEN>" \
  -F "documentType=identification" \
  -F "document=@dni.jpg"
```

Tipos de documento de usuario: `identification`, `address_proof`, `tax_id`, `license`, `other`.

## 12. Paginación e índices

Los listados aceptan `page` y `limit`. `limit` es 10 por defecto (50 en el catálogo) y como máximo 100; los valores inválidos se corrigen (`page=-3` → 1).

```json
{
  "status": "success", "count": 10, "data": [ ... ],
  "page": 1, "limit": 10, "total": 42, "totalPages": 5, "hasNextPage": true, "hasPrevPage": false,
  "pagination": { "page": 1, "limit": 10, "total": 42, "totalPages": 5, "hasNextPage": true, "hasPrevPage": false, "results": 10 }
}
```

Índices: email único y rol de usuarios; código único y `user + createdAt`, `status + createdAt` en pedidos; `sku`/`slug` únicos, `status + featured`, marca, género y categoría en productos; pedido, `courier + status` y `trackingCode` único en entregas. Las respuestas usan compresión gzip.

## 13. Health check

`GET /api/health` responde 200 si la API y MongoDB funcionan y 503 si la base no está conectada. No pide token ni tiene rate limiting.

```json
{ "status": "success", "message": "Bunker Imports API operativa", "environment": "production",
  "database": "connected", "uptime": "8s", "uptimeSeconds": 8, "timestamp": "2026-12-09T23:29:24.894Z" }
```

## 14. Docker

- `Dockerfile` en dos etapas: la primera instala solo las dependencias de producción y la segunda copia el código sobre `node:22-alpine`. Corre con el usuario `node` y tiene un `HEALTHCHECK` contra `/api/health`. `.env`, logs, uploads y tests no entran en la imagen (`.dockerignore`).
- `docker-compose.yml` levanta `api` y `mongo` (`mongo:7.0`). La API espera a que el healthcheck de Mongo pase (`condition: service_healthy`) y se conecta a `mongo:27017`. MongoDB no publica puertos hacia afuera.
- Volúmenes: `mongo_data`, `bunker_uploads` (`/app/uploads`) y `bunker_logs` (`/app/logs`).

En el `.env` tienen que estar `JWT_SECRET` y `MONGO_ROOT_PASSWORD`; si faltan, Compose no arranca y avisa cuál.

```bash
docker compose up --build        # primer plano
docker compose up -d --build     # segundo plano
docker compose ps                # estado de los contenedores
docker compose logs -f api       # salida de la API
docker compose exec api sh -c "tail -n 50 logs/combined.log"
docker compose exec api node src-backend/scripts/create-admin.js   # usa ADMIN_INITIAL_*
docker compose down              # detener (conserva los volúmenes)
docker compose down -v           # detener y borrar base, uploads y logs
```

Con la versión vieja de Compose el comando es `docker-compose`.

## 15. Seguridad

- `helmet`, CORS configurable, sin `x-powered-by` y JSON de hasta 100 KB.
- Como estáticos solo se sirven la tienda (`/`, `/index.html`, `/src`) y el panel (`/admin`). El código del backend, `package.json`, `.env`, `logs/`, `uploads/` y `tests/` dan 404.
- Rate limiting general en `/api` (salvo health y docs) y limitadores propios para login, registro, operaciones sensibles y endpoints internos. Al superarlos responde `429 TOO_MANY_REQUESTS`.
- En producción mocks y logger piden ADMIN, el seed está bloqueado y no se crean usuarios de prueba.
- Los logs ocultan contraseñas, tokens, secretos y credenciales de MongoDB.

## 16. Swagger

- UI: http://localhost:5000/api/docs
- JSON: http://localhost:5000/api/docs.json

Documenta todas las rutas con sus parámetros, respuestas de error y los schemas `User`, `Product`, `Order`, `Delivery`, `SuccessResponse`, `PaginatedResponse` y `ErrorResponse`. Para probar rutas protegidas, hacer login en `POST /api/users/login` y pegar el `token` en **Authorize**.

## 17. Mocks

Los endpoints `GET /api/mocks/*` generan datos con Faker sin guardarlos: usuarios con emails `@example.com`, perfumes de las marcas del catálogo, pedidos con los totales calculados como en la tienda y entregas.

`POST /api/mocks/seed` con `{ "users": 5, "couriers": 2, "products": 5, "orders": 5, "deliveries": 3 }` los guarda relacionados entre sí: los pedidos usan esos usuarios y perfumes y descuentan stock. Máximo 50 por tipo y no más entregas que pedidos.

## 18. Logs (Winston)

Niveles: `fatal`, `error`, `warning`, `info`, `http`, `debug`.

| Entorno | Consola | Archivos |
|---|---|---|
| development | Sí | `logs/error.log` (errores) y `logs/combined.log` (desde `LOG_LEVEL`) |
| production | Solo con `LOG_CONSOLE=true` | Igual que en desarrollo |
| test | No | No |

Los archivos rotan a los 5 MB y se guardan los últimos 5. Cada request se registra en nivel `http`, los errores 4xx en `warning` y los 5xx en `error` con el stack (que no se envía al cliente en producción).

## 19. Tests

```bash
npm test
```

- Corre con `NODE_ENV=test` y no necesita `.env`.
- Usa `MONGO_URI_TEST` si tiene "test" en el nombre, es distinta de la base principal y responde. Si no, levanta MongoDB en memoria. Antes de vaciar una base verifica que sea de test.
- Los archivos subidos van a una carpeta temporal del sistema, no a `uploads/`.

Qué se prueba: usuarios y login, roles y acceso a recursos ajenos, productos (CRUD, filtros, paginación), pedidos (totales, stock, compras simultáneas, estados, seguimiento), el flujo completo de una compra, entregas, Multer (archivos falsos, tamaño, nombres, permisos), mocks, manejo de errores, rate limiting, configuración, health check, logger y Swagger.

## 20. Usuarios de prueba

Se crean solo en desarrollo, con `npm run seed` o al usar la base en memoria.

| Rol | Email | Contraseña |
|---|---|---|
| ADMIN | `ADMIN_INITIAL_EMAIL` o `admin@bunkerimports.com` | `ADMIN_INITIAL_PASSWORD` o `Admin123!` |
| COURIER | `courier@bunkerimports.com` | `Courier123!` |

Login del panel: http://localhost:5000/admin/login.html

## 21. Licencia

Trabajo integrador de Backend para BUNKER IMPORTS. Todos los derechos reservados.
