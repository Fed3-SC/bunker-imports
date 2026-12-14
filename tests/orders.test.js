'use strict';

const request = require('supertest');
const { expect } = require('chai');
const app = require('../src-backend/app');
const Product = require('../src-backend/models/product.model');
const config = require('../src-backend/config/env.config');
const { createAndAuthUser } = require('./setup');
const { ROLES, PAYMENT_METHODS, SHIPPING_METHODS, ORDER_STATUS } = require('../src-backend/constants');

describe('Pedidos', () => {
  let sampleProduct;
  let adminToken;

  beforeEach(async () => {
    const admin = await createAndAuthUser(ROLES.ADMIN);
    adminToken = admin.token;

    sampleProduct = await Product.create({
      name: 'Yara Lattafa Eau de Parfum',
      sku: 'LAT-YAR-100',
      slug: 'yara-lattafa',
      brand: 'Lattafa',
      price: 78000,
      costPrice: 42000,
      stock: 10,
      category: ['arabes', 'femenino']
    });
  });

  it('Debe crear un pedido con cálculo de totales en servidor (POST /api/orders)', async () => {
    const res = await request(app)
      .post('/api/orders')
      .send({
        items: [
          { productId: sampleProduct._id.toString(), qty: 2 }
        ],
        paymentMethod: PAYMENT_METHODS.TRANSFER, // Debe aplicar 10% de descuento
        shippingMethod: SHIPPING_METHODS.EXPRESS, // Costo $4500
        deliveryAddress: {
          name: 'Comprador Demo',
          street: 'Av. Santa Fe 1234',
          city: 'CABA',
          province: 'Buenos Aires'
        }
      });

    expect(res.status).to.equal(201);
    expect(res.body.status).to.equal('success');
    expect(res.body.data).to.have.property('orderCode');

    const order = res.body.data;
    const expectedDiscount = Math.round(156000 * (config.transferDiscountPercent / 100));
    expect(order.subtotal).to.equal(78000 * 2); // 156000
    expect(order.discount).to.equal(expectedDiscount); // 10% por defecto = 15600
    expect(order.shippingCost).to.equal(4500);
    expect(order.total).to.equal(156000 - expectedDiscount + 4500);

    const updatedProd = await Product.findById(sampleProduct._id);
    expect(updatedProd.stock).to.equal(8);
  });

  it('Debe rechazar compra si el stock es insuficiente (409 INSUFFICIENT_STOCK)', async () => {
    const res = await request(app)
      .post('/api/orders')
      .send({
        items: [
          { productId: sampleProduct._id.toString(), qty: 15 } // Stock actual es 10
        ],
        paymentMethod: PAYMENT_METHODS.CARD,
        shippingMethod: SHIPPING_METHODS.STANDARD
      });

    expect(res.status).to.equal(409);
    expect(res.body.code).to.equal('INSUFFICIENT_STOCK');
  });

  it('Debe rechazar pedidos con array de ítems vacío (400 EMPTY_ORDER)', async () => {
    const res = await request(app)
      .post('/api/orders')
      .send({
        items: [],
        paymentMethod: PAYMENT_METHODS.CARD,
        shippingMethod: SHIPPING_METHODS.STANDARD
      });

    expect(res.status).to.equal(400);
    expect(res.body.code).to.equal('EMPTY_ORDER');
  });

  it('Debe rechazar cantidades menores o iguales a cero (400 INVALID_QUANTITY)', async () => {
    const res = await request(app)
      .post('/api/orders')
      .send({
        items: [{ productId: sampleProduct._id.toString(), qty: 0 }],
        paymentMethod: PAYMENT_METHODS.CARD,
        shippingMethod: SHIPPING_METHODS.STANDARD
      });

    expect(res.status).to.equal(400);
    expect(res.body.code).to.equal('INVALID_QUANTITY');
  });

  it('Debe consultar pedido por código único (GET /api/orders/code/:code)', async () => {
    const created = await request(app)
      .post('/api/orders')
      .send({
        items: [{ productId: sampleProduct._id.toString(), qty: 1 }],
        paymentMethod: PAYMENT_METHODS.CASH,
        shippingMethod: SHIPPING_METHODS.PICKUP
      });

    const code = created.body.data.orderCode;
    const res = await request(app).get(`/api/orders/code/${code}`);

    expect(res.status).to.equal(200);
    expect(res.body.data.orderCode).to.equal(code);
  });

  it('Debe reponer stock automáticamente si se cancela un pedido (PATCH /api/orders/:id/status)', async () => {
    const created = await request(app)
      .post('/api/orders')
      .send({
        items: [{ productId: sampleProduct._id.toString(), qty: 4 }],
        paymentMethod: PAYMENT_METHODS.CARD,
        shippingMethod: SHIPPING_METHODS.STANDARD
      });

    const orderId = created.body.data._id;

    // Stock pasó de 10 a 6
    let prod = await Product.findById(sampleProduct._id);
    expect(prod.stock).to.equal(6);

    const res = await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: ORDER_STATUS.CANCELLED });

    expect(res.status).to.equal(200);
    expect(res.body.data.status).to.equal(ORDER_STATUS.CANCELLED);

    // El stock debe haber vuelto a 10
    prod = await Product.findById(sampleProduct._id);
    expect(prod.stock).to.equal(10);
  });
});

