# BUNKER IMPORTS — Plataforma E-Commerce & Backend API
> Tienda online argentina especializada en perfumería árabe y fragancias de diseñador 100% originales, con sistema logístico y de gestión integral.

---

## 1. Presentación de Bunker Imports

**Bunker Imports** es un emprendimiento comercial dedicado a la importación y comercialización de fragancias exclusivas en Argentina. Su catálogo se enfoca fuertemente en perfumería árabe de alta gama (marcas líderes como Lattafa, Armaf, Afnan, Rasasi) combinada con clásicos consagrados de diseñador internacional (Giorgio Armani, Valentino, Victoria's Secret, entre otros).

El proyecto nació para responder a la necesidad de contar con una plataforma web completa, confiable y moderna que permita exhibir productos, gestionar inventarios con precisión de stock, procesar pedidos en línea con validaciones del lado del servidor, administrar logística de entregas con repartidores y comprobantes digitales, y brindar una experiencia de compra fluida tanto a los clientes finales como al equipo de administración y logística.

---

## 2. Descripción del Proyecto

Este repositorio contiene la plataforma Full Stack completa de **Bunker Imports**, combinando:

1. **Backend REST API:** Desarrollado con Node.js, Express 5 y MongoDB a través de Mongoose ODM, estructurado bajo una arquitectura por capas desacoplada y escalable.
2. **Frontend Comercial:** Sitio web responsivo orientado al consumidor final con catálogo filtrable por familias olfativas y marcas, detalle de productos, pirámide olfativa, carrito interactivo y proceso de checkout integrado.
3. **Panel Administrativo:** Interfaz privada para la gestión del catálogo, control de stock e inventario, administración de pedidos, estados de entrega y asignación de repartidores.
4. **Sistema de Carga de Archivos (Multer):** Almacenamiento local estructurado para documentos de identidad, licencias de conducir y comprobantes de pago/entrega, registrando exclusivamente metadatos en MongoDB.
5. **Rendimiento y Escalabilidad:** Paginación estandarizada en colecciones clave, índices en base de datos y health check para balanceadores.
6. **Contenedorización con Docker:** `Dockerfile` multi-etapa optimizado en Alpine y orquestación con `docker-compose` con volúmenes persistentes.

---

## 3. Tecnologías Utilizadas

- **Entorno de Ejecución:** [Node.js](https://nodejs.org/) (versión 18 o superior; probado en Node 20 LTS y 22).
- **Framework Web:** [Express.js](https://expressjs.com/) (v5.x).
- **Base de Datos Principal:** [MongoDB](https://www.mongodb.com/) con [Mongoose ODM](https://mongoosejs.com/) (v9.x).
- **Base de Datos en Memoria:** `mongodb-memory-server` (utilizada para tests automatizados y fallback transparente en desarrollo local).
- **Gestión de Archivos / Multipart:** [Multer](https://github.com/expressjs/multer) (almacenamiento en disco categorizado, límites de tamaño y filtrado de MIME types).
- **Autenticación y Criptografía:** `jsonwebtoken` (JWT), `bcryptjs` para hashing de contraseñas.
- **Seguridad HTTP:** `helmet`, `cors`, `express-rate-limit`.
- **Documentación de API:** `swagger-ui-express` y `swagger-jsdoc` (OpenAPI 3.0).
- **Generación de Mocks:** `@faker-js/faker` para datos de prueba realistas.
- **Sistema de Logging:** `winston` y `winston-daily-rotate-file`.
- **Testing Automatizado:** `mocha`, `chai` (v4), `supertest` y `cross-env`.
- **Contenedorización:** `Docker` y `Docker Compose`.
- **Frontend:** HTML5 semántico, CSS3 con variables personalizadas y JavaScript modular nativo.

---

## 4. Requisitos para Instalarlo

Para clonar y ejecutar el proyecto en tu máquina local necesitás:

- **Node.js:** v18.0.0 o superior (recomendado Node.js 20 LTS o 22 LTS).
- **npm:** v9.0.0 o superior (incluido habitualmente con Node.js).
- **Git:** Instalado en el sistema para clonar el repositorio.
- **MongoDB (Opcional en desarrollo):** Podés utilizar un servidor local de MongoDB (`mongodb://localhost:27017`) o un clúster en la nube (MongoDB Atlas). Si no contás con MongoDB instalado localmente, el servidor detecta automáticamente el entorno de desarrollo y levanta una base de datos integrada en memoria, permitiéndote ejecutar el proyecto de inmediato.
- **Docker y Docker Compose (Opcional):** Si preferís correr el stack completo en contenedores sin instalar Node ni MongoDB en el host.

---

## 5. Instrucciones de Instalación

1. **Clonar el repositorio:**
   ```bash
   git clone https://github.com/Fed3-SC/bunker-imports.git
   cd bunker-imports
   ```

2. **Instalar dependencias del proyecto:**
   ```bash
   npm install
   ```

3. **Crear el archivo de configuración `.env`:**
   Copiá la plantilla de ejemplo `.env.example` en un nuevo archivo llamado `.env`:
   ```bash
   # En Windows PowerShell:
   Copy-Item .env.example .env

   # En Linux / macOS / Git Bash:
   cp .env.example .env
   ```

4. **Poblar la base de datos inicial con catálogo y usuarios:**
   ```bash
   npm run seed
   ```
   *Este comando inserta el catálogo original de perfumes de Bunker Imports, crea el usuario administrador inicial y un repartidor de prueba.*

---

## 6. Configuración del Archivo `.env`

El archivo `.env` permite definir las credenciales y configuraciones del entorno local sin exponer datos sensibles. Abrí el archivo `.env` recién creado y ajustá las variables según tu configuración:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/bunker_imports
MONGODB_TEST_URI=mongodb://127.0.0.1:27017/bunker_imports_test
JWT_SECRET=tu_clave_secreta_jwt_de_al_menos_32_caracteres_aleatorios
JWT_EXPIRES_IN=8h
LOG_LEVEL=debug
TRANSFER_DISCOUNT_PERCENT=10
FREE_SHIPPING_THRESHOLD=80000
ADMIN_INITIAL_NAME=Admin Bunker
ADMIN_INITIAL_EMAIL=admin@bunkerimports.com
ADMIN_INITIAL_PASSWORD=Admin123!
```

---

## 7. Variables de Entorno Necesarias

A continuación se detalla el propósito de cada variable requerida por el backend:

| Variable | Tipo | Obligatoria | Valor por Defecto | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `PORT` | Numérico | No | `5000` | Puerto en el que escuchará el servidor HTTP. |
| `NODE_ENV` | String | No | `development` | Entorno de ejecución: `development`, `production` o `test`. |
| `MONGODB_URI` / `MONGO_URI` | String (URI) | Sí (salvo fallback in-memory) | — | Cadena de conexión a la base de datos MongoDB principal. |
| `MONGODB_TEST_URI` | String (URI) | No | `.../bunker_imports_test` | Cadena de conexión para la base de datos aislada de pruebas. |
| `JWT_SECRET` | String | Sí | — | Clave secreta criptográfica utilizada para firmar y verificar tokens JWT. |
| `JWT_EXPIRES_IN` | String | No | `8h` | Período de vigencia de las sesiones emitidas (ej: `8h`, `1d`, `7d`). |
| `LOG_LEVEL` | String | No | `info` / `debug` | Nivel mínimo de log de Winston (`fatal`, `error`, `warning`, `info`, `http`, `debug`). |
| `TRANSFER_DISCOUNT_PERCENT` | Numérico | No | `10` | Porcentaje de descuento aplicado automáticamente en checkout por transferencia bancaria. |
| `FREE_SHIPPING_THRESHOLD` | Numérico | No | `80000` | Monto mínimo en ARS del subtotal a partir del cual el costo de envío es bonificado ($0). |
| `ADMIN_INITIAL_NAME` | String | No | `Admin Bunker` | Nombre visible del administrador creado durante la inicialización (`seed`). |
| `ADMIN_INITIAL_EMAIL` | String | No | `admin@bunkerimports.com` | Correo electrónico de acceso del administrador inicial. |
| `ADMIN_INITIAL_PASSWORD` | String | No | `Admin123!` | Contraseña inicial para el login del administrador. |

---

## 8. Cómo Iniciar el Servidor

El archivo `package.json` incluye scripts predefinidos para iniciar la aplicación:

### Modo Desarrollo (con reinicio automático al guardar cambios):
```bash
npm run dev
```

### Modo Producción:
```bash
npm start
```

### Con Docker Compose:
```bash
docker compose up -d
```

### Acceso a las interfaces:
Una vez que el servidor esté activo, abrí tu navegador en:
- **Tienda Pública (Catálogo y Compra):** [http://localhost:5000/index.html](http://localhost:5000/index.html)
- **Panel Administrativo:** [http://localhost:5000/admin/index.html](http://localhost:5000/admin/index.html)
- **Login Administrativo:** [http://localhost:5000/admin/login.html](http://localhost:5000/admin/login.html)
- **Documentación Swagger / OpenAPI:** [http://localhost:5000/api/docs](http://localhost:5000/api/docs)
- **Health Check de la API:** [http://localhost:5000/api/health](http://localhost:5000/api/health)

---

## 9. Arquitectura General

El backend implementa un patrón estricto de **Arquitectura en 5 Capas**, garantizando una clara separación de responsabilidades y facilitando el mantenimiento y testing:

```text
                     ┌────────────────────────────────────────┐
                     │ CLIENTE (Web / Admin / Swagger / Postman)│
                     └───────────────────┬────────────────────┘
                                         │  HTTP / JSON / Multipart
                                         ▼
┌──────────────────────────────────────────────────────────────────────────────────┐
│ 1. RUTAS Y MIDDLEWARES (Routes & Middlewares)                                     │
│    - Define endpoints HTTP y métodos (GET, POST, PUT, PATCH, DELETE).            │
│    - Aplica middlewares: autenticación JWT, RBAC, rate-limit, Multer upload.    │
└────────────────────────────────────────┬─────────────────────────────────────────┘
                                         │
                                         ▼
┌──────────────────────────────────────────────────────────────────────────────────┐
│ 2. CONTROLADORES (Controllers)                                                   │
│    - Extrae parámetros de la petición (req.body, req.params, req.query, req.file).│
│    - Delega el trabajo a la capa de servicios.                                   │
│    - Normaliza la respuesta HTTP con paginación y códigos de estado estándar.   │
└────────────────────────────────────────┬─────────────────────────────────────────┘
                                         │
                                         ▼
┌──────────────────────────────────────────────────────────────────────────────────┐
│ 3. SERVICIOS (Services)                                                          │
│    - Contiene toda la lógica de negocio y validaciones comerciales.             │
│    - Calcula subtotales, descuentos de transferencia y costo de envíos.          │
│    - Verifica y actualiza stock de manera atómica.                              │
│    - Gestiona subida de comprobantes y documentos asociando metadatos.           │
│    - Emite y valida tokens JWT con expiración controlada.                        │
└────────────────────────────────────────┬─────────────────────────────────────────┘
                                         │
                                         ▼
┌──────────────────────────────────────────────────────────────────────────────────┐
│ 4. REPOSITORIOS (Repositories)                                                   │
│    - Encapsula exclusivamente las consultas a la base de datos (queries Mongoose).│
│    - Implementa paginación reutilizable (`page`, `limit`, `skip`, `countDocuments`).│
│    - Aplica populate de referencias cruzadas (pedidos con productos y usuarios). │
│    - Maneja proyecciones para proteger campos sensibles (ej: costPrice).        │
└────────────────────────────────────────┬─────────────────────────────────────────┘
                                         │
                                         ▼
┌──────────────────────────────────────────────────────────────────────────────────┐
│ 5. MODELOS (Models) & BASE DE DATOS (Mongoose / MongoDB)                         │
│    - Esquemas tipados con validaciones y subdocumentos (documentos, comprobantes).│
│    - Hooks pre-save (hashing de contraseñas con bcryptjs).                       │
│    - Índices únicos y optimizados (email de usuarios, códigos de pedido).        │
└──────────────────────────────────────────────────────────────────────────────────┘
```

---

## 10. Principales Funcionalidades

### Catálogo y Tienda Online
- **Catálogo Inteligente:** Filtros dinámicos por género, concentración, origen y marcas.
- **Ficha Técnica Detallada:** Presentación de volumen (ml), pirámide olfativa y notas de salida, corazón y fondo.
- **Carrito de Compras:** Cálculo en tiempo real, persistencia en almacenamiento local y sincronización reactiva contra el backend.
- **Checkout Seguro:**
  - Validación de stock en servidor antes de procesar la compra.
  - Aplicación automática del 10% de descuento al elegir pago por transferencia bancaria.
  - Bonificación de costo de envío en compras superiores al umbral configurado ($80.000 ARS).
  - Generación de código único de pedido alfanumérico (ej: `BNK-20261102-ABC1`).
  - Creación automática de la orden de entrega asociada para despacho.

### Autenticación y Autorización por Roles (RBAC)
- **Registro de Clientes:** Cifrado de contraseñas con `bcryptjs` (salt rounds: 10). Protección contra elevación de privilegios en registro público.
- **Login con JWT:** Emisión de tokens con expiración de 8 horas.
- **Roles:**
  - `USER`: Clientes estándar. Pueden ver su perfil, subir documentos personales y consultar sus pedidos.
  - `ADMIN`: Administradores con control total sobre productos, costos, pedidos, clientes, comprobantes y despachos.
  - `COURIER`: Repartidores de logística. Pueden actualizar el estado de las entregas asignadas y subir comprobantes de recepción.

### Gestión de Archivos y Documentación Digital (Módulo 7)
- **Carga de Documentos de Usuario:** DNI, constancias fiscales y licencias de conducir para repartidores.
- **Comprobantes de Pago:** Adjuntos a pedidos (transferencias bancarias, recibos).
- **Comprobantes de Entrega:** Firmas o fotos de recepción adjuntas a entregas.
- **Almacenamiento Seguro:** Almacenamiento en disco categorizado, límite de 5 MB, tipos permitidos restringidos (PDF, JPG, PNG, WEBP), limpieza automática en caso de error y almacenamiento exclusivo de metadatos en MongoDB.

### Rendimiento, Escalabilidad y Observabilidad (Módulo 8)
- **Paginación Uniforme:** Parámetros `page` y `limit` en `/api/users`, `/api/orders`, `/api/deliveries` y `/api/products`.
- **Health Check:** Endpoint `/api/health` para sondas de orquestadores y balanceadores de carga.
- **Logging Estructurado:** Winston con rotación diaria y diagnóstico por niveles.
- **Despliegue Contenedorizado:** Dockerfile Alpine con usuario no privilegiado y Docker Compose con persistencia de volúmenes.

---

## 11. Endpoints de la API

La API REST expone los siguientes endpoints bajo el prefijo `/api`:

### Autenticación y Usuarios (`/api/users`)
| Método | Endpoint | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/users/register` | Público | Registra un nuevo cliente (rol `USER`). |
| `POST` | `/api/users/login` | Público | Autentica un usuario y retorna el token JWT. |
| `GET` | `/api/users/me` | Autenticado | Devuelve los datos del perfil del usuario en sesión. |
| `GET` | `/api/users?page=1&limit=10` | Solo `ADMIN` | Lista paginada de todos los usuarios registrados. |
| `GET` | `/api/users/:id` | Autenticado / `ADMIN` | Obtiene los datos de un usuario por su ID. |
| `PATCH` | `/api/users/:id/role` | Solo `ADMIN` | Modifica el rol de un usuario (`USER`, `ADMIN`, `COURIER`). |
| `POST` | `/api/users/:id/documents` | Autenticado / `ADMIN` | Sube un documento (DNI, licencia, etc.) vía multipart/form-data. |
| `GET` | `/api/users/:id/documents` | Autenticado / `ADMIN` | Consulta los metadatos de los documentos del usuario. |

### Catálogo de Productos (`/api/products`)
| Método | Endpoint | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/products?page=1&limit=12` | Público | Lista paginada de productos activos (oculta `costPrice`). Soporta filtros `brand`, `gender`, `origin`, `search`. |
| `GET` | `/api/products/admin?page=1&limit=10` | Solo `ADMIN` | Lista paginada de todos los productos incluyendo precios de costo y agotados. |
| `GET` | `/api/products/:id` | Público | Obtiene el detalle de un perfume por su ObjectId de MongoDB. |
| `GET` | `/api/products/slug/:slug` | Público | Obtiene el detalle de un perfume por su slug amigable para URLs. |
| `POST` | `/api/products` | Solo `ADMIN` | Crea un nuevo producto en el catálogo. |
| `PUT` | `/api/products/:id` | Solo `ADMIN` | Actualiza los datos completos de un producto. |
| `PATCH` | `/api/products/:id/stock` | Solo `ADMIN` | Actualiza exclusivamente el inventario de un producto. |
| `DELETE` | `/api/products/:id` | Solo `ADMIN` | Elimina un producto del catálogo. |

### Pedidos (`/api/orders`)
| Método | Endpoint | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/orders` | Público / Cliente | Crea un nuevo pedido, valida y reserva stock, calcula totales y registra entrega. |
| `GET` | `/api/orders?page=1&limit=10` | Solo `ADMIN` | Lista paginada de todas las órdenes registradas en el sistema. |
| `GET` | `/api/orders/:id` | Autenticado / `ADMIN` | Obtiene el detalle de un pedido por su ID. |
| `GET` | `/api/orders/code/:code` | Público | Permite a un cliente rastrear su pedido utilizando su código alfanumérico. |
| `PATCH` | `/api/orders/:id/status` | Solo `ADMIN` | Actualiza el estado del pedido. Si se pasa a `cancelled`, repone stock automáticamente. |
| `POST` | `/api/orders/:id/receipt` | Autenticado / `ADMIN` | Sube un comprobante de pago vinculado al pedido (multipart). |
| `GET` | `/api/orders/:id/receipts` | Autenticado / `ADMIN` | Consulta los comprobantes de pago asociados al pedido. |

### Entregas y Logística (`/api/deliveries`)
| Método | Endpoint | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/deliveries?page=1&limit=10` | Solo `ADMIN` | Lista paginada de todas las órdenes de entrega y su estado logístico. |
| `GET` | `/api/deliveries/:id` | Autenticado | Consulta el estado detallado de una entrega específica. |
| `POST` | `/api/deliveries` | Solo `ADMIN` | Crea una orden de entrega manual vinculada a un pedido existente. |
| `PATCH` | `/api/deliveries/:id/courier` | Solo `ADMIN` | Asigna un repartidor (con rol `COURIER`) a la entrega. |
| `PATCH` | `/api/deliveries/:id/status` | `ADMIN` / `COURIER` | Actualiza el estado logístico (`IN_TRANSIT`, `DELIVERED`, `FAILED`). |
| `POST` | `/api/deliveries/:id/receipt` | `ADMIN` / `COURIER` | Sube un comprobante o constancia de entrega (multipart). |
| `GET` | `/api/deliveries/:id/receipts` | Autenticado | Consulta los comprobantes de entrega registrados. |

### Generador de Mocks (`/api/mocks`)
| Método | Endpoint | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/mocks/users?qty=10` | Público | Genera usuarios ficticios en memoria sin persistir. |
| `GET` | `/api/mocks/couriers?qty=5` | Público | Genera repartidores simulados en memoria con rol `COURIER`. |
| `GET` | `/api/mocks/orders?qty=10` | Público | Genera órdenes de compra simuladas en memoria. |
| `GET` | `/api/mocks/deliveries?qty=5` | Público | Genera órdenes de entrega simuladas en memoria. |
| `POST` | `/api/mocks/seed` | Solo Dev / Test | Inserta registros sintéticos relacionales en la base de datos (bloqueado en producción). |

### Diagnóstico, Logging y Health Check
| Método | Endpoint | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Público | Health check de la API (retorna status `ok`, uptime, ambiente y timestamp). |
| `GET` | `/api/logger/test` | Solo Dev / Test | Emite registros de prueba en los 6 niveles jerárquicos de Winston (bloqueado en producción). |

---

## 12. Sistema de Carga de Archivos (Multer)

La gestión de subida de archivos está implementada mediante **Multer** de forma centralizada en `src-backend/config/multer.config.js` y `src-backend/middlewares/upload.middleware.js`:

### Organización de Carpetas en Disco:
Los archivos subidos se distribuyen automáticamente según su categoría dentro de `uploads/`:
```text
uploads/
  ├── users/             # Documentos personales de clientes (DNI, identificación)
  ├── licenses/          # Licencias de conducir de repartidores (COURIER)
  ├── receipts/          # Comprobantes de pago y transferencias de pedidos
  └── delivery-receipts/ # Constancias y remitos de entrega firmados
```

### Reglas de Seguridad y Validación:
- **Tipos MIME permitidos:** `image/jpeg`, `image/jpg`, `image/png`, `image/webp`, `application/pdf`.
- **Extensiones permitidas:** `.jpg`, `.jpeg`, `.png`, `.webp`, `.pdf`.
- **Tamaño máximo por archivo:** `5 MB` (`5 * 1024 * 1024` bytes).
- **Nombres únicos:** Se generan nombres sin colisiones utilizando prefijo temporal y un sufijo criptográfico aleatorio:
  `{timestamp}-{hex}-{sanitizedOriginalName}`.
- **Limpieza Automática:** Si ocurre un error durante el procesamiento o la inserción en MongoDB, el middleware elimina automáticamente el archivo físico del disco (`cleanupFile`) evitando archivos huérfanos.

### Metadatos en MongoDB:
Los esquemas de `User`, `Order` y `Delivery` registran subdocumentos con los siguientes campos (nunca se almacena el contenido binario en la base de datos):
```json
{
  "originalName": "factura_compra.pdf",
  "filename": "1732298765432-8f9a1b-factura_compra.pdf",
  "path": "uploads/receipts/1732298765432-8f9a1b-factura_compra.pdf",
  "mimetype": "application/pdf",
  "size": 1048576,
  "documentType": "payment_receipt",
  "uploadedAt": "2026-11-22T18:00:00.000Z"
}
```

### Ejemplo de Petición con cURL:
```bash
# Subir un comprobante a un pedido:
curl -X POST http://localhost:5000/api/orders/6740bfa0.../receipt \
  -H "Authorization: Bearer <TOKEN_JWT>" \
  -F "receipt=@/ruta/a/mi_comprobante.pdf" \
  -F "documentType=payment_receipt"
```

---

## 13. Rendimiento, Escalabilidad y Paginación

Para garantizar una respuesta óptima del backend a medida que crece el volumen de datos, las principales colecciones implementan paginación a nivel de repositorio y base de datos con `skip()` y `limit()`.

### Parámetros de Consulta:
- `page`: Número de página solicitado (entero positivo, por defecto `1`).
- `limit`: Cantidad de elementos por página (entero positivo, por defecto `10` en listados administrativos y `12` en catálogo público; tope máximo configurable).

### Estructura de Respuesta Paginada Estandarizada:
Cuando se solicita una colección paginada, la respuesta tiene la siguiente forma:

```json
{
  "status": "success",
  "data": [
    { "_id": "...", "name": "..." }
  ],
  "pagination": {
    "total": 45,
    "page": 1,
    "limit": 10,
    "totalPages": 5,
    "hasNextPage": true,
    "hasPrevPage": false,
    "nextPage": 2,
    "prevPage": null
  }
}
```

Colecciones con paginación integrada:
- `/api/users` (Usuarios y clientes)
- `/api/products` y `/api/products/admin` (Catálogo público y administrativo)
- `/api/orders` (Órdenes de compra)
- `/api/deliveries` (Despachos logísticos)

---

## 14. Health Check y Diagnóstico

La API incluye un endpoint ligero de sondeo para balanceadores de carga, servicios de monitoreo o `HEALTHCHECK` de Docker:

- **Endpoint:** `GET /api/health`
- **Acceso:** Público
- **Respuesta JSON:**
  ```json
  {
    "status": "ok",
    "message": "Bunker Imports API operational",
    "environment": "development",
    "uptime": 128.45,
    "timestamp": "2026-11-22T20:15:00.000Z"
  }
  ```

> [!NOTE]
> Por motivos de seguridad, el health check nunca expone secretos, tokens, cadenas de conexión con contraseñas ni detalles de infraestructura interna.

---

## 15. Docker y Despliegue en Contenedores

El proyecto incluye soporte nativo para ejecución en contenedores:

### Archivos de Configuración:
- `Dockerfile`: Imagen optimizada basada en `node:20-alpine`, con creación de directorios para `uploads` y `logs`, asignación de permisos al usuario del sistema `node` (no-root) y directiva nativa de `HEALTHCHECK` contra `/api/health`.
- `.dockerignore`: Excluye `node_modules`, `.env*`, `.git`, `tests/` y archivos de log para reducir el contexto de compilación.
- `docker-compose.yml`: Orquesta el servicio de la aplicación Node.js junto con una base de datos `mongo:7.0-jammy`. Define volúmenes persistentes nombrados para no perder comprobantes ni registros tras reiniciar el contenedor.

### Volúmenes Persistentes:
- `bunker_uploads`: Persiste el contenido de `/app/uploads` (archivos subidos por clientes y repartidores).
- `bunker_logs`: Persiste los logs generados en `/app/logs`.
- `mongo_data`: Persiste la base de datos de MongoDB en `/data/db`.

### Comandos de Ejecución con Docker:

```bash
# 1. Construir e iniciar todos los servicios en segundo plano:
docker compose up -d --build

# 2. Ver logs en tiempo real:
docker compose logs -f app

# 3. Verificar estado de los contenedores y health check:
docker compose ps

# 4. Detener los servicios:
docker compose down
```

---

## 16. Restricciones y Seguridad en Producción

El backend implementa salvaguardas automáticas cuando se ejecuta con `NODE_ENV=production`:

1. **Endpoints de Desarrollo Bloqueados:**
   - `POST /api/mocks/seed`: Responde inmediatamente con error `403 FORBIDDEN` para prevenir la inserción accidental de datos falsos sobre bases productivas.
   - `GET /api/logger/test`: Deshabilitado en producción para evitar ensuciar los archivos de registro.
2. **Archivos Excluidos del Repositorio:**
   - El archivo de variables de entorno `.env` está estrictamente ignorado por `.gitignore`.
   - La carpeta `uploads/` conserva su estructura con `.gitkeep` pero ignora cualquier archivo binario subido.
   - Las carpetas `logs/` y `node_modules/` están completamente excluidas.
3. **Manejo Centralizado de Errores:**
   - La API nunca expone stack traces de errores a los clientes en producción.

---

## 17. Acceso a Swagger

La API cuenta con documentación interactiva generada con **Swagger / OpenAPI 3.0**:

- **URL de la documentación:** [http://localhost:5000/api/docs](http://localhost:5000/api/docs)

### Uso de la interfaz interactiva:
1. Navegá a la URL indicada con el servidor en marcha.
2. Podés inspeccionar cada endpoint, los parámetros de paginación (`page`, `limit`), esquemas de carga de archivos (multipart) y modelos de respuesta.
3. **Autenticación en Swagger:**
   - Hacé una petición al endpoint `POST /api/users/login` con tus credenciales administrativas.
   - Copiá el token JWT recibido en la respuesta.
   - Hacé clic en el botón verde **Authorize** (arriba a la derecha en Swagger).
   - Pegá el token en el campo `Value` (sin necesidad de escribir "Bearer ") y hacé clic en **Authorize**.
   - A partir de ese momento, podrás ejecutar peticiones protegidas directamente desde Swagger.

---

## 18. Sistema de Mocks

El módulo de mocks utiliza la librería `@faker-js/faker` y permite generar grandes volúmenes de datos sintéticos realistas con nombres hispanos, direcciones locales, teléfonos y montos consistentes:

- **Generación en Memoria (Lectura inmediata):**
  - Permite evaluar el formato de respuesta sin escribir en la base de datos ni alterar datos reales.
  - Parámetro de consulta `qty` configurable (mínimo: 1, máximo: 100).
  - Validación de cantidad: si se pasa un número negativo, cero o un texto no numérico, el sistema responde con error `400 INVALID_MOCK_QUANTITY`.
- **Carga de Datos de Prueba en Base de Datos (`POST /api/mocks/seed`):**
  - Permite poblar masivamente la base con usuarios, couriers, pedidos y entregas vinculadas.
  - Bloqueado automáticamente en entornos de producción.

---

## 19. Sistema de Logging

El logging de la aplicación está implementado con **Winston** y sigue buenas prácticas de observabilidad:

### Niveles de Registro Personalizados:
Implementa 6 niveles jerárquicos ordenados por severidad:
1. `fatal` (0) — Errores críticos que impiden la continuidad del servicio.
2. `error` (1) — Errores de ejecución en peticiones o servicios.
3. `warning` (2) — Advertencias operativas (ej: stock bajo, desconexiones recuperadas).
4. `info` (3) — Información de ciclo de vida (inicio del servidor, conexión a BD).
5. `http` (4) — Registro de peticiones entrantes.
6. `debug` (5) — Información detallada para depuración en desarrollo.

### Comportamiento según Entorno:
- **Desarrollo (`development`):** Mensajes coloreados por consola con marcas de tiempo legibles y nivel `debug`. Escritura paralela en archivos locales.
- **Testing (`test`):** Consola silenciada para mantener limpia la salida de las pruebas automatizadas.
- **Producción (`production`):** Registra eventos desde nivel `info` en adelante en formato estructurado JSON.

### Rotación Diaria de Archivos (`logs/`):
- `logs/error-YYYY-MM-DD.log`: Almacena exclusivamente advertencias y errores (`warning`, `error`, `fatal`), con rotación diaria y retención de 14 días.
- `logs/combined-YYYY-MM-DD.log`: Almacena el historial completo de eventos, con tamaño máximo de 20 MB por archivo y retención de 7 días.

---

## 20. Cómo Ejecutar los Tests

El proyecto cuenta con una suite completa de **57 tests funcionales automatizados** desarrollados con **Mocha**, **Chai** y **Supertest**:

### Ejecución de los tests:
```bash
npm test
```

### Ejecución en modo observador:
```bash
npm run test:watch
```

### Cobertura de la Suite (57 tests passing):
- `tests/users.test.js` (8 tests): Registro de clientes, prevención de duplicados, hashing de contraseñas, login con JWT, validación de credenciales inválidas, consulta de perfil y control de accesos administrativos.
- `tests/products.test.js` (8 tests): Catálogo público sin costos, visibilidad de `costPrice` para rol `ADMIN`, consultas por ID y por slug, creación de productos y rechazo de precios o stocks inválidos.
- `tests/orders.test.js` (8 tests): Creación de pedidos con cálculo automático de totales en servidor, verificación de stock insuficiente, rechazo de pedidos vacíos o cantidades negativas, búsqueda por código y reposición automática de stock tras cancelación.
- `tests/deliveries.test.js` (7 tests): Creación de entregas vinculadas a pedidos, asignación de repartidores con rol `COURIER`, rechazo si el usuario asignado no es repartidor y transición de estados logísticos.
- `tests/mocks.test.js` (6 tests): Endpoints en memoria de usuarios, repartidores, pedidos y entregas, validaciones de límite y el endpoint de inserción en base de datos.
- `tests/logger.test.js` (2 tests): Diagnóstico de los 6 niveles en `/api/logger/test` y captura de rutas inexistentes (404).
- `tests/swagger.test.js` (2 tests): Disponibilidad de la interfaz Swagger UI y health check de la API.
- `tests/uploads.test.js` (10 tests): Subida de documentos de usuario con Multer, validación de tipos de documento, rechazo de archivos sin contenido o tipos no permitidos, carga de comprobantes de pedidos y de entregas.
- `tests/performance.test.js` (6 tests): Paginación en `/api/users`, `/api/orders`, `/api/deliveries`, `/api/products` (verificando estructura `results`/`data`, `total`, `page`, `limit`, `totalPages`, flags booleanos) y verificación de respuesta de `/api/health`.

---

## 21. Credenciales de Prueba

Para probar el sistema completo tras ejecutar `npm run seed`:

### Usuario Administrador (Acceso al panel y operaciones protegidas)
- **URL de Login:** [http://localhost:5000/admin/login.html](http://localhost:5000/admin/login.html)
- **Email:** `admin@bunkerimports.com`
- **Contraseña:** `Admin123!`
- **Rol:** `ADMIN`

### Usuario Repartidor (Logística y despachos)
- **Email:** `courier@bunkerimports.com`
- **Contraseña:** `Courier123!`
- **Rol:** `COURIER`

---

## 22. Licencia y Créditos

Proyecto desarrollado como trabajo integrador de Backend para la plataforma **BUNKER IMPORTS**. Todos los derechos reservados.
