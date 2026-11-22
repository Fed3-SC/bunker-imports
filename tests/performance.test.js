'use strict';

const request = require('supertest');
const { expect } = require('chai');
const app = require('../src-backend/app');
const { createAndAuthUser } = require('./setup');
const { ROLES } = require('../src-backend/constants');
const Product = require('../src-backend/models/product.model');
const Order = require('../src-backend/models/order.model');
const Delivery = require('../src-backend/models/delivery.model');

describe('Módulo de Performance, Paginación y Health Check — Tests Funcionales (Módulo 8)', () => {
  let adminToken;

  beforeEach(async () => {
    const admin = await createAndAuthUser(ROLES.ADMIN, { email: `admin.perf.${Date.now()}@bunkerimports.com` });
    adminToken = admin.token;

    // Crear varios usuarios adicionales para probar paginación
    for (let i = 1; i <= 5; i++) {
      await createAndAuthUser(ROLES.USER, { email: `user.pag.${i}.${Date.now()}@bunkerimports.com`, name: `UserPag${i}` });
    }

    // Crear varios productos
    for (let i = 1; i <= 6; i++) {
      await Product.create({
        name: `Perfume Pag ${i}`,
        brand: 'Lattafa',
        sku: `PAG-${i}-100`,
        slug: `perfume-pag-${i}`,
        price: 30000 + (i * 1000),
        costPrice: 15000,
        stock: 10,
        gender: 'unisex',
        status: 'active'
      });
    }

    // Crear varios pedidos
    for (let i = 1; i <= 4; i++) {
      const order = await Order.create({
        orderCode: `BK-PAG-${i}`,
        items: [{
          product: '661fa89b123456789abcdef1',
          name: 'Item Pag',
          price: 30000,
          qty: 1
        }],
        subtotal: 30000,
        total: 30000,
        paymentMethod: 'cash',
        shippingMethod: 'showroom',
        status: i % 2 === 0 ? 'paid' : 'pending'
      });

      await Delivery.create({
        order: order._id,
        shippingMethod: 'showroom',
        status: 'pending'
      });
    }
  });

  describe('Paginación en Usuarios (GET /api/users)', () => {
    it('Debe devolver la primera página con metadatos de paginación', async () => {
      const res = await request(app)
        .get('/api/users?page=1&limit=2')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).to.equal(200);
      expect(res.body.status).to.equal('success');
      expect(res.body.data).to.be.an('array').with.lengthOf(2);
      expect(res.body.pagination).to.exist;
      expect(res.body.pagination.page).to.equal(1);
      expect(res.body.pagination.limit).to.equal(2);
      expect(res.body.pagination.total).to.be.greaterThan(4);
      expect(res.body.pagination.totalPages).to.be.greaterThan(2);
      expect(res.body.pagination.hasNextPage).to.be.true;
      expect(res.body.pagination.hasPrevPage).to.be.false;
    });

    it('Debe devolver la segunda página con hasPrevPage en true', async () => {
      const res = await request(app)
        .get('/api/users?page=2&limit=2')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).to.equal(200);
      expect(res.body.pagination.page).to.equal(2);
      expect(res.body.pagination.hasPrevPage).to.be.true;
    });
  });

  describe('Paginación en Pedidos (GET /api/orders)', () => {
    it('Debe paginar pedidos y respetar filtros de estado', async () => {
      const res = await request(app)
        .get('/api/orders?page=1&limit=2&status=pending')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).to.equal(200);
      expect(res.body.data).to.be.an('array');
      expect(res.body.pagination).to.exist;
      expect(res.body.pagination.page).to.equal(1);
      expect(res.body.pagination.limit).to.equal(2);
      res.body.data.forEach(order => {
        expect(order.status).to.equal('pending');
      });
    });
  });

  describe('Paginación en Entregas (GET /api/deliveries)', () => {
    it('Debe paginar entregas correctamente', async () => {
      const res = await request(app)
        .get('/api/deliveries?page=1&limit=2')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).to.equal(200);
      expect(res.body.data).to.be.an('array').with.lengthOf(2);
      expect(res.body.pagination).to.exist;
      expect(res.body.pagination.page).to.equal(1);
      expect(res.body.pagination.limit).to.equal(2);
    });
  });

  describe('Paginación en Productos (GET /api/products)', () => {
    it('Debe paginar el catálogo de productos públicos', async () => {
      const res = await request(app)
        .get('/api/products?page=1&limit=3');

      expect(res.status).to.equal(200);
      expect(res.body.data).to.be.an('array').with.lengthOf(3);
      expect(res.body.pagination).to.exist;
      expect(res.body.pagination.page).to.equal(1);
      expect(res.body.pagination.limit).to.equal(3);
      expect(res.body.pagination.total).to.be.at.least(6);
    });
  });

  describe('Endpoint de Health Check (GET /api/health)', () => {
    it('Debe responder con status, environment, uptime y timestamp sin exponer secretos', async () => {
      const res = await request(app)
        .get('/api/health');

      expect(res.status).to.equal(200);
      expect(res.body).to.have.property('status', 'success');
      expect(res.body).to.have.property('message');
      expect(res.body).to.have.property('environment');
      expect(res.body).to.have.property('uptime');
      expect(res.body).to.have.property('timestamp');

      // Seguridad: no exponer MongoDB URI, JWT ni contraseñas
      expect(res.body).to.not.have.property('mongoUri');
      expect(res.body).to.not.have.property('MONGODB_URI');
      expect(res.body).to.not.have.property('jwtSecret');
      expect(res.body).to.not.have.property('password');
    });
  });
});
