'use strict';

const swaggerJSDoc = require('swagger-jsdoc');
const {
  ROLES,
  PRODUCT_STATUS,
  ORDER_STATUS,
  DELIVERY_STATUS,
  PRIORITY,
  PAYMENT_METHODS,
  PAYMENT_STATUS,
  SHIPPING_METHODS,
  GENDERS,
  USER_DOCUMENT_TYPES,
  USER_STATUS,
  PAGINATION,
  MOCK_LIMITS
} = require('../constants');

const uniq = (obj) => [...new Set(Object.values(obj))];

// Helpers para mantener la especificación legible
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema) => ({ 'application/json': { schema } });
const errorRes = (description) => ({ description, content: json(ref('ErrorResponse')) });
const dataRes = (description, dataSchema) => ({
  description,
  content: json({
    allOf: [ref('SuccessResponse'), { type: 'object', properties: { data: dataSchema } }]
  })
});
const listRes = (description, itemSchema) => ({
  description,
  content: json({
    allOf: [ref('PaginatedResponse'), { type: 'object', properties: { data: { type: 'array', items: itemSchema } } }]
  })
});
const arrayRes = (description, itemSchema) => ({
  description,
  content: json({
    type: 'object',
    properties: {
      status: { type: 'string', example: 'success' },
      count: { type: 'integer', example: 1 },
      data: { type: 'array', items: itemSchema }
    }
  })
});
const pathId = (name = 'id', description = 'ID de MongoDB (24 caracteres hexadecimales)') => ({
  name, in: 'path', required: true, description, schema: { type: 'string', example: '665f1c2ab4d5e6f7a8b9c0d1' }
});
const query = (name, description, schema = { type: 'string' }) => ({ name, in: 'query', required: false, description, schema });
const pageParams = [
  query('page', 'Número de página (desde 1)', { type: 'integer', minimum: 1, default: 1 }),
  query('limit', `Resultados por página (máximo ${PAGINATION.MAX_LIMIT})`, { type: 'integer', minimum: 1, maximum: PAGINATION.MAX_LIMIT, default: PAGINATION.DEFAULT_LIMIT })
];
const qtyParam = query('qty', `Cantidad a generar (${MOCK_LIMITS.MIN}-${MOCK_LIMITS.MAX})`, { type: 'integer', minimum: MOCK_LIMITS.MIN, maximum: MOCK_LIMITS.MAX, default: 5 });
const bearer = [{ BearerAuth: [] }];
const optionalBearer = [{}, { BearerAuth: [] }];

const E400 = errorRes('Datos inválidos (VALIDATION_ERROR, INVALID_ID, INVALID_JSON, ...)');
const E401 = errorRes('No autenticado o token inválido/expirado (UNAUTHORIZED, TOKEN_EXPIRED)');
const E403 = errorRes('Sin permisos para la operación (FORBIDDEN)');
const E404 = (what) => errorRes(`${what} no encontrado`);
const E409 = (description) => errorRes(description);
const E429 = errorRes('Demasiadas solicitudes (TOO_MANY_REQUESTS)');

const multipartBody = (field, description, documentTypes, defaultType) => ({
  required: true,
  content: {
    'multipart/form-data': {
      schema: {
        type: 'object',
        required: [field],
        properties: {
          [field]: { type: 'string', format: 'binary', description },
          documentType: { type: 'string', enum: documentTypes, default: defaultType }
        }
      }
    }
  }
});

const uploadErrors = {
  400: errorRes('Archivo requerido, tipo/contenido no permitido o más de 5 MB (FILE_REQUIRED, INVALID_FILE_TYPE, FILE_TOO_LARGE, INVALID_DOCUMENT_TYPE, INVALID_FIELD_NAME)'),
  429: E429
};

