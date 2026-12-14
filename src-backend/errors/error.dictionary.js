'use strict';

// Errores de la aplicación: código, mensaje y status HTTP

const ERROR_DICTIONARY = {
  // Autenticación y autorización
  INVALID_CREDENTIALS: {
    code: 'INVALID_CREDENTIALS',
    message: 'Credenciales inválidas. Verificá tu email y contraseña.',
    status: 401
  },
  UNAUTHORIZED: {
    code: 'UNAUTHORIZED',
    message: 'No estás autenticado. Iniciá sesión para continuar.',
    status: 401
  },
  FORBIDDEN: {
    code: 'FORBIDDEN',
    message: 'No tenés permisos para realizar esta acción.',
    status: 403
  },
  TOKEN_EXPIRED: {
    code: 'TOKEN_EXPIRED',
    message: 'Tu sesión expiró. Iniciá sesión nuevamente.',
    status: 401
  },

  // Usuarios
  USER_NOT_FOUND: {
    code: 'USER_NOT_FOUND',
    message: 'No se encontró el usuario solicitado.',
    status: 404
  },
  EMAIL_ALREADY_EXISTS: {
    code: 'EMAIL_ALREADY_EXISTS',
    message: 'Ya existe una cuenta registrada con ese email.',
    status: 409
  },
  CANNOT_SELF_ASSIGN_ADMIN: {
    code: 'CANNOT_SELF_ASSIGN_ADMIN',
    message: 'No podés asignarte un rol privilegiado (administrador, editor o repartidor) al registrarte.',
    status: 403
  },

  // Productos
  PRODUCT_NOT_FOUND: {
    code: 'PRODUCT_NOT_FOUND',
    message: 'No se encontró el producto solicitado.',
    status: 404
  },
  INVALID_PRICE: {
    code: 'INVALID_PRICE',
    message: 'El precio debe ser mayor a cero.',
    status: 400
  },
  INVALID_STOCK: {
    code: 'INVALID_STOCK',
    message: 'El stock no puede ser negativo.',
    status: 400
  },

  // Pedidos
  ORDER_NOT_FOUND: {
    code: 'ORDER_NOT_FOUND',
    message: 'No se encontró el pedido solicitado.',
    status: 404
  },
  INSUFFICIENT_STOCK: {
    code: 'INSUFFICIENT_STOCK',
    message: 'No hay stock suficiente para uno o más productos del pedido.',
    status: 409
  },
  EMPTY_ORDER: {
    code: 'EMPTY_ORDER',
    message: 'El pedido debe contener al menos un producto.',
    status: 400
  },
  INVALID_ORDER_STATUS: {
    code: 'INVALID_ORDER_STATUS',
    message: 'El estado del pedido no es válido.',
    status: 400
  },
  INVALID_QUANTITY: {
    code: 'INVALID_QUANTITY',
    message: 'La cantidad debe ser mayor a cero.',
    status: 400
  },
  PRODUCT_NOT_AVAILABLE: {
    code: 'PRODUCT_NOT_AVAILABLE',
    message: 'El producto no está disponible para la venta.',
    status: 409
  },
  INVALID_STATUS_TRANSITION: {
    code: 'INVALID_STATUS_TRANSITION',
    message: 'El cambio de estado solicitado no está permitido.',
    status: 409
  },

  // Entregas
  DELIVERY_NOT_FOUND: {
    code: 'DELIVERY_NOT_FOUND',
    message: 'No se encontró la entrega solicitada.',
    status: 404
  },
  INVALID_COURIER: {
    code: 'INVALID_COURIER',
    message: 'El usuario asignado no tiene el rol de repartidor (COURIER).',
    status: 400
  },
  INVALID_DELIVERY_STATUS: {
    code: 'INVALID_DELIVERY_STATUS',
    message: 'El estado de la entrega no es válido.',
    status: 400
  },

  // Mocks
  INVALID_MOCK_QUANTITY: {
    code: 'INVALID_MOCK_QUANTITY',
    message: 'La cantidad debe ser un número entre 1 y 100.',
    status: 400
  },
  MOCKS_DISABLED_IN_PROD: {
    code: 'MOCKS_DISABLED_IN_PROD',
    message: 'La carga de datos de prueba está deshabilitada en producción.',
    status: 403
  },

  // Carga de archivos
  FILE_REQUIRED: {
    code: 'FILE_REQUIRED',
    message: 'Se requiere un archivo para esta operación.',
    status: 400
  },
  INVALID_FILE_TYPE: {
    code: 'INVALID_FILE_TYPE',
    message: 'Tipo de archivo no permitido. Solo se aceptan imágenes (JPG, JPEG, PNG, WEBP) o documentos PDF.',
    status: 400
  },
  FILE_TOO_LARGE: {
    code: 'FILE_TOO_LARGE',
    message: 'El archivo excede el tamaño máximo permitido (5MB).',
    status: 400
  },
  INVALID_DOCUMENT_TYPE: {
    code: 'INVALID_DOCUMENT_TYPE',
    message: 'El tipo de documento especificado no es válido.',
    status: 400
  },
  UPLOAD_ERROR: {
    code: 'UPLOAD_ERROR',
    message: 'Error al procesar y almacenar el archivo.',
    status: 500
  },
  INVALID_FIELD_NAME: {
    code: 'INVALID_FIELD_NAME',
    message: 'El campo de archivo no es válido. Utilice "document", "receipt" o "file".',
    status: 400
  },

  // Validación y generales
  VALIDATION_ERROR: {
    code: 'VALIDATION_ERROR',
    message: 'Los datos enviados contienen errores.',
    status: 400
  },
  INVALID_ID: {
    code: 'INVALID_ID',
    message: 'El identificador enviado no tiene un formato válido.',
    status: 400
  },
  INVALID_JSON: {
    code: 'INVALID_JSON',
    message: 'El cuerpo de la solicitud no es un JSON válido.',
    status: 400
  },
  PAYLOAD_TOO_LARGE: {
    code: 'PAYLOAD_TOO_LARGE',
    message: 'El cuerpo de la solicitud excede el tamaño permitido.',
    status: 413
  },
  DUPLICATE_KEY: {
    code: 'DUPLICATE_KEY',
    message: 'Ya existe un registro con ese valor único.',
    status: 409
  },
  TOO_MANY_REQUESTS: {
    code: 'TOO_MANY_REQUESTS',
    message: 'Demasiadas solicitudes. Esperá unos minutos e intentá nuevamente.',
    status: 429
  },
  DATABASE_UNAVAILABLE: {
    code: 'DATABASE_UNAVAILABLE',
    message: 'La base de datos no está disponible en este momento.',
    status: 503
  },
  NOT_FOUND: {
    code: 'NOT_FOUND',
    message: 'El recurso solicitado no existe.',
    status: 404
  },
  INTERNAL_SERVER_ERROR: {
    code: 'INTERNAL_SERVER_ERROR',
    message: 'Ocurrió un error interno del servidor.',
    status: 500
  }
};

module.exports = ERROR_DICTIONARY;
