'use strict';

const request = require('supertest');
const { expect } = require('chai');
const app = require('../src-backend/app');
const Product = require('../src-backend/models/product.model');
const { createAndAuthUser } = require('./setup');
const { ROLES } = require('../src-backend/constants');

describe('Productos', () => {
  let adminToken;
  let sampleProduct;

  beforeEach(async () => {
    const admin = await createAndAuthUser(ROLES.ADMIN);
    adminToken = admin.token;

    sampleProduct = await Product.create({
      name: 'Club de Nuit Intense Man',
      sku: 'ARM-CDN-105',
      slug: 'club-de-nuit-intense-man',
      brand: 'Armaf',
      price: 95000,
      costPrice: 50000,
      stock: 20,
      category: ['arabes', 'masculino'],
      gender: 'masculino'
    });
  });

  it('Debe listar productos públicos sin exponer costPrice (GET /api/products)', async () => {
    const res = await request(app).get('/api/products');

    expect(res.status).to.equal(200);
    expect(res.body.status).to.equal('success');
    expect(res.body.data).to.be.an('array');
    expect(res.body.data.length).to.be.greaterThan(0);

    const prod = res.body.data.find(p => p.sku === 'ARM-CDN-105');
    expect(prod).to.exist;
    expect(prod).to.not.have.property('costPrice');
  });

  it('Debe exponer costPrice en el endpoint administrativo para ADMIN (GET /api/products/admin)', async () => {
    const res = await request(app)
      .get('/api/products/admin')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).to.equal(200);
    const prod = res.body.data.find(p => p.sku === 'ARM-CDN-105');
    expect(prod).to.exist;
    expect(prod).to.have.property('costPrice', 50000);
  });

  it('Debe consultar producto por ID (GET /api/products/:id)', async () => {
    const res = await request(app).get(`/api/products/${sampleProduct._id}`);

    expect(res.status).to.equal(200);
    expect(res.body.data.name).to.equal('Club de Nuit Intense Man');
  });

  it('Debe consultar producto por Slug (GET /api/products/slug/:slug)', async () => {
    const res = await request(app).get(`/api/products/slug/${sampleProduct.slug}`);

    expect(res.status).to.equal(200);
    expect(res.body.data.sku).to.equal('ARM-CDN-105');
  });

  it('Debe permitir a un administrador crear un producto (POST /api/products)', async () => {
    const res = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Asad Lattafa Eau de Parfum 100ml',
        sku: 'LAT-ASD-100',
        brand: 'Lattafa',
        price: 88000,
        costPrice: 46000,
        stock: 12,
        category: ['arabes', 'masculino'],
        gender: 'masculino'
      });

    expect(res.status).to.equal(201);
    expect(res.body.data.sku).to.equal('LAT-ASD-100');
    expect(res.body.data.slug).to.exist;
  });

  it('Debe rechazar la creación de producto con precio inválido (400 INVALID_PRICE)', async () => {
    const res = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Perfume Precio Negativo',
        sku: 'BAD-PRICE-001',
        brand: 'Test',
        price: -500,
        stock: 5
      });

    expect(res.status).to.equal(400);
    expect(res.body.code).to.equal('INVALID_PRICE');
  });

  it('Debe rechazar stock negativo al actualizar inventario (400 INVALID_STOCK)', async () => {
    const res = await request(app)
      .patch(`/api/products/${sampleProduct._id}/stock`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ stock: -10 });

    expect(res.status).to.equal(400);
    expect(res.body.code).to.equal('INVALID_STOCK');
  });

  it('Debe responder 404 al consultar un producto inexistente', async () => {
    const fakeId = '507f1f77bcf86cd799439011';
    const res = await request(app).get(`/api/products/${fakeId}`);

    expect(res.status).to.equal(404);
    expect(res.body.code).to.equal('PRODUCT_NOT_FOUND');
  });
});