describe('Pedidos: validaciones, estados, permisos e inventario', () => {
  const Order = require('../src-backend/models/order.model');
  const auth = (t) => ({ Authorization: `Bearer ${t}` });
  let product;
  let adminToken;

  beforeEach(async () => {
    ({ token: adminToken } = await createAndAuthUser(ROLES.ADMIN));
    product = await Product.create({ name: '9PM Afnan EDP', sku: 'AFN-9PM-100', brand: 'Afnan', price: 65000, stock: 10 });
  });

  const newOrder = (overrides = {}) => ({
    items: [{ productId: product._id.toString(), qty: 1 }],
    paymentMethod: PAYMENT_METHODS.CARD,
    shippingMethod: SHIPPING_METHODS.PICKUP,
    ...overrides
  });

  it('Rechaza producto inexistente (404) y método de pago inválido (400)', async () => {
    const missing = await request(app).post('/api/orders').send(newOrder({ items: [{ productId: '507f1f77bcf86cd799439011', qty: 1 }] }));
    expect(missing.status).to.equal(404);
    expect(missing.body.code).to.equal('PRODUCT_NOT_FOUND');

    const payment = await request(app).post('/api/orders').send(newOrder({ paymentMethod: 'bitcoin' }));
    expect(payment.status).to.equal(400);
    expect(payment.body.code).to.equal('VALIDATION_ERROR');
  });

  it('Rechaza productos inactivos (409 PRODUCT_NOT_AVAILABLE) sin tocar el stock', async () => {
    await Product.updateOne({ _id: product._id }, { status: 'inactive' });
    const res = await request(app).post('/api/orders').send(newOrder());
    expect(res.status).to.equal(409);
    expect(res.body.code).to.equal('PRODUCT_NOT_AVAILABLE');
    expect((await Product.findById(product._id)).stock).to.equal(10);
  });

  it('Rechaza cantidades decimales o mayores al máximo por ítem', async () => {
    const decimal = await request(app).post('/api/orders').send(newOrder({ items: [{ productId: product._id.toString(), qty: 1.5 }] }));
    expect(decimal.status).to.equal(400);
    const tooMany = await request(app).post('/api/orders').send(newOrder({ items: [{ productId: product._id.toString(), qty: 21 }] }));
    expect(tooMany.status).to.equal(400);
    expect(tooMany.body.code).to.equal('INVALID_QUANTITY');
  });

  it('No permite asignar el pedido a otro usuario desde el body', async () => {
    const { user: victim } = await createAndAuthUser(ROLES.USER);
    const res = await request(app).post('/api/orders').send(newOrder({ user: victim._id.toString() }));
    expect(res.status).to.equal(201);
    expect(res.body.data.user).to.equal(null);
  });

  it('Control de inventario concurrente: dos compras simultáneas por el último stock', async () => {
    const order = () => request(app).post('/api/orders').send(newOrder({ items: [{ productId: product._id.toString(), qty: 6 }] }));
    const [a, b] = await Promise.all([order(), order()]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).to.deep.equal([201, 409]);
    expect((await Product.findById(product._id)).stock).to.equal(4);
    expect(await Order.countDocuments()).to.equal(1);
  });

  it('Valida el estado: inexistente (400) y transición no permitida (409)', async () => {
    const created = await request(app).post('/api/orders').send(newOrder());
    const id = created.body.data._id;

    const invalid = await request(app).patch(`/api/orders/${id}/status`).set(auth(adminToken)).send({ status: 'perdido' });
    expect(invalid.status).to.equal(400);
    expect(invalid.body.code).to.equal('INVALID_ORDER_STATUS');

    const jump = await request(app).patch(`/api/orders/${id}/status`).set(auth(adminToken)).send({ status: ORDER_STATUS.SHIPPED });
    expect(jump.status).to.equal(409);
    expect(jump.body.code).to.equal('INVALID_STATUS_TRANSITION');
    expect((await Order.findById(id)).status).to.equal(ORDER_STATUS.PENDING);
  });

  it('Un pedido de retiro en showroom puede entregarse cuando está listo', async () => {
    const created = await request(app).post('/api/orders').send(newOrder({ paymentMethod: PAYMENT_METHODS.CASH }));
    const id = created.body.data._id;
    for (const status of ['paid', 'preparing', 'ready', 'delivered']) {
      const res = await request(app).patch(`/api/orders/${id}/status`).set(auth(adminToken)).send({ status });
      expect(res.status, status).to.equal(200);
    }
  });

  it('Mis pedidos devuelve solo los del usuario autenticado, paginados', async () => {
    const { token: tokenA } = await createAndAuthUser(ROLES.USER);
    const { token: tokenB } = await createAndAuthUser(ROLES.USER);
    await request(app).post('/api/orders').set(auth(tokenA)).send(newOrder());
    await request(app).post('/api/orders').set(auth(tokenA)).send(newOrder());
    await request(app).post('/api/orders').set(auth(tokenB)).send(newOrder());

    const res = await request(app).get('/api/orders/my-orders?limit=1').set(auth(tokenA));
    expect(res.status).to.equal(200);
    expect(res.body.pagination.total).to.equal(2);
    expect(res.body.data).to.have.lengthOf(1);
  });

  it('El seguimiento público por código no expone datos del cliente', async () => {
    const created = await request(app).post('/api/orders').send(newOrder({
      customerSnapshot: { name: 'Cliente Privado', email: 'privado@example.com', dni: '30111222' }
    }));
    const res = await request(app).get(`/api/orders/code/${created.body.data.orderCode}`);
    expect(res.status).to.equal(200);
    expect(JSON.stringify(res.body)).to.not.include('privado@example.com');
    expect(JSON.stringify(res.body)).to.not.include('30111222');
    expect(res.body.data.statusLabel).to.equal('Pendiente de pago');
  });

  it('El administrador lista pedidos y un cliente no (403)', async () => {
    const { token } = await createAndAuthUser(ROLES.USER);
    expect((await request(app).get('/api/orders').set(auth(token))).status).to.equal(403);
    expect((await request(app).get('/api/orders').set(auth(adminToken))).status).to.equal(200);
  });
});
