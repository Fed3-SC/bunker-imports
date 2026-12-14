'use strict';

const crypto = require('crypto');
const mongoose = require('mongoose');
const { fakerES: faker } = require('@faker-js/faker');
const config = require('../config/env.config');
const CustomError = require('../errors/CustomError');
const {
  ROLES,
  USER_STATUS,
  ORDER_STATUS,
  DELIVERY_STATUS,
  PRIORITY,
  PAYMENT_METHODS,
  PAYMENT_STATUS,
  SHIPPING_METHODS,
  PRODUCT_STATUS,
  GENDERS,
  FRAGRANCE_FAMILIES,
  MOCK_LIMITS
} = require('../constants');
const { calculateTotals } = require('./pricing.service');
const userRepository = require('../repositories/user.repository');
const productRepository = require('../repositories/product.repository');
const orderRepository = require('../repositories/order.repository');
const deliveryRepository = require('../repositories/delivery.repository');
const logger = require('../logger/logger');

// Catálogo de referencia para perfumes simulados
const MOCK_BRANDS = Object.freeze({
  Lattafa: { category: 'arabes', lines: ['Khamrah', 'Asad', 'Yara', 'Fakhar', 'Badee Al Oud', 'Ana Abiyedh'] },
  Armaf: { category: 'arabes', lines: ['Club de Nuit', 'Odyssey', 'Tag Him', 'Ventana'] },
  Afnan: { category: 'arabes', lines: ['9PM', 'Supremacy', 'Turathi'] },
  'Al Haramain': { category: 'arabes', lines: ['Amber Oud', 'L\'Aventure', 'Detour Noir'] },
  Valentino: { category: 'disenador', lines: ['Born in Roma', 'Uomo', 'Donna'] },
  Armani: { category: 'disenador', lines: ['Stronger With You', 'Acqua di Gio', 'My Way'] }
});
const EDITIONS = ['Intense', 'Elixir', 'Black', 'Gold', 'Night', 'Absolu', 'Classic'];
const NOTES = {
  top: ['Bergamota', 'Canela', 'Cardamomo', 'Pimienta Rosa', 'Mandarina', 'Lavanda', 'Limón'],
  heart: ['Praliné', 'Rosa', 'Jazmín', 'Iris', 'Dátiles', 'Tuberosa', 'Café'],
  base: ['Vainilla', 'Ámbar', 'Oud', 'Pachulí', 'Almizcle', 'Haba Tonka', 'Sándalo']
};
const IMAGE_BY_CATEGORY = { arabes: 'cat-arabes.jpg', disenador: 'cat-disenador.jpg' };
const PROVINCES = ['Buenos Aires', 'CABA', 'Córdoba', 'Santa Fe', 'Mendoza', 'Tucumán'];
const PAYMENT_METHOD_VALUES = [...new Set(Object.values(PAYMENT_METHODS))];
const HOME_SHIPPING = [SHIPPING_METHODS.STANDARD, SHIPPING_METHODS.EXPRESS];
const SHIPPING_METHOD_VALUES = [...new Set(Object.values(SHIPPING_METHODS))];

// Estados de pedido que implican pago confirmado
const PAID_ORDER_STATUSES = [ORDER_STATUS.PAID, ORDER_STATUS.PREPARING, ORDER_STATUS.READY, ORDER_STATUS.SHIPPED, ORDER_STATUS.DELIVERED];

function validateQuantity(qty, max = MOCK_LIMITS.MAX) {
  const raw = typeof qty === 'string' ? qty.trim() : qty;
  const num = Number(raw);
  if (raw === '' || raw === null || raw === undefined || !Number.isInteger(num) || num < MOCK_LIMITS.MIN || num > max) {
    throw new CustomError('INVALID_MOCK_QUANTITY', `La cantidad debe ser un número entero entre ${MOCK_LIMITS.MIN} y ${max}.`);
  }
  return num;
}

function uniqueSuffix() {
  return crypto.randomBytes(3).toString('hex');
}