describe('Productos: edición, filtros, paginación y permisos', () => {
  let adminToken;
  const auth = (t) => ({ Authorization: `Bearer ${t}` });

  beforeEach(async () => {
    ({ token: adminToken } = await createAndAuthUser(ROLES.ADMIN));
    await Product.create([
      { name: 'Khamrah Lattafa', sku: 'F-KHM', brand: 'Lattafa', price: 85000, stock: 10, gender: 'unisex', category: ['arabes'] },
      { name: 'Asad Lattafa', sku: 'F-ASD', brand: 'Lattafa', price: 60000, stock: 0, gender: 'masculino', category: ['arabes'] },
      { name: 'Born in Roma Valentino', sku: 'F-BIR', brand: 'Valentino', price: 210000, stock: 4, gender: 'masculino', category: ['disenador'] },
      { name: 'Perfume Discontinuado', sku: 'F-OFF', brand: 'Armaf', price: 50000, stock: 3, status: 'inactive' }
    ]);
  });

  it('Actualiza un producto y el cambio persiste (PUT /api/products/:id)', async () => {
    const product = await Product.findOne({ sku: 'F-KHM' });
    const res = await request(app).put(`/api/products/${product._id}`).set(auth(adminToken)).send({ price: 89000, featured: true });
    expect(res.status).to.equal(200);
    expect(res.body.data.price).to.equal(89000);
    expect((await Product.findById(product._id)).featured).to.equal(true);
  });

  it('Elimina un producto (DELETE /api/products/:id) y luego responde 404', async () => {
    const product = await Product.findOne({ sku: 'F-BIR' });
    const del = await request(app).delete(`/api/products/${product._id}`).set(auth(adminToken));
    expect(del.status).to.equal(200);
    const get = await request(app).get(`/api/products/${product._id}`);
    expect(get.status).to.equal(404);
  });

  it('Sin token no se puede crear un producto (401)', async () => {
    const res = await request(app).post('/api/products').send({ name: 'X', sku: 'X', brand: 'X', price: 1 });
    expect(res.status).to.equal(401);
  });

  it('El catálogo público oculta productos inactivos; el panel los muestra', async () => {
    const pub = await request(app).get('/api/products');
    expect(pub.body.data.map(p => p.sku)).to.not.include('F-OFF');
    const adm = await request(app).get('/api/products/admin').set(auth(adminToken));
    expect(adm.body.data.map(p => p.sku)).to.include('F-OFF');
  });

  it('Filtra por marca (sin distinguir mayúsculas), género, precio y stock', async () => {
    const brand = await request(app).get('/api/products?brand=lattafa');
    expect(brand.body.data.map(p => p.sku)).to.have.members(['F-KHM', 'F-ASD']);

    const price = await request(app).get('/api/products?minPrice=70000&maxPrice=100000');
    expect(price.body.data.map(p => p.sku)).to.deep.equal(['F-KHM']);

    const stock = await request(app).get('/api/products?gender=masculino&inStock=true');
    expect(stock.body.data.map(p => p.sku)).to.deep.equal(['F-BIR']);

    const sorted = await request(app).get('/api/products?sort=price-asc');
    const prices = sorted.body.data.map(p => p.price);
    expect(prices).to.deep.equal([...prices].sort((a, b) => a - b));
  });

  it('La búsqueda tolera caracteres especiales de expresiones regulares', async () => {
    const res = await request(app).get('/api/products?search=' + encodeURIComponent('(khamrah'));
    expect(res.status).to.equal(200);
    expect(res.body.data).to.have.lengthOf(0);
  });

  it('Nunca devuelve listados ilimitados (limit máximo 100)', async () => {
    const res = await request(app).get('/api/products?limit=5000&page=-3');
    expect(res.status).to.equal(200);
    expect(res.body.pagination.limit).to.equal(100);
    expect(res.body.pagination.page).to.equal(1);
  });

  it('Ajustar el stock a 0 marca el producto como agotado y reponerlo lo reactiva', async () => {
    const product = await Product.findOne({ sku: 'F-KHM' });
    const out = await request(app).patch(`/api/products/${product._id}/stock`).set(auth(adminToken)).send({ stock: 0 });
    expect(out.body.data.status).to.equal('soldout');
    const back = await request(app).patch(`/api/products/${product._id}/stock`).set(auth(adminToken)).send({ stock: 7, reason: 'Ingreso' });
    expect(back.body.data.status).to.equal('active');
    expect(back.body.data.stock).to.equal(7);
  });

  it('Rechaza un stock no numérico (400 INVALID_STOCK)', async () => {
    const product = await Product.findOne({ sku: 'F-KHM' });
    const res = await request(app).patch(`/api/products/${product._id}/stock`).set(auth(adminToken)).send({ stock: 'muchos' });
    expect(res.status).to.equal(400);
    expect(res.body.code).to.equal('INVALID_STOCK');
  });
});
