'use strict';

const request = require('supertest');
const { expect } = require('chai');
const app = require('../src-backend/app');
const User = require('../src-backend/models/user.model');
const Order = require('../src-backend/models/order.model');
const { ROLES } = require('../src-backend/constants');

describe('Mocks', () => {
  it('Debe generar usuarios ficticios en memoria sin guardarlos en BD (GET /api/mocks/users)', async () => {
    const res = await request(app).get('/api/mocks/users?qty=3');

    expect(res.status).to.equal(200);
    expect(res.body.status).to.equal('success');
    expect(res.body.count).to.equal(3);
    expect(res.body.data).to.be.an('array').with.lengthOf(3);
    expect(res.body.data[0]).to.have.property('email');
    expect(res.body.data[0].role).to.equal(ROLES.USER);

    // Verificar que no se guardaron en la base de datos
    const dbUsers = await User.countDocuments();
    expect(dbUsers).to.equal(0);
  });

  it('Debe generar repartidores con rol COURIER (GET /api/mocks/couriers)', async () => {
    const res = await request(app).get('/api/mocks/couriers?qty=2');

    expect(res.status).to.equal(200);
    expect(res.body.count).to.equal(2);
    expect(res.body.data[0].role).to.equal(ROLES.COURIER);
  });

  it('Debe generar pedidos simulados (GET /api/mocks/orders)', async () => {
    const res = await request(app).get('/api/mocks/orders?qty=2');

    expect(res.status).to.equal(200);
    expect(res.body.count).to.equal(2);
    expect(res.body.data[0]).to.have.property('orderCode');
  });

  it('Debe generar entregas simuladas (GET /api/mocks/deliveries)', async () => {
    const res = await request(app).get('/api/mocks/deliveries?qty=2');

    expect(res.status).to.equal(200);
    expect(res.body.count).to.equal(2);
    expect(res.body.data[0]).to.have.property('trackingCode');
  });

  it('Debe rechazar cantidad negativa (400 INVALID_MOCK_QUANTITY)', async () => {
    const res = await request(app).get('/api/mocks/users?qty=-5');

    expect(res.status).to.equal(400);
    expect(res.body.code).to.equal('INVALID_MOCK_QUANTITY');
  });

  it('Debe rechazar cantidad igual a cero (400 INVALID_MOCK_QUANTITY)', async () => {
    const res = await request(app).get('/api/mocks/users?qty=0');

    expect(res.status).to.equal(400);
    expect(res.body.code).to.equal('INVALID_MOCK_QUANTITY');
  });

  it('Debe rechazar cantidad excesiva mayor a 100 (400 INVALID_MOCK_QUANTITY)', async () => {
    const res = await request(app).get('/api/mocks/users?qty=150');

    expect(res.status).to.equal(400);
    expect(res.body.code).to.equal('INVALID_MOCK_QUANTITY');
  });

  it('Debe rechazar valor no numérico en cantidad (400 INVALID_MOCK_QUANTITY)', async () => {
    const res = await request(app).get('/api/mocks/users?qty=muchos');

    expect(res.status).to.equal(400);
    expect(res.body.code).to.equal('INVALID_MOCK_QUANTITY');
  });

  it('Debe insertar datos de prueba en la base de datos (POST /api/mocks/seed)', async () => {
    const res = await request(app)
      .post('/api/mocks/seed')
      .send({
        users: 3,
        couriers: 1,
        orders: 2,
        deliveries: 2
      });

    expect(res.status).to.equal(201);
    expect(res.body.status).to.equal('success');
    expect(res.body.inserted.users).to.equal(3);
    expect(res.body.inserted.couriers).to.equal(1);
    expect(res.body.inserted.orders).to.equal(2);
    expect(res.body.inserted.deliveries).to.equal(2);

    // Verificar persistencia real en MongoDB
    const usersInDb = await User.countDocuments({ role: ROLES.USER });
    expect(usersInDb).to.equal(3);

    const couriersInDb = await User.countDocuments({ role: ROLES.COURIER });
    expect(couriersInDb).to.equal(1);

    const ordersInDb = await Order.countDocuments();
    expect(ordersInDb).to.equal(2);
  });
});

