'use strict';

const fs = require('fs');
const path = require('path');
const request = require('supertest');
const { expect } = require('chai');
const app = require('../src-backend/app');
const { createAndAuthUser } = require('./setup');
const { ROLES } = require('../src-backend/constants');
const Product = require('../src-backend/models/product.model');
const Order = require('../src-backend/models/order.model');
const Delivery = require('../src-backend/models/delivery.model');

describe('Módulo de Carga de Archivos con Multer — Tests Funcionales (Módulo 7)', () => {
  let adminToken;
  let testUser;
  let userToken;
  let dummyImagePath;
  let dummyPdfPath;
  let invalidFilePath;

  before(() => {
    // Crear archivos de prueba temporales
    const tmpDir = path.join(__dirname, 'fixtures');
    if (!fs.existsSync(tmpDir)) {
      fs.mkdirSync(tmpDir, { recursive: true });
    }

    dummyImagePath = path.join(tmpDir, 'test-doc.jpg');
    dummyPdfPath = path.join(tmpDir, 'test-receipt.pdf');
    invalidFilePath = path.join(tmpDir, 'test-script.exe');

    // Buffer simulado JPEG válido (mínimo)
    fs.writeFileSync(dummyImagePath, Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46]));
    // Buffer simulado PDF válido
    fs.writeFileSync(dummyPdfPath, Buffer.from('%PDF-1.4\n%test pdf\n%%EOF'));
    // Archivo no permitido
    fs.writeFileSync(invalidFilePath, 'Contenido ejecutable no permitido');
  });

  beforeEach(async () => {
    // Recrear usuario admin y usuario estándar antes de cada prueba (debido al afterEach global que limpia la BD)
    const admin = await createAndAuthUser(ROLES.ADMIN, { email: `admin.multer.${Date.now()}@bunkerimports.com` });
    adminToken = admin.token;

    const user = await createAndAuthUser(ROLES.USER, { email: `cliente.multer.${Date.now()}@bunkerimports.com` });
    testUser = user.user;
    userToken = user.token;
  });

  after(() => {
    // Eliminar fixtures temporales
    const tmpDir = path.join(__dirname, 'fixtures');
    if (fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  describe('Carga de Documentos de Usuario (POST /api/users/:id/documents)', () => {
    it('Debe cargar correctamente un documento de usuario (identification)', async () => {
      const res = await request(app)
        .post(`/api/users/${testUser._id}/documents`)
        .set('Authorization', `Bearer ${userToken}`)
        .field('documentType', 'identification')
        .attach('document', dummyImagePath);

      expect(res.status).to.equal(200);
      expect(res.body.status).to.equal('success');
      expect(res.body.data).to.have.property('document');
      expect(res.body.data.document.documentType).to.equal('identification');
      expect(res.body.data.document.originalName).to.equal('test-doc.jpg');
      expect(res.body.data.document).to.have.property('path');
      expect(res.body.data.document).to.have.property('filename');
    });

    it('Debe devolver error si no se adjunta ningún archivo (400 FILE_REQUIRED)', async () => {
      const res = await request(app)
        .post(`/api/users/${testUser._id}/documents`)
        .set('Authorization', `Bearer ${userToken}`)
        .field('documentType', 'identification');

      expect(res.status).to.equal(400);
      expect(res.body.status).to.equal('error');
      expect(res.body.code).to.equal('FILE_REQUIRED');
    });

    it('Debe rechazar la carga si el tipo de documento es inválido (400 INVALID_DOCUMENT_TYPE)', async () => {
      const res = await request(app)
        .post(`/api/users/${testUser._id}/documents`)
        .set('Authorization', `Bearer ${userToken}`)
        .field('documentType', 'tipo_completamente_invalido')
        .attach('document', dummyImagePath);

      expect(res.status).to.equal(400);
      expect(res.body.status).to.equal('error');
      expect(res.body.code).to.equal('INVALID_DOCUMENT_TYPE');
    });

    it('Debe rechazar la carga si el usuario no existe (404 USER_NOT_FOUND)', async () => {
      const fakeId = '507f1f77bcf86cd799439011';
      const res = await request(app)
        .post(`/api/users/${fakeId}/documents`)
        .set('Authorization', `Bearer ${adminToken}`)
        .field('documentType', 'identification')
        .attach('document', dummyImagePath);

      expect(res.status).to.equal(404);
      expect(res.body.status).to.equal('error');
      expect(res.body.code).to.equal('USER_NOT_FOUND');
    });

    it('Debe rechazar archivos con extensiones no permitidas (400 INVALID_FILE_TYPE)', async () => {
      const res = await request(app)
        .post(`/api/users/${testUser._id}/documents`)
        .set('Authorization', `Bearer ${userToken}`)
        .field('documentType', 'identification')
        .attach('document', invalidFilePath);

      expect(res.status).to.equal(400);
      expect(res.body.status).to.equal('error');
      expect(res.body.code).to.equal('INVALID_FILE_TYPE');
    });

    it('Debe permitir listar los documentos de un usuario (GET /api/users/:id/documents)', async () => {
      // Primero subir un documento para asegurar que haya datos
      await request(app)
        .post(`/api/users/${testUser._id}/documents`)
        .set('Authorization', `Bearer ${userToken}`)
        .field('documentType', 'identification')
        .attach('document', dummyImagePath);

      const res = await request(app)
        .get(`/api/users/${testUser._id}/documents`)
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).to.equal(200);
      expect(res.body.status).to.equal('success');
      expect(res.body.data).to.be.an('array');
      expect(res.body.data.length).to.be.greaterThan(0);
    });
  });

  describe('Carga de Comprobantes de Pedidos (POST /api/orders/:id/receipt)', () => {
    let order;

    beforeEach(async () => {
      const product = await Product.create({
        name: 'Asad Lattafa 100ml',
        brand: 'Lattafa',
        brandName: 'Lattafa',
        sku: 'LAT-ASD-100',
        slug: 'asad-lattafa-100ml',
        price: 50000,
        costPrice: 25000,
        stock: 10,
        gender: 'masculino',
        status: 'active'
      });

      order = await Order.create({
        orderCode: 'BK-MULTER-01',
        user: testUser._id,
        items: [{
          product: product._id,
          name: product.name,
          price: product.price,
          qty: 1
        }],
        subtotal: 50000,
        total: 50000,
        paymentMethod: 'transfer',
        shippingMethod: 'showroom',
        status: 'pending'
      });
    });

    it('Debe cargar correctamente un comprobante de pago en PDF', async () => {
      const res = await request(app)
        .post(`/api/orders/${order._id}/receipt`)
        .attach('receipt', dummyPdfPath);

      expect(res.status).to.equal(200);
      expect(res.body.status).to.equal('success');
      expect(res.body.data).to.have.property('receipt');
      expect(res.body.data.receipt.originalName).to.equal('test-receipt.pdf');
      expect(res.body.data.receipt.mimetype).to.equal('application/pdf');
    });

    it('Debe rechazar la carga si el pedido no existe (404 ORDER_NOT_FOUND)', async () => {
      const fakeOrderId = '507f1f77bcf86cd799439012';
      const res = await request(app)
        .post(`/api/orders/${fakeOrderId}/receipt`)
        .attach('receipt', dummyPdfPath);

      expect(res.status).to.equal(404);
      expect(res.body.status).to.equal('error');
      expect(res.body.code).to.equal('ORDER_NOT_FOUND');
    });
  });

  describe('Carga de Comprobantes de Entrega (POST /api/deliveries/:id/receipt)', () => {
    let delivery;

    beforeEach(async () => {
      const product = await Product.create({
        name: 'Fakhar Black Lattafa',
        brand: 'Lattafa',
        sku: 'LAT-FKH-100',
        slug: 'fakhar-black-100ml',
        price: 45000,
        stock: 5,
        gender: 'masculino',
        status: 'active'
      });

      const order = await Order.create({
        orderCode: 'BK-MULTER-02',
        user: testUser._id,
        items: [{
          product: product._id,
          name: product.name,
          price: 45000,
          qty: 1
        }],
        subtotal: 45000,
        total: 45000,
        paymentMethod: 'transfer',
        shippingMethod: 'andreani',
        status: 'pending'
      });

      delivery = await Delivery.create({
        order: order._id,
        shippingMethod: 'andreani',
        status: 'pending'
      });
    });

    it('Debe cargar comprobante de entrega para una entrega existente', async () => {
      const res = await request(app)
        .post(`/api/deliveries/${delivery._id}/receipt`)
        .set('Authorization', `Bearer ${adminToken}`)
        .attach('receipt', dummyImagePath);

      expect(res.status).to.equal(200);
      expect(res.body.status).to.equal('success');
      expect(res.body.data).to.have.property('receipt');
      expect(res.body.data.receipt.documentType).to.equal('delivery_receipt');
    });

    it('Debe responder 404 si la entrega no existe (DELIVERY_NOT_FOUND)', async () => {
      const fakeDeliveryId = '507f1f77bcf86cd799439013';
      const res = await request(app)
        .post(`/api/deliveries/${fakeDeliveryId}/receipt`)
        .set('Authorization', `Bearer ${adminToken}`)
        .attach('receipt', dummyImagePath);

      expect(res.status).to.equal(404);
      expect(res.body.status).to.equal('error');
      expect(res.body.code).to.equal('DELIVERY_NOT_FOUND');
    });
  });
});