function slugify(text) {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function mockAddress() {
  return {
    street: `${faker.location.street()} ${faker.number.int({ min: 100, max: 9999 })}`,
    city: faker.location.city(),
    province: faker.helpers.arrayElement(PROVINCES),
    postalCode: String(faker.number.int({ min: 1000, max: 9431 }))
  };
}

function mockPhone() {
  return `+54 11 ${faker.number.int({ min: 2000, max: 6999 })}-${faker.number.int({ min: 1000, max: 9999 })}`;
}

// example.com es un dominio reservado, no son emails reales
function mockPerson(role, index) {
  const name = faker.person.firstName();
  const lastName = faker.person.lastName();
  const prefix = role === ROLES.COURIER ? 'repartidor' : 'cliente';
  return {
    name,
    lastName,
    email: `${prefix}.${slugify(name)}.${slugify(lastName)}.${index}.${uniqueSuffix()}@example.com`,
    phone: mockPhone(),
    role,
    status: USER_STATUS.ACTIVE,
    address: mockAddress()
  };
}

function roundPrice(value) {
  return Math.round(value / 500) * 500;
}

const mockService = {
  validateQuantity,

  generateUsers(qty = 5) {
    const count = validateQuantity(qty);
    return Array.from({ length: count }, (_, i) => mockPerson(ROLES.USER, i + 1));
  },

  generateCouriers(qty = 5) {
    const count = validateQuantity(qty);
    return Array.from({ length: count }, (_, i) => mockPerson(ROLES.COURIER, i + 1));
  },

  // Perfumes compatibles con el schema de Product
  generateProducts(qty = 5) {
    const count = validateQuantity(qty);
    const brands = Object.keys(MOCK_BRANDS);

    return Array.from({ length: count }, () => {
      const brand = faker.helpers.arrayElement(brands);
      const { category, lines } = MOCK_BRANDS[brand];
      const name = `${faker.helpers.arrayElement(lines)} ${faker.helpers.arrayElement(EDITIONS)} ${brand} 100ml`;
      const gender = faker.helpers.arrayElement(Object.values(GENDERS));
      const price = roundPrice(faker.number.int({ min: 35000, max: 240000 }));
      const stock = faker.number.int({ min: 0, max: 30 });
      const code = uniqueSuffix().toUpperCase();

      return {
        name,
        sku: `MOCK-${brand.slice(0, 3).toUpperCase()}-${code}`,
        slug: `${slugify(name)}-${code.toLowerCase()}`,
        brand,
        brandName: brand,
        category: [category, gender],
        gender,
        type: faker.helpers.arrayElement(['Eau de Parfum', 'Eau de Toilette', 'Parfum']),
        price,
        compareAtPrice: faker.datatype.boolean() ? roundPrice(price * 1.15) : null,
        costPrice: roundPrice(price * 0.55),
        stock,
        minStock: 2,
        status: stock > 0 ? PRODUCT_STATUS.AVAILABLE : PRODUCT_STATUS.OUT_OF_STOCK,
        sizes: ['100ml'],
        imageFile: IMAGE_BY_CATEGORY[category],
        shortDescription: `Fragancia ${category === 'arabes' ? 'árabe' : 'de diseñador'} ${gender} de larga duración.`,
        notes: {
          top: faker.helpers.arrayElements(NOTES.top, 2),
          heart: faker.helpers.arrayElements(NOTES.heart, 2),
          base: faker.helpers.arrayElements(NOTES.base, 2)
        },
        fragranceFamily: faker.helpers.arrayElement(FRAGRANCE_FAMILIES),
        longevity: faker.helpers.arrayElement(['Moderada (6-8 hs)', 'Alta (8-10 hs)', 'Muy alta (+10 hs)']),
        sillage: faker.helpers.arrayElement(['Moderada', 'Moderada a pesada', 'Pesada']),
        featured: faker.datatype.boolean({ probability: 0.2 }),
        tags: ['mock']
      };
    });
  },

  buildOrder(products, buyer = null) {
    const chosen = faker.helpers.arrayElements(products, { min: 1, max: Math.min(3, products.length) });
    const items = chosen.map(p => ({
      product: p._id || new mongoose.Types.ObjectId(),
      name: p.name,
      brandName: p.brand,
      sku: p.sku,
      size: (p.sizes && p.sizes[0]) || '100ml',
      price: p.price,
      qty: faker.number.int({ min: 1, max: 2 }),
      imageFile: p.imageFile
    }));

    const paymentMethod = faker.helpers.arrayElement(PAYMENT_METHOD_VALUES);
    const shippingMethod = faker.helpers.arrayElement(SHIPPING_METHOD_VALUES);
    const totals = calculateTotals(items, paymentMethod, shippingMethod);

    const statuses = shippingMethod === SHIPPING_METHODS.PICKUP
      ? Object.values(ORDER_STATUS).filter(s => s !== ORDER_STATUS.SHIPPED)
      : Object.values(ORDER_STATUS);
    const status = faker.helpers.arrayElement(statuses);
    const paymentStatus = PAID_ORDER_STATUSES.includes(status)
      ? PAYMENT_STATUS.PAID
      : status === ORDER_STATUS.CANCELLED ? PAYMENT_STATUS.REFUNDED : PAYMENT_STATUS.PENDING;

    const person = buyer || mockPerson(ROLES.USER, 0);
    const address = person.address && typeof person.address.toObject === 'function'
      ? person.address.toObject()
      : person.address;
    return {
      orderCode: `BK-MOCK-${uniqueSuffix().toUpperCase()}`,
      user: buyer ? buyer._id : null,
      customerSnapshot: {
        name: `${person.name} ${person.lastName}`,
        email: person.email,
        phone: person.phone
      },
      items,
      ...totals,
      paymentMethod,
      paymentStatus,
      shippingMethod,
      status,
      deliveryAddress: HOME_SHIPPING.includes(shippingMethod) ? { name: `${person.name} ${person.lastName}`, ...address } : {},
      notes: 'Pedido generado por el módulo de mocks'
    };
  },

  async generateOrders(qty = 5) {
    const count = validateQuantity(qty);
    let products = await productRepository.findSellable(20);
    if (products.length === 0) {
      products = this.generateProducts(5);
    }
    return Array.from({ length: count }, () => this.buildOrder(products));
  },

  // Entregas con referencia a un pedido y estado coherente con el repartidor
  generateDeliveries(qty = 5) {
    const count = validateQuantity(qty);
    return Array.from({ length: count }, () => {
      const status = faker.helpers.arrayElement(Object.values(DELIVERY_STATUS));
      const hasCourier = status !== DELIVERY_STATUS.PENDING;
      const dispatched = [DELIVERY_STATUS.IN_TRANSIT, DELIVERY_STATUS.DELIVERED, DELIVERY_STATUS.FAILED].includes(status);
      const shippingMethod = faker.helpers.arrayElement(HOME_SHIPPING);
      return {
        order: new mongoose.Types.ObjectId().toString(),
        courier: hasCourier ? new mongoose.Types.ObjectId().toString() : null,
        trackingCode: hasCourier ? `AND-${faker.number.int({ min: 10000000, max: 99999999 })}AR` : null,
        shippingMethod,
        address: mockAddress(),
        status,
        priority: shippingMethod === SHIPPING_METHODS.EXPRESS ? PRIORITY.HIGH : faker.helpers.arrayElement([PRIORITY.LOW, PRIORITY.NORMAL]),
        assignedAt: hasCourier ? faker.date.recent({ days: 5 }) : null,
        dispatchedAt: dispatched ? faker.date.recent({ days: 3 }) : null,
        deliveredAt: status === DELIVERY_STATUS.DELIVERED ? faker.date.recent({ days: 1 }) : null,
        notes: 'Entrega generada por el módulo de mocks'
      };
    });
  },

  // Guarda en la base usuarios, perfumes, pedidos y entregas relacionados
  async seed({ users = 5, couriers = 2, products = 0, orders = 5, deliveries = 3 } = {}) {
    if (config.isProduction) {
      throw new CustomError('MOCKS_DISABLED_IN_PROD');
    }

    const numUsers = validateQuantity(users, MOCK_LIMITS.SEED_MAX);
    const numCouriers = validateQuantity(couriers, MOCK_LIMITS.SEED_MAX);
    const numOrders = validateQuantity(orders, MOCK_LIMITS.SEED_MAX);
    const numDeliveries = validateQuantity(deliveries, MOCK_LIMITS.SEED_MAX);
    const numProducts = Number(products) === 0 ? 0 : validateQuantity(products, MOCK_LIMITS.SEED_MAX);

    if (numDeliveries > numOrders) {
      throw new CustomError('INVALID_MOCK_QUANTITY', 'La cantidad de entregas no puede superar la cantidad de pedidos (una entrega por pedido).');
    }

    const insertedUsers = [];
    for (const u of this.generateUsers(numUsers)) {
      insertedUsers.push(await userRepository.create({ ...u, password: crypto.randomBytes(12).toString('hex') }));
    }
    const insertedCouriers = [];
    for (const c of this.generateCouriers(numCouriers)) {
      insertedCouriers.push(await userRepository.create({ ...c, password: crypto.randomBytes(12).toString('hex') }));
    }

    const insertedProducts = [];
    let sellable = await productRepository.findSellable(20);
    const needed = numProducts || (sellable.length === 0 ? 5 : 0);
    for (const p of needed ? this.generateProducts(needed) : []) {
      insertedProducts.push(await productRepository.create({ ...p, stock: Math.max(p.stock, numOrders * 2 + 5), status: PRODUCT_STATUS.AVAILABLE }));
    }
    if (insertedProducts.length) sellable = await productRepository.findSellable(20);

    // Los pedidos descuentan stock igual que en la tienda
    const insertedOrders = [];
    for (let i = 0; i < numOrders; i++) {
      const buyer = insertedUsers[i % insertedUsers.length];
      const data = this.buildOrder(sellable, buyer);

      // Para poder asignar entregas, los primeros pedidos se envían a domicilio
      if (i < numDeliveries && !HOME_SHIPPING.includes(data.shippingMethod)) {
        data.shippingMethod = SHIPPING_METHODS.STANDARD;
        data.deliveryAddress = { name: `${buyer.name} ${buyer.lastName}`, ...buyer.address.toObject() };
        Object.assign(data, calculateTotals(data.items, data.paymentMethod, data.shippingMethod));
      }
      if (i < numDeliveries && [ORDER_STATUS.CANCELLED, ORDER_STATUS.PENDING].includes(data.status)) {
        data.status = ORDER_STATUS.PAID;
        data.paymentStatus = PAYMENT_STATUS.PAID;
      }

      const reserved = [];
      let ok = true;
      for (const item of data.items) {
        const updated = await productRepository.reserveStock(item.product, item.qty);
        if (!updated) { ok = false; break; }
        reserved.push(item);
      }
      if (!ok) {
        await Promise.all(reserved.map(r => productRepository.releaseStock(r.product, r.qty)));
        continue;
      }
      insertedOrders.push(await orderRepository.create(data));
    }

    const insertedDeliveries = [];
    const shippable = insertedOrders.filter(o => HOME_SHIPPING.includes(o.shippingMethod));
    for (let i = 0; i < Math.min(numDeliveries, shippable.length); i++) {
      const order = shippable[i];
      const courier = insertedCouriers[i % insertedCouriers.length];
      const delivered = order.status === ORDER_STATUS.DELIVERED;
      const inTransit = order.status === ORDER_STATUS.SHIPPED;
      const status = delivered ? DELIVERY_STATUS.DELIVERED : inTransit ? DELIVERY_STATUS.IN_TRANSIT : DELIVERY_STATUS.ASSIGNED;

      insertedDeliveries.push(await deliveryRepository.create({
        order: order._id,
        courier: courier._id,
        shippingMethod: order.shippingMethod,
        address: order.deliveryAddress,
        status,
        priority: order.shippingMethod === SHIPPING_METHODS.EXPRESS ? PRIORITY.HIGH : PRIORITY.NORMAL,
        assignedAt: new Date(),
        dispatchedAt: delivered || inTransit ? new Date() : null,
        deliveredAt: delivered ? new Date() : null,
        notes: 'Entrega generada por el módulo de mocks'
      }));
    }

    const inserted = {
      users: insertedUsers.length,
      couriers: insertedCouriers.length,
      products: insertedProducts.length,
      orders: insertedOrders.length,
      deliveries: insertedDeliveries.length
    };
    logger.info(`Seed de mocks ejecutado: ${JSON.stringify(inserted)}`);

    return { message: 'Datos de prueba insertados exitosamente', inserted };
  }
};

module.exports = mockService;