describe('Mocks: compatibilidad con los modelos y coherencia de datos', () => {
  const Product = require('../src-backend/models/product.model');
  const Delivery = require('../src-backend/models/delivery.model');
  const config = require('../src-backend/config/env.config');

  it('Los usuarios simulados pasan las validaciones del schema User y tienen emails únicos', async () => {
    const res = await request(app).get('/api/mocks/users?qty=20');
    const emails = res.body.data.map(u => u.email);
    expect(new Set(emails).size).to.equal(20);
    for (const u of res.body.data) {
      await new User({ ...u, password: 'Password123!' }).validate();
      expect(u.email).to.match(/@example\.com$/);
    }
  });

  it('Genera perfumes compatibles con el schema Product (GET /api/mocks/products)', async () => {
    const res = await request(app).get('/api/mocks/products?qty=10');
    expect(res.status).to.equal(200);
    expect(res.body.count).to.equal(10);
    for (const p of res.body.data) {
      await new Product(p).validate();
      expect(p.price).to.be.greaterThan(0);
      expect(p.costPrice).to.be.lessThan(p.price);
      expect(p.status).to.equal(p.stock > 0 ? 'active' : 'soldout');
    }
  });

  it('Los pedidos simulados respetan las reglas de precios y el schema Order', async () => {
    const res = await request(app).get('/api/mocks/orders?qty=10');
    for (const o of res.body.data) {
      await new Order(o).validate();
      const subtotal = o.items.reduce((acc, i) => acc + i.price * i.qty, 0);
      expect(o.subtotal).to.equal(subtotal);
      expect(o.total).to.equal(o.subtotal - o.discount + o.shippingCost);
      if (o.paymentMethod === 'transfer') {
        expect(o.discount).to.equal(Math.round(subtotal * config.transferDiscountPercent / 100));
      } else {
        expect(o.discount).to.equal(0);
      }
    }
  });

  it('Las entregas simuladas son coherentes (sin repartidor solo si están pendientes)', async () => {
    const res = await request(app).get('/api/mocks/deliveries?qty=20');
    for (const d of res.body.data) {
      await new Delivery(d).validate();
      if (d.status === 'pending') {
        expect(d.courier).to.equal(null);
      } else {
        expect(d.courier).to.be.a('string');
      }
      if (d.status === 'delivered') expect(d.deliveredAt).to.exist;
    }
  });

  it('Rechaza cantidades decimales', async () => {
    const res = await request(app).get('/api/mocks/products?qty=2.5');
    expect(res.status).to.equal(400);
    expect(res.body.code).to.equal('INVALID_MOCK_QUANTITY');
  });

  it('El seed rechaza más entregas que pedidos y cantidades por encima del máximo', async () => {
    const tooMany = await request(app).post('/api/mocks/seed').send({ users: 1, couriers: 1, orders: 1, deliveries: 3 });
    expect(tooMany.status).to.equal(400);
    expect(tooMany.body.code).to.equal('INVALID_MOCK_QUANTITY');

    const excessive = await request(app).post('/api/mocks/seed').send({ users: 500 });
    expect(excessive.status).to.equal(400);
    expect(await User.countDocuments()).to.equal(0);
  });

  it('El seed mantiene las relaciones entre usuarios, perfumes, pedidos y entregas', async () => {
    const res = await request(app).post('/api/mocks/seed').send({ users: 2, couriers: 1, products: 3, orders: 3, deliveries: 2 });
    expect(res.status).to.equal(201);
    expect(res.body.inserted.products).to.equal(3);

    const orders = await Order.find();
    expect(orders).to.have.lengthOf(3);
    for (const order of orders) {
      expect(await User.exists({ _id: order.user, role: ROLES.USER })).to.not.equal(null);
      for (const item of order.items) {
        expect(await Product.exists({ _id: item.product })).to.not.equal(null);
      }
    }

    const deliveries = await Delivery.find();
    expect(deliveries).to.have.lengthOf(2);
    for (const d of deliveries) {
      expect(await Order.exists({ _id: d.order })).to.not.equal(null);
      expect(await User.exists({ _id: d.courier, role: ROLES.COURIER })).to.not.equal(null);
      expect(d.trackingCode).to.match(/^AND-\d{8}AR$/);
    }

    // Los pedidos descontaron stock real sin dejar inventario negativo ni estados incoherentes
    const products = await Product.find();
    const sold = orders.reduce((acc, o) => acc + o.items.reduce((a, i) => a + i.qty, 0), 0);
    expect(sold).to.be.greaterThan(0);
    for (const p of products) {
      expect(p.stock).to.be.at.least(0);
      if (p.stock === 0) expect(p.status).to.equal('soldout');
    }
  });
});