const swaggerDefinition = {
  openapi: '3.0.3',
  info: {
    title: 'BUNKER IMPORTS API',
    version: '1.1.0',
    description: [
      'API REST de **BUNKER IMPORTS**, tienda online de perfumería árabe y de diseñador.',
      'Gestiona usuarios, catálogo de perfumes e inventario, pedidos (checkout con descuento por transferencia),',
      'entregas con seguimiento, documentos/comprobantes (Multer), mocks y diagnóstico.',
      '',
      '**Autenticación:** JWT en el header `Authorization: Bearer <token>` (se obtiene en `/api/users/login`).',
      '**Errores:** siempre con el formato `{ status: "error", code, message }`.',
      '**Paginación:** los listados nunca son ilimitados (`page`, `limit` ≤ 100).',
      '**Marcas y categorías:** no son entidades propias; son atributos del producto (`brand`, `category`) que se usan como filtros del catálogo.'
    ].join('\n')
  },
  servers: [{ url: '/', description: 'Servidor actual' }],
  tags: [
    { name: 'Health', description: 'Estado de la API y de la conexión a MongoDB' },
    { name: 'Users', description: 'Registro, login, perfiles, roles y documentos de usuarios' },
    { name: 'Products', description: 'Catálogo de perfumes, filtros por marca/categoría/género e inventario' },
    { name: 'Orders', description: 'Pedidos: checkout, seguimiento por código, estados y comprobantes de pago' },
    { name: 'Deliveries', description: 'Entregas: asignación de repartidor, estados, tracking y remitos' },
    { name: 'Mocks', description: 'Datos simulados (libre en desarrollo/test, solo ADMIN en producción; seed deshabilitado en producción)' },
    { name: 'Logger', description: 'Diagnóstico de niveles de Winston (libre en desarrollo/test, solo ADMIN en producción)' }
  ],
  components: {
    securitySchemes: {
      BearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Token JWT obtenido en /api/users/login' }
    },
    schemas: {
      Address: {
        type: 'object',
        properties: {
          street: { type: 'string', example: 'Av. Libertador 1500' },
          city: { type: 'string', example: 'CABA' },
          province: { type: 'string', example: 'Buenos Aires' },
          postalCode: { type: 'string', example: '1425' }
        }
      },
      DocumentMetadata: {
        type: 'object',
        description: 'Metadatos de un archivo guardado en disco (el archivo no se almacena en MongoDB)',
        properties: {
          _id: { type: 'string' },
          originalName: { type: 'string', example: 'dni-frente.jpg' },
          filename: { type: 'string', example: 'users-1733700000000-a1b2c3d4e5f6a7b8.jpg' },
          path: { type: 'string', example: 'uploads/users/users-1733700000000-a1b2c3d4e5f6a7b8.jpg' },
          mimetype: { type: 'string', example: 'image/jpeg' },
          size: { type: 'integer', example: 248133 },
          documentType: { type: 'string', example: 'identification' },
          uploadedBy: { type: 'string', nullable: true, description: 'Usuario que cargó el archivo' },
          uploadedAt: { type: 'string', format: 'date-time' }
        }
      },
      User: {
        type: 'object',
        properties: {
          _id: { type: 'string', example: '665f1c2ab4d5e6f7a8b9c0d1' },
          name: { type: 'string', example: 'Emir' },
          lastName: { type: 'string', example: 'Valenzuela' },
          email: { type: 'string', format: 'email', example: 'emir@example.com' },
          phone: { type: 'string', example: '+54 11 5555-0199' },
          role: { type: 'string', enum: Object.values(ROLES), example: ROLES.USER },
          status: { type: 'string', enum: Object.values(USER_STATUS), example: USER_STATUS.ACTIVE },
          address: ref('Address'),
          documents: { type: 'array', items: ref('DocumentMetadata') },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' }
        }
      },
      RegisterInput: {
        type: 'object',
        required: ['name', 'lastName', 'email', 'password'],
        properties: {
          name: { type: 'string', example: 'Juan' },
          lastName: { type: 'string', example: 'Pérez' },
          email: { type: 'string', format: 'email', example: 'juan.perez@example.com' },
          password: { type: 'string', minLength: 6, example: 'Password123' },
          phone: { type: 'string', example: '+54 11 4444-5555' },
          address: ref('Address')
        }
      },
      UserUpdateInput: {
        type: 'object',
        description: 'El propio usuario puede editar name, lastName, phone y address. Solo un ADMIN puede editar email, role y status.',
        properties: {
          name: { type: 'string' },
          lastName: { type: 'string' },
          phone: { type: 'string' },
          address: ref('Address'),
          email: { type: 'string', format: 'email' },
          role: { type: 'string', enum: Object.values(ROLES) },
          status: { type: 'string', enum: Object.values(USER_STATUS) }
        }
      },
      AuthResult: {
        type: 'object',
        properties: {
          user: ref('User'),
          token: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' }
        }
      },
      Product: {
        type: 'object',
        description: 'Perfume del catálogo',
        properties: {
          _id: { type: 'string', example: '665f1c2ab4d5e6f7a8b9c0d2' },
          name: { type: 'string', example: 'Khamrah Lattafa Eau de Parfum 100ml' },
          sku: { type: 'string', example: 'LAT-KHM-100' },
          slug: { type: 'string', example: 'khamrah-lattafa-edp' },
          brand: { type: 'string', example: 'Lattafa' },
          brandName: { type: 'string', example: 'Lattafa' },
          category: { type: 'array', items: { type: 'string' }, example: ['arabes', 'unisex'] },
          gender: { type: 'string', enum: Object.values(GENDERS), example: GENDERS.UNISEX },
          type: { type: 'string', example: 'Eau de Parfum' },
          price: { type: 'number', example: 85000 },
          compareAtPrice: { type: 'number', nullable: true, example: 95000 },
          stock: { type: 'integer', example: 15 },
          minStock: { type: 'integer', example: 2 },
          status: { type: 'string', enum: Object.values(PRODUCT_STATUS), example: PRODUCT_STATUS.AVAILABLE },
          sizes: { type: 'array', items: { type: 'string' }, example: ['100ml'] },
          imageFile: { type: 'string', example: 'khamrah.jpg' },
          shortDescription: { type: 'string' },
          description: { type: 'string' },
          notes: {
            type: 'object',
            properties: {
              top: { type: 'array', items: { type: 'string' } },
              heart: { type: 'array', items: { type: 'string' } },
              base: { type: 'array', items: { type: 'string' } }
            }
          },
          fragranceFamily: { type: 'string', example: 'Gourmand Dulce' },
          featured: { type: 'boolean' },
          bestseller: { type: 'boolean' },
          newArrival: { type: 'boolean' },
          discount: { type: 'number', example: 0 }
        }
      },
      ProductAdmin: {
        allOf: [ref('Product'), { type: 'object', properties: { costPrice: { type: 'number', example: 45000, description: 'Solo visible para ADMIN/EDITOR' } } }]
      },
      ProductInput: {
        type: 'object',
        required: ['name', 'sku', 'brand', 'price'],
        properties: {
          name: { type: 'string', example: 'Asad Lattafa Eau de Parfum 100ml' },
          sku: { type: 'string', example: 'LAT-ASD-100' },
          slug: { type: 'string', description: 'Se genera a partir del nombre si no se envía' },
          brand: { type: 'string', example: 'Lattafa' },
          category: { type: 'array', items: { type: 'string' }, example: ['arabes', 'masculino'] },
          gender: { type: 'string', enum: Object.values(GENDERS) },
          price: { type: 'number', minimum: 1, example: 88000 },
          costPrice: { type: 'number', example: 46000 },
          stock: { type: 'integer', minimum: 0, example: 12 },
          status: { type: 'string', enum: Object.values(PRODUCT_STATUS) },
          imageFile: { type: 'string', example: 'asad.jpg' }
        }
      },
      OrderItem: {
        type: 'object',
        properties: {
          product: { type: 'string', example: '665f1c2ab4d5e6f7a8b9c0d2' },
          name: { type: 'string', example: 'Khamrah Lattafa EDP' },
          brandName: { type: 'string', example: 'Lattafa' },
          sku: { type: 'string', example: 'LAT-KHM-100' },
          size: { type: 'string', example: '100ml' },
          price: { type: 'number', example: 85000 },
          qty: { type: 'integer', example: 2 },
          imageFile: { type: 'string' }
        }
      },
      Order: {
        type: 'object',
        properties: {
          _id: { type: 'string', example: '665f1c2ab4d5e6f7a8b9c0d3' },
          orderCode: { type: 'string', example: 'BK-45812' },
          user: { type: 'string', nullable: true, description: 'Cliente registrado (null en compras como invitado)' },
          customerSnapshot: {
            type: 'object',
            properties: { name: { type: 'string' }, email: { type: 'string' }, phone: { type: 'string' }, dni: { type: 'string' } }
          },
          items: { type: 'array', items: ref('OrderItem') },
          subtotal: { type: 'number', example: 170000 },
          discount: { type: 'number', example: 17000, description: '10% por transferencia (TRANSFER_DISCOUNT_PERCENT)' },
          shippingCost: { type: 'number', example: 0 },
          total: { type: 'number', example: 153000 },
          paymentMethod: { type: 'string', enum: uniq(PAYMENT_METHODS), example: PAYMENT_METHODS.TRANSFER },
          paymentStatus: { type: 'string', enum: uniq(PAYMENT_STATUS), example: PAYMENT_STATUS.PENDING },
          shippingMethod: { type: 'string', enum: uniq(SHIPPING_METHODS), example: SHIPPING_METHODS.STANDARD },
          deliveryAddress: ref('Address'),
          status: { type: 'string', enum: Object.values(ORDER_STATUS), example: ORDER_STATUS.PENDING },
          receipts: { type: 'array', items: ref('DocumentMetadata') },
          createdAt: { type: 'string', format: 'date-time' }
        }
      },
      OrderInput: {
        type: 'object',
        required: ['items', 'paymentMethod', 'shippingMethod'],
        properties: {
          items: {
            type: 'array',
            minItems: 1,
            maxItems: 30,
            items: {
              type: 'object',
              required: ['productId', 'qty'],
              properties: {
                productId: { type: 'string', example: '665f1c2ab4d5e6f7a8b9c0d2' },
                qty: { type: 'integer', minimum: 1, maximum: 20, example: 1 },
                size: { type: 'string', example: '100ml' }
              }
            }
          },
          paymentMethod: { type: 'string', enum: uniq(PAYMENT_METHODS), example: PAYMENT_METHODS.TRANSFER },
          shippingMethod: { type: 'string', enum: uniq(SHIPPING_METHODS), example: SHIPPING_METHODS.STANDARD },
          customerSnapshot: { type: 'object', properties: { name: { type: 'string' }, email: { type: 'string' }, phone: { type: 'string' }, dni: { type: 'string' } } },
          deliveryAddress: {
            allOf: [ref('Address'), { type: 'object', properties: { name: { type: 'string' }, phone: { type: 'string' } } }]
          },
          notes: { type: 'string', maxLength: 500 }
        }
      },
      OrderTracking: {
        type: 'object',
        description: 'Vista pública de seguimiento: sin datos personales del cliente',
        properties: {
          orderCode: { type: 'string', example: 'BK-45812' },
          status: { type: 'string', enum: Object.values(ORDER_STATUS) },
          statusLabel: { type: 'string', example: 'Enviado' },
          paymentStatus: { type: 'string' },
          shippingMethod: { type: 'string' },
          items: { type: 'array', items: ref('OrderItem') },
          total: { type: 'number' },
          delivery: {
            type: 'object',
            nullable: true,
            properties: {
              status: { type: 'string', enum: Object.values(DELIVERY_STATUS) },
              trackingCode: { type: 'string', example: 'AND-54219801AR' },
              dispatchedAt: { type: 'string', format: 'date-time', nullable: true },
              deliveredAt: { type: 'string', format: 'date-time', nullable: true }
            }
          }
        }
      },
      Delivery: {
        type: 'object',
        properties: {
          _id: { type: 'string', example: '665f1c2ab4d5e6f7a8b9c0d4' },
          order: { type: 'string', example: '665f1c2ab4d5e6f7a8b9c0d3' },
          courier: { type: 'string', nullable: true, example: '665f1c2ab4d5e6f7a8b9c0d1' },
          shippingMethod: { type: 'string', enum: [SHIPPING_METHODS.STANDARD, SHIPPING_METHODS.EXPRESS] },
          address: ref('Address'),
          status: { type: 'string', enum: Object.values(DELIVERY_STATUS), example: DELIVERY_STATUS.ASSIGNED },
          priority: { type: 'string', enum: Object.values(PRIORITY), example: PRIORITY.NORMAL },
          trackingCode: { type: 'string', nullable: true, example: 'AND-54219801AR' },
          assignedAt: { type: 'string', format: 'date-time', nullable: true },
          dispatchedAt: { type: 'string', format: 'date-time', nullable: true },
          deliveredAt: { type: 'string', format: 'date-time', nullable: true },
          receipts: { type: 'array', items: ref('DocumentMetadata') }
        }
      },
      PaginationMetadata: {
        type: 'object',
        properties: {
          page: { type: 'integer', example: 1 },
          limit: { type: 'integer', example: 10 },
          total: { type: 'integer', example: 45 },
          totalPages: { type: 'integer', example: 5 },
          hasNextPage: { type: 'boolean', example: true },
          hasPrevPage: { type: 'boolean', example: false },
          results: { type: 'integer', example: 10 }
        }
      },
      SuccessResponse: {
        type: 'object',
        properties: {
          status: { type: 'string', example: 'success' },
          message: { type: 'string', example: 'Operación realizada correctamente' },
          data: { type: 'object' }
        }
      },
      PaginatedResponse: {
        type: 'object',
        properties: {
          status: { type: 'string', example: 'success' },
          count: { type: 'integer', example: 10 },
          data: { type: 'array', items: { type: 'object' } },
          page: { type: 'integer' },
          limit: { type: 'integer' },
          total: { type: 'integer' },
          totalPages: { type: 'integer' },
          hasNextPage: { type: 'boolean' },
          hasPrevPage: { type: 'boolean' },
          pagination: ref('PaginationMetadata')
        }
      },
      ErrorResponse: {
        type: 'object',
        required: ['status', 'code', 'message'],
        properties: {
          status: { type: 'string', example: 'error' },
          code: { type: 'string', example: 'PRODUCT_NOT_FOUND' },
          message: { type: 'string', example: 'No se encontró el producto solicitado.' },
          details: { description: 'Detalle de validación (opcional)', oneOf: [{ type: 'array', items: { type: 'object' } }, { type: 'array', items: { type: 'string' } }] }
        }
      },
      HealthResponse: {
        type: 'object',
        properties: {
          status: { type: 'string', example: 'success' },
          message: { type: 'string', example: 'Bunker Imports API operativa' },
          environment: { type: 'string', example: 'production' },
          database: { type: 'string', enum: ['connected', 'disconnected', 'connecting', 'disconnecting'], example: 'connected' },
          uptime: { type: 'string', example: '124s' },
          uptimeSeconds: { type: 'integer', example: 124 },
          timestamp: { type: 'string', format: 'date-time' }
        }
      },
      SeedResult: {
        type: 'object',
        properties: {
          status: { type: 'string', example: 'success' },
          message: { type: 'string' },
          inserted: {
            type: 'object',
            properties: {
              users: { type: 'integer' }, couriers: { type: 'integer' }, products: { type: 'integer' },
              orders: { type: 'integer' }, deliveries: { type: 'integer' }
            }
          }
        }
      }
    }
  },
  paths: {
    // Health
    '/api/health': {
      get: {
        tags: ['Health'],
        summary: 'Health check de la API y de MongoDB',
        description: 'Sin autenticación ni rate limit. Responde 503 si MongoDB no está conectado (lo usa el HEALTHCHECK de Docker).',
        responses: {
          200: { description: 'API operativa y base conectada', content: json(ref('HealthResponse')) },
          503: { description: 'Sin conexión a la base de datos', content: json(ref('HealthResponse')) }
        }
      }
    },

    // Users
    '/api/users/register': {
      post: {
        tags: ['Users'],
        summary: 'Registrar un cliente',
        description: 'Siempre crea usuarios con rol USER. Enviar un rol privilegiado devuelve 403. Límite: RATE_LIMIT_AUTH_MAX por ventana.',
        requestBody: { required: true, content: json(ref('RegisterInput')) },
        responses: { 201: dataRes('Usuario registrado (incluye token)', ref('AuthResult')), 400: E400, 403: errorRes('Rol privilegiado no permitido (CANNOT_SELF_ASSIGN_ADMIN)'), 409: E409('Email ya registrado (EMAIL_ALREADY_EXISTS)'), 429: E429 }
      }
    },
    '/api/users/login': {
      post: {
        tags: ['Users'],
        summary: 'Iniciar sesión y obtener un JWT',
        description: 'Límite de intentos fallidos: RATE_LIMIT_AUTH_MAX por ventana de RATE_LIMIT_WINDOW_MINUTES.',
        requestBody: {
          required: true,
          content: json({ type: 'object', required: ['email', 'password'], properties: { email: { type: 'string', example: 'admin@bunkerimports.com' }, password: { type: 'string', example: 'Admin123!' } } })
        },
        responses: { 200: dataRes('Login exitoso', ref('AuthResult')), 400: E400, 401: errorRes('Credenciales inválidas (INVALID_CREDENTIALS)'), 429: E429 }
      }
    },
    '/api/users/me': {
      get: {
        tags: ['Users'], summary: 'Perfil del usuario autenticado', security: bearer,
        responses: { 200: dataRes('Perfil', ref('User')), 401: E401 }
      }
    },
    '/api/users/couriers': {
      get: {
        tags: ['Users'], summary: 'Listar repartidores (ADMIN/EDITOR)', security: bearer,
        responses: { 200: arrayRes('Repartidores (máximo 100)', ref('User')), 401: E401, 403: E403 }
      }
    },
    '/api/users': {
      get: {
        tags: ['Users'], summary: 'Listar usuarios con filtros y paginación (ADMIN/EDITOR)', security: bearer,
        parameters: [
          query('role', 'Filtrar por rol', { type: 'string', enum: Object.values(ROLES) }),
          query('status', 'Filtrar por estado', { type: 'string', enum: Object.values(USER_STATUS) }),
          query('search', 'Buscar por nombre, apellido o email'),
          ...pageParams
        ],
        responses: { 200: listRes('Usuarios paginados', ref('User')), 401: E401, 403: E403 }
      }
    },
    '/api/users/{id}': {
      get: {
        tags: ['Users'], summary: 'Obtener un usuario (el propio o cualquiera si es ADMIN/EDITOR)', security: bearer,
        parameters: [pathId()],
        responses: { 200: dataRes('Usuario', ref('User')), 400: E400, 401: E401, 403: E403, 404: E404('Usuario') }
      },
      put: {
        tags: ['Users'], summary: 'Actualizar un usuario', security: bearer,
        description: 'El propio usuario edita sus datos personales; cambiar email, rol o estado requiere ADMIN.',
        parameters: [pathId()],
        requestBody: { required: true, content: json(ref('UserUpdateInput')) },
        responses: { 200: dataRes('Usuario actualizado', ref('User')), 400: E400, 401: E401, 403: E403, 404: E404('Usuario') }
      },
      delete: {
        tags: ['Users'], summary: 'Eliminar un usuario (ADMIN)', security: bearer,
        parameters: [pathId()],
        responses: { 200: dataRes('Usuario eliminado', ref('User')), 401: E401, 403: E403, 404: E404('Usuario') }
      }
    },
    '/api/users/{id}/documents': {
      post: {
        tags: ['Users'], summary: 'Cargar documento de un usuario (DNI, comprobante de domicilio, CUIT, licencia)', security: bearer,
        description: 'Campo de archivo: `document`. JPG, PNG, WEBP o PDF; máximo 5 MB; se valida el contenido real del archivo. El propio usuario o ADMIN/EDITOR.',
        parameters: [pathId('id', 'ID del usuario')],
        requestBody: multipartBody('document', 'Archivo (JPG, PNG, WEBP o PDF, máx 5 MB)', USER_DOCUMENT_TYPES, 'identification'),
        responses: {
          200: dataRes('Documento guardado', { type: 'object', properties: { user: ref('User'), document: ref('DocumentMetadata') } }),
          ...uploadErrors, 401: E401, 403: E403, 404: E404('Usuario')
        }
      },
      get: {
        tags: ['Users'], summary: 'Listar documentos de un usuario', security: bearer,
        parameters: [pathId('id', 'ID del usuario')],
        responses: { 200: arrayRes('Metadatos de documentos', ref('DocumentMetadata')), 401: E401, 403: E403, 404: E404('Usuario') }
      }
    },

    // Products
    '/api/products': {
      get: {
        tags: ['Products'], summary: 'Catálogo público de perfumes',
        description: `Paginado (por defecto ${PAGINATION.PRODUCTS_DEFAULT_LIMIT}, máximo ${PAGINATION.MAX_LIMIT}). No incluye costPrice ni productos inactivos.`,
        parameters: [
          query('search', 'Texto en nombre, marca, etiquetas o familia olfativa'),
          query('brand', 'Marca (ej. Lattafa, Armaf)'),
          query('category', 'Categoría (ej. arabes, disenador, masculino)'),
          query('gender', 'Género', { type: 'string', enum: Object.values(GENDERS) }),
          query('featured', 'Solo destacados', { type: 'boolean' }),
          query('bestseller', 'Solo más vendidos', { type: 'boolean' }),
          query('newArrival', 'Solo novedades', { type: 'boolean' }),
          query('hasDiscount', 'Solo con descuento', { type: 'boolean' }),
          query('inStock', 'Solo con stock', { type: 'boolean' }),
          query('minPrice', 'Precio mínimo', { type: 'number' }),
          query('maxPrice', 'Precio máximo', { type: 'number' }),
          query('sort', 'Orden', { type: 'string', enum: ['price-asc', 'price-desc', 'name-asc', 'name-desc', 'rating', 'bestseller', 'newest'] }),
          ...pageParams
        ],
        responses: { 200: listRes('Perfumes paginados', ref('Product')), 429: E429 }
      },
      post: {
        tags: ['Products'], summary: 'Crear un perfume (ADMIN/EDITOR)', security: bearer,
        requestBody: { required: true, content: json(ref('ProductInput')) },
        responses: { 201: dataRes('Producto creado', ref('ProductAdmin')), 400: errorRes('Datos inválidos (VALIDATION_ERROR, INVALID_PRICE, INVALID_STOCK)'), 401: E401, 403: E403, 409: E409('SKU o slug duplicado (DUPLICATE_KEY)') }
      }
    },
    '/api/products/slug/{slug}': {
      get: {
        tags: ['Products'], summary: 'Detalle de un perfume por slug',
        parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string', example: 'khamrah-lattafa-edp' } }],
        responses: { 200: dataRes('Producto', ref('Product')), 404: E404('Producto') }
      }
    },
    '/api/products/admin': {
      get: {
        tags: ['Products'], summary: 'Listado administrativo (incluye costPrice e inactivos) — ADMIN/EDITOR', security: bearer,
        parameters: [query('status', 'Estado', { type: 'string', enum: Object.values(PRODUCT_STATUS) }), query('search', 'Texto a buscar'), query('brand', 'Marca'), ...pageParams],
        responses: { 200: listRes('Productos paginados', ref('ProductAdmin')), 401: E401, 403: E403 }
      }
    },
    '/api/products/{id}': {
      get: {
        tags: ['Products'], summary: 'Detalle de un perfume por ID',
        parameters: [pathId()],
        responses: { 200: dataRes('Producto', ref('Product')), 400: E400, 404: E404('Producto') }
      },
      put: {
        tags: ['Products'], summary: 'Actualizar un perfume (ADMIN/EDITOR)', security: bearer,
        parameters: [pathId()],
        requestBody: { required: true, content: json(ref('ProductInput')) },
        responses: { 200: dataRes('Producto actualizado', ref('ProductAdmin')), 400: E400, 401: E401, 403: E403, 404: E404('Producto') }
      },
      delete: {
        tags: ['Products'], summary: 'Eliminar un perfume (ADMIN)', security: bearer,
        parameters: [pathId()],
        responses: { 200: dataRes('Producto eliminado', ref('Product')), 401: E401, 403: E403, 404: E404('Producto') }
      }
    },
    '/api/products/{id}/stock': {
      patch: {
        tags: ['Products'], summary: 'Ajustar stock de inventario (ADMIN/EDITOR)', security: bearer,
        description: 'Actualiza automáticamente el estado (active ↔ soldout). No reactiva productos inactivos.',
        parameters: [pathId()],
        requestBody: { required: true, content: json({ type: 'object', required: ['stock'], properties: { stock: { type: 'integer', minimum: 0, example: 25 }, reason: { type: 'string', example: 'Ingreso de mercadería' } } }) },
        responses: { 200: dataRes('Stock actualizado', ref('Product')), 400: errorRes('Stock inválido (INVALID_STOCK)'), 401: E401, 403: E403, 404: E404('Producto') }
      }
    },

    // Orders
    '/api/orders': {
      post: {
        tags: ['Orders'], summary: 'Crear un pedido (checkout)', security: optionalBearer,
        description: [
          'Compra como invitado o con token. Los importes se calculan en el servidor: 10% de descuento por transferencia,',
          'envío Andreani gratis desde FREE_SHIPPING_THRESHOLD, moto express con costo fijo, retiro en showroom sin costo.',
          'El stock se reserva de forma atómica y se crea la entrega automáticamente si hay envío.'
        ].join(' '),
        requestBody: { required: true, content: json(ref('OrderInput')) },
        responses: {
          201: dataRes('Pedido creado', ref('Order')),
          400: errorRes('Datos inválidos (EMPTY_ORDER, INVALID_QUANTITY, VALIDATION_ERROR, INVALID_ID)'),
          404: E404('Producto'),
          409: E409('Sin stock o producto no disponible (INSUFFICIENT_STOCK, PRODUCT_NOT_AVAILABLE)'),
          429: E429
        }
      },
      get: {
        tags: ['Orders'], summary: 'Listar pedidos (ADMIN/EDITOR)', security: bearer,
        parameters: [
          query('status', 'Estado', { type: 'string', enum: Object.values(ORDER_STATUS) }),
          query('user', 'ID del cliente'),
          query('paymentMethod', 'Método de pago', { type: 'string', enum: uniq(PAYMENT_METHODS) }),
          ...pageParams
        ],
        responses: { 200: listRes('Pedidos paginados', ref('Order')), 401: E401, 403: E403 }
      }
    },
    '/api/orders/code/{code}': {
      get: {
        tags: ['Orders'], summary: 'Seguimiento de un pedido por código (tracking)', security: optionalBearer,
        description: 'Sin token devuelve la vista pública (OrderTracking) sin datos personales. El dueño del pedido o el personal reciben el pedido completo.',
        parameters: [{ name: 'code', in: 'path', required: true, schema: { type: 'string', example: 'BK-45812' } }],
        responses: { 200: dataRes('Seguimiento o pedido completo', { oneOf: [ref('OrderTracking'), ref('Order')] }), 404: E404('Pedido') }
      }
    },
    '/api/orders/my-orders': {
      get: {
        tags: ['Orders'], summary: 'Pedidos del usuario autenticado', security: bearer,
        parameters: pageParams,
        responses: { 200: listRes('Pedidos paginados', ref('Order')), 401: E401 }
      }
    },
    '/api/orders/{id}': {
      get: {
        tags: ['Orders'], summary: 'Detalle de un pedido (dueño o ADMIN/EDITOR)', security: bearer,
        parameters: [pathId()],
        responses: { 200: dataRes('Pedido', ref('Order')), 400: E400, 401: E401, 403: E403, 404: E404('Pedido') }
      }
    },
    '/api/orders/{id}/status': {
      patch: {
        tags: ['Orders'], summary: 'Cambiar el estado de un pedido (ADMIN/EDITOR)', security: bearer,
        description: [
          'Transiciones permitidas: pending→paid|cancelled · paid→preparing|cancelled · preparing→ready|cancelled ·',
          'ready→shipped|delivered|cancelled · shipped→delivered. Al cancelar se repone el stock y se cancelan las entregas pendientes.'
        ].join(' '),
        parameters: [pathId()],
        requestBody: { required: true, content: json({ type: 'object', required: ['status'], properties: { status: { type: 'string', enum: Object.values(ORDER_STATUS), example: ORDER_STATUS.PAID } } }) },
        responses: {
          200: dataRes('Pedido actualizado', ref('Order')),
          400: errorRes('Estado inexistente (INVALID_ORDER_STATUS)'),
          401: E401, 403: E403, 404: E404('Pedido'),
          409: E409('Transición no permitida (INVALID_STATUS_TRANSITION)')
        }
      }
    },
    '/api/orders/{id}/receipt': {
      post: {
        tags: ['Orders'], summary: 'Cargar comprobante de pago o transferencia', security: optionalBearer,
        description: 'Campo de archivo: `receipt`. `id` acepta el ID o el código del pedido. Pedidos de clientes registrados: solo el dueño o el personal. Pedidos de invitados: se permite sin token.',
        parameters: [pathId('id', 'ID de MongoDB o código del pedido (BK-xxxxx)')],
        requestBody: multipartBody('receipt', 'Comprobante (JPG, PNG, WEBP o PDF, máx 5 MB)', ['payment_receipt'], 'payment_receipt'),
        responses: {
          200: dataRes('Comprobante guardado', { type: 'object', properties: { order: { type: 'object' }, receipt: ref('DocumentMetadata') } }),
          ...uploadErrors, 401: E401, 403: E403, 404: E404('Pedido')
        }
      }
    },
    '/api/orders/{id}/receipts': {
      get: {
        tags: ['Orders'], summary: 'Listar comprobantes de un pedido (dueño o ADMIN/EDITOR)', security: bearer,
        parameters: [pathId('id', 'ID de MongoDB o código del pedido')],
        responses: { 200: arrayRes('Comprobantes', ref('DocumentMetadata')), 401: E401, 403: E403, 404: E404('Pedido') }
      }
    },

    // Deliveries
    '/api/deliveries': {
      get: {
        tags: ['Deliveries'], summary: 'Listar entregas (ADMIN/EDITOR; un COURIER solo ve las suyas)', security: bearer,
        parameters: [
          query('status', 'Estado', { type: 'string', enum: Object.values(DELIVERY_STATUS) }),
          query('courier', 'ID del repartidor'),
          query('shippingMethod', 'Método de envío', { type: 'string', enum: [SHIPPING_METHODS.STANDARD, SHIPPING_METHODS.EXPRESS] }),
          ...pageParams
        ],
        responses: { 200: listRes('Entregas paginadas', ref('Delivery')), 401: E401, 403: E403 }
      },
      post: {
        tags: ['Deliveries'], summary: 'Crear una entrega para un pedido (ADMIN/EDITOR)', security: bearer,
        description: 'Las entregas se crean automáticamente con el pedido; este endpoint permite crearla manualmente (una activa por pedido).',
        requestBody: {
          required: true,
          content: json({
            type: 'object', required: ['order'],
            properties: {
              order: { type: 'string', example: '665f1c2ab4d5e6f7a8b9c0d3' },
              courier: { type: 'string', description: 'ID de un usuario con rol COURIER' },
              shippingMethod: { type: 'string', enum: [SHIPPING_METHODS.STANDARD, SHIPPING_METHODS.EXPRESS] },
              address: ref('Address'),
              priority: { type: 'string', enum: Object.values(PRIORITY) },
              notes: { type: 'string' }
            }
          })
        },
        responses: {
          201: dataRes('Entrega creada', ref('Delivery')),
          400: errorRes('Datos inválidos o repartidor sin rol COURIER (INVALID_COURIER, INVALID_ORDER_STATUS)'),
          401: E401, 403: E403, 404: E404('Pedido'), 409: E409('El pedido ya tiene una entrega activa (DUPLICATE_KEY)')
        }
      }
    },
    '/api/deliveries/order/{orderId}': {
      get: {
        tags: ['Deliveries'], summary: 'Entrega de un pedido (tracking para el cliente dueño, repartidor asignado o personal)', security: bearer,
        parameters: [pathId('orderId', 'ID del pedido')],
        responses: { 200: dataRes('Entrega', ref('Delivery')), 400: E400, 401: E401, 403: E403, 404: E404('Entrega') }
      }
    },
    '/api/deliveries/{id}': {
      get: {
        tags: ['Deliveries'], summary: 'Detalle de una entrega', security: bearer,
        parameters: [pathId()],
        responses: { 200: dataRes('Entrega', ref('Delivery')), 400: E400, 401: E401, 403: E403, 404: E404('Entrega') }
      }
    },
    '/api/deliveries/{id}/courier': {
      patch: {
        tags: ['Deliveries'], summary: 'Asignar repartidor (ADMIN/EDITOR)', security: bearer,
        description: 'Solo usuarios activos con rol COURIER. Genera el código de seguimiento (trackingCode).',
        parameters: [pathId()],
        requestBody: { required: true, content: json({ type: 'object', required: ['courierId'], properties: { courierId: { type: 'string' } } }) },
        responses: { 200: dataRes('Repartidor asignado', ref('Delivery')), 400: errorRes('Repartidor inválido (INVALID_COURIER)'), 401: E401, 403: E403, 404: E404('Entrega'), 409: E409('Entrega ya despachada (INVALID_STATUS_TRANSITION)') }
      }
    },
    '/api/deliveries/{id}/status': {
      patch: {
        tags: ['Deliveries'], summary: 'Actualizar estado de una entrega (personal o repartidor asignado)', security: bearer,
        description: [
          'Transiciones: pending→assigned|cancelled · assigned→picked_up|in_transit|pending|cancelled · picked_up→in_transit|failed|cancelled ·',
          'in_transit→delivered|failed · failed→assigned|pending|cancelled. Al despachar/entregar se actualiza el pedido (shipped/delivered).'
        ].join(' '),
        parameters: [pathId()],
        requestBody: { required: true, content: json({ type: 'object', required: ['status'], properties: { status: { type: 'string', enum: Object.values(DELIVERY_STATUS) } } }) },
        responses: {
          200: dataRes('Entrega actualizada', ref('Delivery')),
          400: errorRes('Estado inexistente o falta repartidor (INVALID_DELIVERY_STATUS, INVALID_COURIER)'),
          401: E401, 403: E403, 404: E404('Entrega'),
          409: E409('Transición no permitida (INVALID_STATUS_TRANSITION)')
        }
      }
    },
    '/api/deliveries/{id}/receipt': {
      post: {
        tags: ['Deliveries'], summary: 'Cargar remito o comprobante de entrega (personal o repartidor asignado)', security: bearer,
        description: 'Campo de archivo: `receipt`. JPG, PNG, WEBP o PDF; máximo 5 MB.',
        parameters: [pathId()],
        requestBody: multipartBody('receipt', 'Remito firmado (JPG, PNG, WEBP o PDF, máx 5 MB)', ['delivery_receipt'], 'delivery_receipt'),
        responses: {
          200: dataRes('Comprobante guardado', { type: 'object', properties: { delivery: ref('Delivery'), receipt: ref('DocumentMetadata') } }),
          ...uploadErrors, 401: E401, 403: E403, 404: E404('Entrega')
        }
      }
    },
    '/api/deliveries/{id}/receipts': {
      get: {
        tags: ['Deliveries'], summary: 'Listar comprobantes de una entrega', security: bearer,
        parameters: [pathId()],
        responses: { 200: arrayRes('Comprobantes', ref('DocumentMetadata')), 401: E401, 403: E403, 404: E404('Entrega') }
      }
    },

    // Mocks
    '/api/mocks/users': {
      get: {
        tags: ['Mocks'], summary: 'Generar clientes simulados (no se guardan)', security: optionalBearer,
        parameters: [qtyParam],
        responses: { 200: arrayRes('Clientes simulados', ref('User')), 400: errorRes('Cantidad inválida (INVALID_MOCK_QUANTITY)'), 401: E401, 403: E403, 429: E429 }
      }
    },
    '/api/mocks/couriers': {
      get: {
        tags: ['Mocks'], summary: 'Generar repartidores simulados (no se guardan)', security: optionalBearer,
        parameters: [qtyParam],
        responses: { 200: arrayRes('Repartidores simulados', ref('User')), 400: errorRes('Cantidad inválida (INVALID_MOCK_QUANTITY)'), 401: E401, 403: E403, 429: E429 }
      }
    },
    '/api/mocks/products': {
      get: {
        tags: ['Mocks'], summary: 'Generar perfumes simulados compatibles con el schema de Product (no se guardan)', security: optionalBearer,
        parameters: [qtyParam],
        responses: { 200: arrayRes('Perfumes simulados', ref('ProductAdmin')), 400: errorRes('Cantidad inválida (INVALID_MOCK_QUANTITY)'), 401: E401, 403: E403, 429: E429 }
      }
    },
    '/api/mocks/orders': {
      get: {
        tags: ['Mocks'], summary: 'Generar pedidos simulados con importes calculados por las reglas reales (no se guardan)', security: optionalBearer,
        parameters: [qtyParam],
        responses: { 200: arrayRes('Pedidos simulados', ref('Order')), 400: errorRes('Cantidad inválida (INVALID_MOCK_QUANTITY)'), 401: E401, 403: E403, 429: E429 }
      }
    },
    '/api/mocks/deliveries': {
      get: {
        tags: ['Mocks'], summary: 'Generar entregas simuladas coherentes (no se guardan)', security: optionalBearer,
        parameters: [qtyParam],
        responses: { 200: arrayRes('Entregas simuladas', ref('Delivery')), 400: errorRes('Cantidad inválida (INVALID_MOCK_QUANTITY)'), 401: E401, 403: E403, 429: E429 }
      }
    },
    '/api/mocks/seed': {
      post: {
        tags: ['Mocks'], summary: 'Insertar datos de prueba relacionados en la base (deshabilitado en producción)',
        description: `Cada cantidad entre ${MOCK_LIMITS.MIN} y ${MOCK_LIMITS.SEED_MAX} (products admite 0 = solo si no hay stock). deliveries no puede superar orders.`,
        requestBody: {
          content: json({
            type: 'object',
            properties: {
              users: { type: 'integer', default: 5 },
              couriers: { type: 'integer', default: 2 },
              products: { type: 'integer', default: 0 },
              orders: { type: 'integer', default: 5 },
              deliveries: { type: 'integer', default: 3 }
            }
          })
        },
        responses: { 201: { description: 'Datos insertados', content: json(ref('SeedResult')) }, 400: errorRes('Cantidad inválida (INVALID_MOCK_QUANTITY)'), 403: errorRes('Deshabilitado en producción (MOCKS_DISABLED_IN_PROD)'), 429: E429 }
      }
    },

    // Logger
    '/api/logger/test': {
      get: {
        tags: ['Logger'], summary: 'Emitir un log en cada nivel (fatal, error, warning, info, http, debug)', security: optionalBearer,
        responses: {
          200: {
            description: 'Prueba ejecutada',
            content: json({ type: 'object', properties: { status: { type: 'string' }, message: { type: 'string' }, levelsTested: { type: 'array', items: { type: 'string' } } } })
          },
          401: E401, 403: E403, 429: E429
        }
      }
    }
  }
};

const swaggerSpec = swaggerJSDoc({ swaggerDefinition, apis: [] });

module.exports = swaggerSpec;
