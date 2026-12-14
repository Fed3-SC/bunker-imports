'use strict';

const request = require('supertest');
const { expect } = require('chai');
const app = require('../src-backend/app');
const config = require('../src-backend/config/env.config');
const Product = require('../src-backend/models/product.model');
const Order = require('../src-backend/models/order.model');
const Delivery = require('../src-backend/models/delivery.model');
const { createAndAuthUser } = require('./setup');
const { ROLES, ORDER_STATUS, DELIVERY_STATUS, PAYMENT_STATUS } = require('../src-backend/constants');

const auth = (token) => ({ Authorization: `Bearer ${token}` });

describe('Flujo completo de un pedido', () => {
  it('Registro → productos → pedido → consulta → cambios de estado → verificación persistida', async () => {
    // 1. Cliente de prueba registrado por la API pública
    const registration = await request(app)
      .post('/api/users/register')
      .send({
        name: 'Lucía',
        lastName: 'Fernández',
        email: 'lucia.flujo@example.com',
        password: 'Perfume2026!',
        phone: '+54 11 4000-1000',
        address: { street: 'Av. Santa Fe 2100', city: 'CABA', province: 'Buenos Aires', postalCode: '1123' }
      });
    expect(registration.status).to.equal(201);
    const customerToken = registration.body.data.token;
    const customerId = registration.body.data.user._id;

    // 2. El administrador carga dos perfumes válidos al catálogo
    const { token: adminToken } = await createAndAuthUser(ROLES.ADMIN);
    const khamrah = await request(app).post('/api/products').set(auth(adminToken)).send({
      name: 'Khamrah Lattafa Eau de Parfum 100ml', sku: 'FLOW-KHM-100', brand: 'Lattafa',
      price: 85000, costPrice: 45000, stock: 5, category: ['arabes', 'unisex'], gender: 'unisex'
    });
    const asad = await request(app).post('/api/products').set(auth(adminToken)).send({
      name: 'Asad Lattafa Eau de Parfum 100ml', sku: 'FLOW-ASD-100', brand: 'Lattafa',
      price: 60000, costPrice: 32000, stock: 3, category: ['arabes', 'masculino'], gender: 'masculino'
    });
    expect(khamrah.status).to.equal(201);
    expect(asad.status).to.equal(201);
    const khamrahId = khamrah.body.data._id;
    const asadId = asad.body.data._id;

    // 3. El cliente crea el pedido (transferencia + envío Andreani)
    const created = await request(app)
      .post('/api/orders')
      .set(auth(customerToken))
      .send({
        items: [{ productId: khamrahId, qty: 2 }, { productId: asadId, qty: 1 }],
        paymentMethod: 'transfer',
        shippingMethod: 'andreani',
        deliveryAddress: { name: 'Lucía Fernández', street: 'Av. Santa Fe 2100', city: 'CABA', province: 'Buenos Aires', postalCode: '1123' }
      });
    expect(created.status).to.equal(201);
    const order = created.body.data;

    const subtotal = 85000 * 2 + 60000;
    const discount = Math.round(subtotal * (config.transferDiscountPercent / 100));
    const shippingCost = subtotal >= config.freeShippingThreshold ? 0 : 2500;
    expect(order.orderCode).to.match(/^BK-\d{5}$/);
    expect(order.user).to.equal(customerId);
    expect(order.status).to.equal(ORDER_STATUS.PENDING);
    expect(order.items).to.have.lengthOf(2);
    expect(order.subtotal).to.equal(subtotal);
    expect(order.discount).to.equal(discount);
    expect(order.shippingCost).to.equal(shippingCost);
    expect(order.total).to.equal(subtotal - discount + shippingCost);

    // Inventario descontado y entrega generada automáticamente
    expect((await Product.findById(khamrahId)).stock).to.equal(3);
    expect((await Product.findById(asadId)).stock).to.equal(2);
    const delivery = await request(app).get(`/api/deliveries/order/${order._id}`).set(auth(customerToken));
    expect(delivery.status).to.equal(200);
    expect(delivery.body.data.status).to.equal(DELIVERY_STATUS.PENDING);

    // 4. El cliente consulta su pedido y lo ve en "mis pedidos"
    const fetched = await request(app).get(`/api/orders/${order._id}`).set(auth(customerToken));
    expect(fetched.status).to.equal(200);
    expect(fetched.body.data.orderCode).to.equal(order.orderCode);
    expect(fetched.body.data.user._id).to.equal(customerId);

    const mine = await request(app).get('/api/orders/my-orders').set(auth(customerToken));
    expect(mine.status).to.equal(200);
    expect(mine.body.data.map(o => o._id)).to.include(order._id);

    // Otro cliente no puede ver el pedido
    const { token: strangerToken } = await createAndAuthUser(ROLES.USER);
    const forbidden = await request(app).get(`/api/orders/${order._id}`).set(auth(strangerToken));
    expect(forbidden.status).to.equal(403);

    // 5. El administrador avanza el pedido respetando el flujo del negocio
    for (const status of [ORDER_STATUS.PAID, ORDER_STATUS.PREPARING, ORDER_STATUS.READY]) {
      const step = await request(app).patch(`/api/orders/${order._id}/status`).set(auth(adminToken)).send({ status });
      expect(step.status, `transición a ${status}`).to.equal(200);
      expect(step.body.data.status).to.equal(status);
    }

    // Un retroceso no permitido se rechaza
    const invalid = await request(app).patch(`/api/orders/${order._id}/status`).set(auth(adminToken)).send({ status: ORDER_STATUS.PENDING });
    expect(invalid.status).to.equal(409);
    expect(invalid.body.code).to.equal('INVALID_STATUS_TRANSITION');

    // 6. Lo vuelve a consultar
    const again = await request(app).get(`/api/orders/${order._id}`).set(auth(customerToken));
    expect(again.status).to.equal(200);
    expect(again.body.data.status).to.equal(ORDER_STATUS.READY);
    expect(again.body.data.paymentStatus).to.equal(PAYMENT_STATUS.PAID);

    // 7. Los cambios quedaron guardados en MongoDB
    const stored = await Order.findById(order._id).lean();
    expect(stored.status).to.equal(ORDER_STATUS.READY);
    expect(stored.paymentStatus).to.equal(PAYMENT_STATUS.PAID);
    expect(String(stored.user)).to.equal(customerId);

    // Seguimiento público por código: sin datos personales
    const tracking = await request(app).get(`/api/orders/code/${order.orderCode}`);
    expect(tracking.status).to.equal(200);
    expect(tracking.body.data.status).to.equal(ORDER_STATUS.READY);
    expect(tracking.body.data).to.not.have.property('customerSnapshot');
    expect(tracking.body.data).to.not.have.property('deliveryAddress');
    expect(tracking.body.data).to.not.have.property('user');
    expect(tracking.body.data.delivery.status).to.equal(DELIVERY_STATUS.PENDING);
  });

  it('Cancelar un pedido repone el stock y cancela la entrega pendiente', async () => {
    const { token: adminToken } = await createAndAuthUser(ROLES.ADMIN);
    const { token: customerToken } = await createAndAuthUser(ROLES.USER);
    const product = await Product.create({ name: 'Odyssey Mandarin Sky Armaf', sku: 'FLOW-ODY-100', brand: 'Armaf', price: 70000, stock: 4 });

    const created = await request(app).post('/api/orders').set(auth(customerToken)).send({
      items: [{ productId: product._id.toString(), qty: 4 }],
      paymentMethod: 'credit_card',
      shippingMethod: 'express',
      deliveryAddress: { street: 'Callao 500', city: 'CABA', province: 'Buenos Aires' }
    });
    expect(created.status).to.equal(201);

    let stored = await Product.findById(product._id);
    expect(stored.stock).to.equal(0);
    expect(stored.status).to.equal('soldout');

    const cancelled = await request(app)
      .patch(`/api/orders/${created.body.data._id}/status`)
      .set(auth(adminToken))
      .send({ status: ORDER_STATUS.CANCELLED });
    expect(cancelled.status).to.equal(200);

    stored = await Product.findById(product._id);
    expect(stored.stock).to.equal(4);
    expect(stored.status).to.equal('active');

    const delivery = await Delivery.findOne({ order: created.body.data._id });
    expect(delivery.status).to.equal(DELIVERY_STATUS.CANCELLED);

    // Un pedido cancelado ya no cambia de estado
    const reopen = await request(app)
      .patch(`/api/orders/${created.body.data._id}/status`)
      .set(auth(adminToken))
      .send({ status: ORDER_STATUS.PAID });
    expect(reopen.status).to.equal(409);
  });
});
