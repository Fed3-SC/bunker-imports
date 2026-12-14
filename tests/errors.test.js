'use strict';

const express = require('express');
const request = require('supertest');
const { expect } = require('chai');
const app = require('../src-backend/app');
const config = require('../src-backend/config/env.config');
const logger = require('../src-backend/logger/logger');
const errorHandler = require('../src-backend/middlewares/error.middleware');
const { normalizeError } = require('../src-backend/middlewares/error.middleware');
const CustomError = require('../src-backend/errors/CustomError');
const Product = require('../src-backend/models/product.model');
const { createAndAuthUser } = require('./setup');
const { ROLES } = require('../src-backend/constants');

const auth = (token) => ({ Authorization: `Bearer ${token}` });

function expectErrorShape(body, code) {
  expect(body).to.have.property('status', 'error');
  expect(body).to.have.property('code', code);
  expect(body).to.have.property('message').that.is.a('string').and.not.empty;
}

describe('Middleware global de errores', () => {
  it('Ruta inexistente: 404 NOT_FOUND con formato estándar', async () => {
    const res = await request(app).get('/api/no-existe');
    expect(res.status).to.equal(404);
    expectErrorShape(res.body, 'NOT_FOUND');
  });

  it('JSON mal formado: 400 INVALID_JSON', async () => {
    const res = await request(app).post('/api/users/login').set('Content-Type', 'application/json').send('{"email": ');
    expect(res.status).to.equal(400);
    expectErrorShape(res.body, 'INVALID_JSON');
  });

  it('Cuerpo demasiado grande: 413 PAYLOAD_TOO_LARGE', async () => {
    const res = await request(app).post('/api/users/register').send({ name: 'x'.repeat(200 * 1024) });
    expect(res.status).to.equal(413);
    expectErrorShape(res.body, 'PAYLOAD_TOO_LARGE');
  });

  it('ID con formato inválido (CastError de Mongoose): 400 INVALID_ID', async () => {
    const res = await request(app).get('/api/products/no-es-un-id');
    expect(res.status).to.equal(400);
    expectErrorShape(res.body, 'INVALID_ID');
  });

  it('Validación de Mongoose: 400 VALIDATION_ERROR con detalle por campo', async () => {
    const { token } = await createAndAuthUser(ROLES.ADMIN);
    const res = await request(app).post('/api/products').set(auth(token)).send({ name: 'Sin marca ni SKU', price: 1000 });
    expect(res.status).to.equal(400);
    expectErrorShape(res.body, 'VALIDATION_ERROR');
    const fields = res.body.details.map(d => d.field);
    expect(fields).to.include.members(['sku', 'brand']);
  });

  it('Clave única duplicada de MongoDB: 409 DUPLICATE_KEY', async () => {
    const { token } = await createAndAuthUser(ROLES.ADMIN);
    await Product.create({ name: 'Yara Lattafa', sku: 'DUP-001', brand: 'Lattafa', price: 50000 });
    const res = await request(app).post('/api/products').set(auth(token)).send({ name: 'Otro', sku: 'DUP-001', brand: 'Lattafa', price: 50000 });
    expect(res.status).to.equal(409);
    expectErrorShape(res.body, 'DUPLICATE_KEY');
  });

  it('Mapea errores de conexión de MongoDB a 503 DATABASE_UNAVAILABLE', () => {
    const err = new Error('connection refused');
    err.name = 'MongooseServerSelectionError';
    const normalized = normalizeError(err);
    expect(normalized.statusCode).to.equal(503);
    expect(normalized.code).to.equal('DATABASE_UNAVAILABLE');
  });

  it('Mapea errores de Multer y JWT', () => {
    const multerErr = Object.assign(new Error('File too large'), { name: 'MulterError', code: 'LIMIT_FILE_SIZE' });
    expect(normalizeError(multerErr).code).to.equal('FILE_TOO_LARGE');
    expect(normalizeError(Object.assign(new Error('jwt expired'), { name: 'TokenExpiredError' })).code).to.equal('TOKEN_EXPIRED');
    expect(normalizeError(new CustomError('INVALID_MOCK_QUANTITY')).statusCode).to.equal(400);
  });

  describe('Errores inesperados', () => {
    let mini;
    const original = {};

    before(() => {
      mini = express();
      mini.get('/boom', () => { throw new Error('Fallo interno con password=secreto123 y detalle privado'); });
      mini.use(errorHandler);
    });

    beforeEach(() => { original.isDev = config.isDev; original.isProduction = config.isProduction; });
    afterEach(() => { config.isDev = original.isDev; config.isProduction = original.isProduction; });

    it('En producción responde 500 genérico, sin stack ni detalles internos', async () => {
      config.isDev = false;
      config.isProduction = true;
      const res = await request(mini).get('/boom');
      expect(res.status).to.equal(500);
      expectErrorShape(res.body, 'INTERNAL_SERVER_ERROR');
      expect(res.body).to.not.have.property('stack');
      expect(JSON.stringify(res.body)).to.not.include('secreto123');
      expect(JSON.stringify(res.body)).to.not.include('detalle privado');
    });

    it('En desarrollo incluye el stack para depurar', async () => {
      config.isDev = true;
      config.isProduction = false;
      const res = await request(mini).get('/boom');
      expect(res.status).to.equal(500);
      expect(res.body).to.have.property('stack');
    });

    it('Registra los errores con Winston (error para 5xx, warning para 4xx)', async () => {
      const calls = [];
      const originalError = logger.error;
      const originalWarning = logger.warning;
      logger.error = (msg) => { calls.push(['error', msg]); };
      logger.warning = (msg) => { calls.push(['warning', msg]); };
      try {
        await request(mini).get('/boom');
        await request(app).get('/api/products/no-es-un-id');
      } finally {
        logger.error = originalError;
        logger.warning = originalWarning;
      }
      expect(calls.some(([level, msg]) => level === 'error' && msg.includes('INTERNAL_SERVER_ERROR'))).to.equal(true);
      expect(calls.some(([level, msg]) => level === 'warning' && msg.includes('INVALID_ID'))).to.equal(true);
    });
  });
});
