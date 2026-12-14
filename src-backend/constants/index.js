'use strict';

// Roles de usuario
const ROLES = Object.freeze({
  ADMIN: 'ADMIN',
  USER: 'USER',
  EDITOR: 'EDITOR',
  COURIER: 'COURIER'
});

// Estados de productos
const PRODUCT_STATUS = Object.freeze({
  AVAILABLE: 'active',
  OUT_OF_STOCK: 'soldout',
  INACTIVE: 'inactive'
});

// Estados de pedidos
const ORDER_STATUS = Object.freeze({
  PENDING: 'pending',
  PAID: 'paid',
  PREPARING: 'preparing',
  READY: 'ready',
  SHIPPED: 'shipped',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled'
});

const ORDER_STATUS_LABELS = Object.freeze({
  pending: 'Pendiente de pago',
  paid: 'Pago confirmado',
  preparing: 'Preparando pedido',
  ready: 'Listo para despachar',
  shipped: 'Enviado',
  delivered: 'Entregado',
  cancelled: 'Cancelado'
});

// Estados de entregas
const DELIVERY_STATUS = Object.freeze({
  PENDING: 'pending',
  ASSIGNED: 'assigned',
  PICKED_UP: 'picked_up',
  IN_TRANSIT: 'in_transit',
  DELIVERED: 'delivered',
  FAILED: 'failed',
  CANCELLED: 'cancelled'
});

// Prioridades
const PRIORITY = Object.freeze({
  LOW: 'low',
  NORMAL: 'normal',
  HIGH: 'high',
  URGENT: 'urgent'
});

// Métodos de pago
const PAYMENT_METHODS = Object.freeze({
  TRANSFER: 'transfer',
  CREDIT_CARD: 'credit_card',
  CARD: 'credit_card',
  CASH: 'cash',
  MERCADO_PAGO: 'mercado_pago'
});

const PAYMENT_METHOD_LABELS = Object.freeze({
  transfer: 'Transferencia Bancaria',
  credit_card: 'Tarjeta de Crédito',
  cash: 'Efectivo',
  mercado_pago: 'Mercado Pago'
});

// Métodos de envío
const SHIPPING_METHODS = Object.freeze({
  ANDREANI: 'andreani',
  STANDARD: 'andreani',
  EXPRESS: 'express',
  SHOWROOM: 'showroom',
  PICKUP: 'showroom'
});

const SHIPPING_METHOD_LABELS = Object.freeze({
  andreani: 'Envío Domicilio Andreani',
  express: 'Moto Express 24hs CABA/GBA',
  showroom: 'Retiro Showroom Recoleta'
});

// Estados de pago
const PAYMENT_STATUS = Object.freeze({
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  PAID: 'confirmed',
  FAILED: 'failed',
  REFUNDED: 'refunded'
});

// Géneros de productos
const GENDERS = Object.freeze({
  MASCULINO: 'masculino',
  FEMENINO: 'femenino',
  UNISEX: 'unisex'
});

// Familias olfativas
const FRAGRANCE_FAMILIES = Object.freeze([
  'Oriental Especiado',
  'Amaderado Oriental',
  'Gourmand Dulce',
  'Aromático Fougère',
  'Fresco Cítrico',
  'Floral Frutal',
  'Cuero y Ámbar',
  'Acuático Marino'
]);

// Tipos de documentos y comprobantes
const DOCUMENT_TYPES = Object.freeze({
  IDENTIFICATION: 'identification',
  ADDRESS_PROOF: 'address_proof',
  TAX_ID: 'tax_id',
  LICENSE: 'license',
  DELIVERY_RECEIPT: 'delivery_receipt',
  PAYMENT_RECEIPT: 'payment_receipt',
  OTHER: 'other'
});

// Tipos válidos según la entidad a la que se asocia el archivo
const USER_DOCUMENT_TYPES = Object.freeze(['identification', 'address_proof', 'tax_id', 'license', 'other']);
const ORDER_RECEIPT_TYPES = Object.freeze(['payment_receipt']);
const DELIVERY_RECEIPT_TYPES = Object.freeze(['delivery_receipt']);

// Estados de usuario
const USER_STATUS = Object.freeze({
  ACTIVE: 'active',
  INACTIVE: 'inactive'
});

// Estados a los que puede pasar un pedido. Si el cliente retira en el
// showroom, un pedido "ready" pasa directo a "delivered".
const ORDER_STATUS_TRANSITIONS = Object.freeze({
  pending: ['paid', 'cancelled'],
  paid: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['shipped', 'delivered', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: []
});

// Estados a los que puede pasar una entrega
const DELIVERY_STATUS_TRANSITIONS = Object.freeze({
  pending: ['assigned', 'cancelled'],
  assigned: ['picked_up', 'in_transit', 'pending', 'cancelled'],
  picked_up: ['in_transit', 'failed', 'cancelled'],
  in_transit: ['delivered', 'failed'],
  failed: ['assigned', 'pending', 'cancelled'],
  delivered: [],
  cancelled: []
});

// Costos de envío en pesos
const SHIPPING_COSTS = Object.freeze({
  express: 4500,
  andreani: 2500,
  showroom: 0
});

// Límites de paginación y cantidades
const PAGINATION = Object.freeze({
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 10,
  PRODUCTS_DEFAULT_LIMIT: 50,
  MAX_LIMIT: 100
});

const ORDER_LIMITS = Object.freeze({
  MAX_ITEMS: 30,
  MAX_QTY_PER_ITEM: 20
});

const MOCK_LIMITS = Object.freeze({
  MIN: 1,
  MAX: 100,
  SEED_MAX: 50
});

module.exports = {
  ROLES,
  PRODUCT_STATUS,
  ORDER_STATUS,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TRANSITIONS,
  DELIVERY_STATUS,
  DELIVERY_STATUS_TRANSITIONS,
  PRIORITY,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  SHIPPING_METHODS,
  SHIPPING_METHOD_LABELS,
  SHIPPING_COSTS,
  PAYMENT_STATUS,
  GENDERS,
  FRAGRANCE_FAMILIES,
  DOCUMENT_TYPES,
  USER_DOCUMENT_TYPES,
  ORDER_RECEIPT_TYPES,
  DELIVERY_RECEIPT_TYPES,
  USER_STATUS,
  PAGINATION,
  ORDER_LIMITS,
  MOCK_LIMITS
};
