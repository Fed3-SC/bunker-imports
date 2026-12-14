'use strict';

const request = require('supertest');
const { expect } = require('chai');
const app = require('../src-backend/app');
const Product = require('../src-backend/models/product.model');
const Order = require('../src-backend/models/order.model');
const { createAndAuthUser } = require('./setup');
const { ROLES, SHIPPING_METHODS, DELIVERY_STATUS, PAYMENT_METHODS } = require('../src-backend/constants');

describe('Entregas', () => {
  let adminToken;
  let courierUser;
  let standardUser;
  let testOrder;

  beforeEach(async () => {
    const admin = await createAndAuthUser(ROLES.ADMIN);
    adminToken = admin.token;

    const courier = await createAndAuthUser(ROLES.COURIER);
    courierUser = courier.user;

    const normal = await createAndAuthUser(ROLES.USER);
    standardUser = normal.user;

    const prod = await Product.create({
      name: 'Perfume Test Entrega',
      sku: 'DEL-PRF-001',
      brand: 'Lattafa',
      price: 50000,
      stock: 10
    });

    testOrder = await Order.create({
      orderCode: 'BK-DEL-12345',
      items: [{ product: prod._id, name: prod.name, price: 50000, qty: 1 }],
      subtotal: 50000,
      total: 50000,
      paymentMethod: PAYMENT_METHODS.CARD,
      shippingMethod: SHIPPING_METHODS.STANDARD,
      deliveryAddress: { street: 'Callao 500', city: 'CABA', province: 'Buenos Aires' }
    });
  });

  it('Debe crear una entrega vinculada a un pedido (POST /api/deliveries)', async () => {
    const res = await request(app)
      .post('/api/deliveries')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        order: testOrder._id.toString(),
        shippingMethod: SHIPPING_METHODS.STANDARD,
        address: testOrder.deliveryAddress
      });

    expect(res.status).to.equal(201);
    expect(res.body.status).to.equal('success');
    expect(res.body.data.order).to.equal(testOrder._id.toString());
  });

  it('Debe asignar un repartidor con rol COURIER (PATCH /api/deliveries/:id/courier)', async () => {
    const created = await request(app)
      .post('/api/deliveries')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        order: testOrder._id.toString(),
        shippingMethod: SHIPPING_METHODS.STANDARD
      });

    const deliveryId = created.body.data._id;

    const res = await request(app)
      .patch(`/api/deliveries/${deliveryId}/courier`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ courierId: courierUser._id.toString() });

    expect(res.status).to.equal(200);
    expect(res.body.data.courier).to.equal(courierUser._id.toString());
    expect(res.body.data.status).to.equal(DELIVERY_STATUS.ASSIGNED);
  });

  it('Debe rechazar la asignación si el usuario no tiene rol COURIER (400 INVALID_COURIER)', async () => {
    const created = await request(app)
      .post('/api/deliveries')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        order: testOrder._id.toString(),
        shippingMethod: SHIPPING_METHODS.STANDARD
      });

    const deliveryId = created.body.data._id;

    const res = await request(app)
      .patch(`/api/deliveries/${deliveryId}/courier`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ courierId: standardUser._id.toString() });

    expect(res.status).to.equal(400);
    expect(res.body.code).to.equal('INVALID_COURIER');
  });

  it('Debe rechazar creación de entrega si el pedido no existe (404 ORDER_NOT_FOUND)', async () => {
    const fakeId = '507f1f77bcf86cd799439011';
    const res = await request(app)
      .post('/api/deliveries')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        order: fakeId,
        shippingMethod: SHIPPING_METHODS.STANDARD
      });

    expect(res.status).to.equal(404);
    expect(res.body.code).to.equal('ORDER_NOT_FOUND');
  });

  it('Debe actualizar el estado de la entrega a IN_TRANSIT (PATCH /api/deliveries/:id/status)', async () => {
    const created = await request(app)
      .post('/api/deliveries')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        order: testOrder._id.toString(),
        shippingMethod: SHIPPING_METHODS.STANDARD,
        courier: courierUser._id.toString()
      });

    const deliveryId = created.body.data._id;
    expect(created.body.data.status).to.equal(DELIVERY_STATUS.ASSIGNED);
    expect(created.body.data.trackingCode).to.match(/^AND-\d{8}AR$/);

    const res = await request(app)
      .patch(`/api/deliveries/${deliveryId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: DELIVERY_STATUS.IN_TRANSIT });

    expect(res.status).to.equal(200);
    expect(res.body.data.status).to.equal(DELIVERY_STATUS.IN_TRANSIT);
    expect(res.body.data.dispatchedAt).to.exist;
  });
});

describe('Entregas: permisos, tracking y sincronización con el pedido', () => {
  const Delivery = require('../src-backend/models/delivery.model');
  const auth = (t) => ({ Authorization: `Bearer ${t}` });
  let adminToken;
  let courierA;
  let courierB;
  let customer;
  let order;
  let delivery;

  beforeEach(async () => {
    ({ token: adminToken } = await createAndAuthUser(ROLES.ADMIN));
    courierA = await createAndAuthUser(ROLES.COURIER);
    courierB = await createAndAuthUser(ROLES.COURIER);
    customer = await createAndAuthUser(ROLES.USER);

    const prod = await Product.create({ name: 'Club de Nuit Intense', sku: 'SYNC-CDN', brand: 'Armaf', price: 90000, stock: 5 });
    order = await Order.create({
      user: customer.user._id,
      items: [{ product: prod._id, name: prod.name, price: 90000, qty: 1 }],
      subtotal: 90000,
      total: 90000,
      paymentMethod: PAYMENT_METHODS.CARD,
      shippingMethod: SHIPPING_METHODS.STANDARD,
      status: 'ready'
    });
    delivery = await Delivery.create({ order: order._id, shippingMethod: SHIPPING_METHODS.STANDARD, courier: courierA.user._id, status: 'assigned' });
  });

  it('Un repartidor solo lista sus entregas', async () => {
    await Delivery.create({ order: order._id, shippingMethod: SHIPPING_METHODS.STANDARD, courier: courierB.user._id, status: 'assigned' });
    const res = await request(app).get('/api/deliveries').set(auth(courierA.token));
    expect(res.status).to.equal(200);
    expect(res.body.data).to.have.lengthOf(1);
    expect(res.body.data[0].courier._id).to.equal(courierA.user._id.toString());
  });

  it('Un repartidor no puede operar una entrega ajena (403)', async () => {
    const res = await request(app).patch(`/api/deliveries/${delivery._id}/status`).set(auth(courierB.token)).send({ status: 'in_transit' });
    expect(res.status).to.equal(403);
  });

  it('Despachar y entregar actualiza también el pedido (ready → shipped → delivered)', async () => {
    const transit = await request(app).patch(`/api/deliveries/${delivery._id}/status`).set(auth(courierA.token)).send({ status: 'in_transit' });
    expect(transit.status).to.equal(200);
    expect((await Order.findById(order._id)).status).to.equal('shipped');

    const done = await request(app).patch(`/api/deliveries/${delivery._id}/status`).set(auth(courierA.token)).send({ status: 'delivered' });
    expect(done.status).to.equal(200);
    expect(done.body.data.deliveredAt).to.exist;
    expect((await Order.findById(order._id)).status).to.equal('delivered');

    const back = await request(app).patch(`/api/deliveries/${delivery._id}/status`).set(auth(adminToken)).send({ status: 'pending' });
    expect(back.status).to.equal(409);
    expect(back.body.code).to.equal('INVALID_STATUS_TRANSITION');
  });

  it('Rechaza un estado inexistente (400 INVALID_DELIVERY_STATUS)', async () => {
    const res = await request(app).patch(`/api/deliveries/${delivery._id}/status`).set(auth(adminToken)).send({ status: 'volando' });
    expect(res.status).to.equal(400);
    expect(res.body.code).to.equal('INVALID_DELIVERY_STATUS');
  });

  it('El cliente consulta el tracking de su pedido, pero no el de otros', async () => {
    const own = await request(app).get(`/api/deliveries/order/${order._id}`).set(auth(customer.token));
    expect(own.status).to.equal(200);
    expect(own.body.data.status).to.equal('assigned');

    const stranger = await createAndAuthUser(ROLES.USER);
    const other = await request(app).get(`/api/deliveries/order/${order._id}`).set(auth(stranger.token));
    expect(other.status).to.equal(403);
  });

  it('No permite crear una segunda entrega activa para el mismo pedido (409)', async () => {
    const res = await request(app).post('/api/deliveries').set(auth(adminToken)).send({ order: order._id.toString() });
    expect(res.status).to.equal(409);
  });
});
