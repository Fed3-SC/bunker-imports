'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const { expect } = require('chai');
const app = require('../src-backend/app');
const { createAndAuthUser } = require('./setup');
const { ROLES } = require('../src-backend/constants');
const Product = require('../src-backend/models/product.model');
const Order = require('../src-backend/models/order.model');
const Delivery = require('../src-backend/models/delivery.model');

const FIXTURES_DIR = path.join(os.tmpdir(), `bunker-imports-test-fixtures-${process.pid}`);

describe('Carga de archivos (Multer)', () => {
  let adminToken;
  let testUser;
  let userToken;
  let dummyImagePath;
  let dummyPdfPath;
  let invalidFilePath;

  before(() => {
    const tmpDir = FIXTURES_DIR;
    if (!fs.existsSync(tmpDir)) {
      fs.mkdirSync(tmpDir, { recursive: true });
    }

    dummyImagePath = path.join(tmpDir, 'test-doc.jpg');
    dummyPdfPath = path.join(tmpDir, 'test-receipt.pdf');
    invalidFilePath = path.join(tmpDir, 'test-script.exe');

    // Cabecera mínima de un JPEG
    fs.writeFileSync(dummyImagePath, Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46]));
    fs.writeFileSync(dummyPdfPath, Buffer.from('%PDF-1.4\n%test pdf\n%%EOF'));
    fs.writeFileSync(invalidFilePath, 'Contenido ejecutable no permitido');
  });

  beforeEach(async () => {
    // La base se vacía después de cada test
    const admin = await createAndAuthUser(ROLES.ADMIN, { email: `admin.multer.${Date.now()}@bunkerimports.com` });
    adminToken = admin.token;

    const user = await createAndAuthUser(ROLES.USER, { email: `cliente.multer.${Date.now()}@bunkerimports.com` });
    testUser = user.user;
    userToken = user.token;
  });

  after(() => {
    const tmpDir = FIXTURES_DIR;
    if (fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  describe('Carga de Documentos de Usuario (POST /api/users/:id/documents)', () => {
    it('Debe cargar un documento de usuario (identification)', async () => {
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

    it('Debe cargar un comprobante de pago en PDF', async () => {
      const res = await request(app)
        .post(`/api/orders/${order._id}/receipt`)
        .set('Authorization', `Bearer ${userToken}`)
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

describe('Multer: seguridad, metadatos y permisos', () => {
  const { UPLOADS_ROOT } = require('../src-backend/config/multer.config');
  const User = require('../src-backend/models/user.model');
  const auth = (t) => ({ Authorization: `Bearer ${t}` });
  const dir = path.join(os.tmpdir(), `bunker-imports-test-fixtures-sec-${process.pid}`);
  const file = (name, content) => {
    const p = path.join(dir, name);
    fs.writeFileSync(p, content);
    return p;
  };
  const JPEG = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46]);
  const PNG = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00]);
  let owner;
  let validJpg;

  before(() => {
    fs.mkdirSync(dir, { recursive: true });
    validJpg = file('dni.jpg', JPEG);
  });
  after(() => fs.rmSync(dir, { recursive: true, force: true }));
  beforeEach(async () => { owner = await createAndAuthUser(ROLES.USER); });

  const filesIn = (category) => {
    const d = path.join(UPLOADS_ROOT, category);
    return fs.existsSync(d) ? fs.readdirSync(d) : [];
  };

  it('Los tests guardan los archivos en una carpeta temporal, no en el uploads real del proyecto', () => {
    expect(path.resolve(UPLOADS_ROOT).startsWith(path.resolve(os.tmpdir()))).to.equal(true);
    expect(path.resolve(UPLOADS_ROOT)).to.not.equal(path.resolve(__dirname, '..', 'uploads'));
  });

  it('Guarda los metadatos en MongoDB con un nombre seguro y único', async () => {
    const res = await request(app)
      .post(`/api/users/${owner.user._id}/documents`)
      .set(auth(owner.token))
      .field('documentType', 'identification')
      .attach('document', validJpg);
    expect(res.status).to.equal(200);

    const stored = (await User.findById(owner.user._id)).documents[0];
    expect(stored.originalName).to.equal('dni.jpg');
    expect(stored.mimetype).to.equal('image/jpeg');
    expect(stored.size).to.equal(JPEG.length);
    expect(stored.documentType).to.equal('identification');
    expect(stored.uploadedBy.toString()).to.equal(owner.user._id.toString());
    expect(stored.filename).to.match(/^users-\d+-[a-f0-9]{16}\.jpg$/);
    expect(stored.path).to.equal(`uploads/users/${stored.filename}`);
    expect(fs.existsSync(path.join(UPLOADS_ROOT, 'users', stored.filename))).to.equal(true);
  });

  it('Rechaza un archivo con extensión .jpg pero contenido falso y no lo deja en disco', async () => {
    const before = filesIn('users').length;
    const fake = file('falso.jpg', 'esto no es una imagen');
    const res = await request(app)
      .post(`/api/users/${owner.user._id}/documents`)
      .set(auth(owner.token))
      .field('documentType', 'identification')
      .attach('document', fake);
    expect(res.status).to.equal(400);
    expect(res.body.code).to.equal('INVALID_FILE_TYPE');
    expect(filesIn('users').length).to.equal(before);
  });

  it('Rechaza cuando la extensión no coincide con el tipo MIME declarado', async () => {
    const png = file('foto.png', PNG);
    const res = await request(app)
      .post(`/api/users/${owner.user._id}/documents`)
      .set(auth(owner.token))
      .field('documentType', 'identification')
      .attach('document', png, { filename: 'foto.png', contentType: 'application/pdf' });
    expect(res.status).to.equal(400);
    expect(res.body.code).to.equal('INVALID_FILE_TYPE');
  });

  it('Rechaza archivos de más de 5 MB (413 FILE_TOO_LARGE) sin dejar restos', async () => {
    const before = filesIn('users').length;
    const big = file('grande.jpg', Buffer.concat([JPEG, Buffer.alloc(5 * 1024 * 1024 + 1)]));
    const res = await request(app)
      .post(`/api/users/${owner.user._id}/documents`)
      .set(auth(owner.token))
      .field('documentType', 'identification')
      .attach('document', big);
    expect(res.body.code).to.equal('FILE_TOO_LARGE');
    expect(res.status).to.be.oneOf([400, 413]);
    expect(filesIn('users').length).to.equal(before);
  });

  it('Neutraliza nombres con path traversal: el archivo queda dentro de la carpeta de uploads', async () => {
    const res = await request(app)
      .post(`/api/users/${owner.user._id}/documents`)
      .set(auth(owner.token))
      .field('documentType', 'identification')
      .attach('document', validJpg, { filename: '../../../etc/passwd.jpg', contentType: 'image/jpeg' });
    expect(res.status).to.equal(200);
    const stored = (await User.findById(owner.user._id)).documents[0];
    expect(stored.filename).to.not.include('..');
    expect(stored.filename).to.not.include('/');
    const absolute = path.resolve(UPLOADS_ROOT, 'users', stored.filename);
    expect(absolute.startsWith(path.resolve(UPLOADS_ROOT))).to.equal(true);
  });

  it('Rechaza un campo de archivo distinto al esperado (400 INVALID_FIELD_NAME)', async () => {
    const res = await request(app)
      .post(`/api/users/${owner.user._id}/documents`)
      .set(auth(owner.token))
      .field('documentType', 'identification')
      .attach('avatar', validJpg);
    expect(res.status).to.equal(400);
    expect(res.body.code).to.equal('INVALID_FIELD_NAME');
  });

  it('Un usuario no puede subir ni ver documentos de otro usuario (403)', async () => {
    const intruder = await createAndAuthUser(ROLES.USER);
    const up = await request(app)
      .post(`/api/users/${owner.user._id}/documents`)
      .set(auth(intruder.token))
      .field('documentType', 'identification')
      .attach('document', validJpg);
    expect(up.status).to.equal(403);
    const list = await request(app).get(`/api/users/${owner.user._id}/documents`).set(auth(intruder.token));
    expect(list.status).to.equal(403);
  });

  it('Un invitado puede subir el comprobante de su pedido sin cuenta y queda registrado', async () => {
    const prod = await Product.create({ name: 'Yara Lattafa', sku: 'UP-YARA', brand: 'Lattafa', price: 40000, stock: 3 });
    const created = await request(app).post('/api/orders').send({
      items: [{ productId: prod._id.toString(), qty: 1 }],
      paymentMethod: 'transfer',
      shippingMethod: 'showroom'
    });
    const pdf = file('comprobante.pdf', '%PDF-1.4\n%%EOF');
    const res = await request(app).post(`/api/orders/${created.body.data._id}/receipt`).attach('receipt', pdf);
    expect(res.status).to.equal(200);
    const order = await Order.findById(created.body.data._id);
    expect(order.receipts).to.have.lengthOf(1);
    expect(order.receipts[0].mimetype).to.equal('application/pdf');
  });

  it('Los archivos subidos no se publican como estáticos', async () => {
    const up = await request(app)
      .post(`/api/users/${owner.user._id}/documents`)
      .set(auth(owner.token))
      .field('documentType', 'identification')
      .attach('document', validJpg);
    const stored = up.body.data.document || (await User.findById(owner.user._id)).documents[0];
    const res = await request(app).get(`/${stored.path}`);
    expect(res.status).to.equal(404);
  });
});
