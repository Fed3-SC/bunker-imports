'use strict';

const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { expect } = require('chai');
const app = require('../src-backend/app');
const config = require('../src-backend/config/env.config');
const User = require('../src-backend/models/user.model');
const errorHandler = require('../src-backend/middlewares/error.middleware');
const { createRateLimiter } = require('../src-backend/middlewares/rate-limit.middleware');
const { createAndAuthUser } = require('./setup');
const { ROLES } = require('../src-backend/constants');

const auth = (token) => ({ Authorization: `Bearer ${token}` });

describe('Seguridad: autenticación, autorización, rate limiting y endpoints internos', () => {
  describe('Autenticación (JWT)', () => {
    it('Rechaza rutas protegidas sin token (401 UNAUTHORIZED)', async () => {
      const res = await request(app).get('/api/users/me');
      expect(res.status).to.equal(401);
      expect(res.body).to.include({ status: 'error', code: 'UNAUTHORIZED' });
    });

    it('Rechaza un token inválido (401)', async () => {
      const res = await request(app).get('/api/users/me').set(auth('token.falso.123'));
      expect(res.status).to.equal(401);
      expect(res.body.code).to.equal('UNAUTHORIZED');
    });

    it('Rechaza un token vencido (401 TOKEN_EXPIRED)', async () => {
      const { user } = await createAndAuthUser(ROLES.USER);
      const expired = jwt.sign({ id: user._id, role: user.role }, config.jwtSecret, { expiresIn: -10 });
      const res = await request(app).get('/api/users/me').set(auth(expired));
      expect(res.status).to.equal(401);
      expect(res.body.code).to.equal('TOKEN_EXPIRED');
    });

    it('Rechaza el token de un usuario desactivado', async () => {
      const { user, token } = await createAndAuthUser(ROLES.USER);
      await User.updateOne({ _id: user._id }, { status: 'inactive' });
      const res = await request(app).get('/api/users/me').set(auth(token));
      expect(res.status).to.equal(401);
    });

    it('Un usuario inactivo no puede iniciar sesión', async () => {
      await createAndAuthUser(ROLES.USER, { email: 'inactivo@example.com', password: 'Password123!', status: 'inactive' });
      const res = await request(app).post('/api/users/login').send({ email: 'inactivo@example.com', password: 'Password123!' });
      expect(res.status).to.equal(401);
      expect(res.body.code).to.equal('INVALID_CREDENTIALS');
    });

    it('Login sin email o contraseña responde 400 VALIDATION_ERROR (no 500)', async () => {
      const res = await request(app).post('/api/users/login').send({ email: 'alguien@example.com' });
      expect(res.status).to.equal(400);
      expect(res.body.code).to.equal('VALIDATION_ERROR');
    });

    it('La respuesta de login y registro nunca incluye la contraseña', async () => {
      const res = await request(app).post('/api/users/register').send({
        name: 'Ana', lastName: 'Gómez', email: 'ana.gomez@example.com', password: 'Password123!'
      });
      expect(res.status).to.equal(201);
      expect(JSON.stringify(res.body)).to.not.include('Password123!');
      expect(res.body.data.user).to.not.have.property('password');
    });
  });

  describe('Autorización por roles y propiedad del recurso', () => {
    it('Un cliente no puede registrarse como repartidor ni con un estado propio', async () => {
      const courier = await request(app).post('/api/users/register').send({
        name: 'Falso', lastName: 'Repartidor', email: 'falso.courier@example.com', password: 'Password123!', role: ROLES.COURIER
      });
      expect(courier.status).to.equal(403);
      expect(courier.body.code).to.equal('CANNOT_SELF_ASSIGN_ADMIN');

      const withStatus = await request(app).post('/api/users/register').send({
        name: 'Ana', lastName: 'Status', email: 'ana.status@example.com', password: 'Password123!', status: 'inactive'
      });
      expect(withStatus.status).to.equal(201);
      expect(withStatus.body.data.user.status).to.equal('active');
    });

    it('Un cliente no puede crear productos ni cambiar estados de pedidos (403)', async () => {
      const { token } = await createAndAuthUser(ROLES.USER);
      const product = await request(app).post('/api/products').set(auth(token)).send({ name: 'X', sku: 'X-1', brand: 'X', price: 100 });
      expect(product.status).to.equal(403);
      expect(product.body.code).to.equal('FORBIDDEN');

      const order = await request(app).patch('/api/orders/507f1f77bcf86cd799439011/status').set(auth(token)).send({ status: 'paid' });
      expect(order.status).to.equal(403);
    });

    it('Un cliente ve su propio perfil pero no el de otro usuario', async () => {
      const { user, token } = await createAndAuthUser(ROLES.USER);
      const { user: other } = await createAndAuthUser(ROLES.USER);

      const own = await request(app).get(`/api/users/${user._id}`).set(auth(token));
      expect(own.status).to.equal(200);
      expect(own.body.data.email).to.equal(user.email);

      const foreign = await request(app).get(`/api/users/${other._id}`).set(auth(token));
      expect(foreign.status).to.equal(403);
    });

    it('Un cliente actualiza sus datos personales y la actualización persiste', async () => {
      const { user, token } = await createAndAuthUser(ROLES.USER);
      const res = await request(app).put(`/api/users/${user._id}`).set(auth(token)).send({
        name: 'Martina', phone: '+54 11 3333-2222', address: { city: 'Rosario', province: 'Santa Fe' }
      });
      expect(res.status).to.equal(200);
      expect(res.body.data.name).to.equal('Martina');

      const stored = await User.findById(user._id);
      expect(stored.phone).to.equal('+54 11 3333-2222');
      expect(stored.address.city).to.equal('Rosario');
    });

    it('Un cliente no puede escalar privilegios ni editar a otro usuario (403)', async () => {
      const { user, token } = await createAndAuthUser(ROLES.USER);
      const { user: other } = await createAndAuthUser(ROLES.USER);

      const escalate = await request(app).put(`/api/users/${user._id}`).set(auth(token)).send({ role: ROLES.ADMIN });
      expect(escalate.status).to.equal(403);
      expect((await User.findById(user._id)).role).to.equal(ROLES.USER);

      const foreign = await request(app).put(`/api/users/${other._id}`).set(auth(token)).send({ name: 'Hackeado' });
      expect(foreign.status).to.equal(403);
      expect((await User.findById(other._id)).name).to.not.equal('Hackeado');
    });

    it('Un administrador puede asignar el rol de repartidor', async () => {
      const { token: adminToken } = await createAndAuthUser(ROLES.ADMIN);
      const { user } = await createAndAuthUser(ROLES.USER);
      const res = await request(app).put(`/api/users/${user._id}`).set(auth(adminToken)).send({ role: ROLES.COURIER });
      expect(res.status).to.equal(200);
      expect(res.body.data.role).to.equal(ROLES.COURIER);
    });

    it('Un administrador elimina usuarios; un editor no puede (403)', async () => {
      const { token: adminToken } = await createAndAuthUser(ROLES.ADMIN);
      const { token: editorToken } = await createAndAuthUser(ROLES.EDITOR);
      const { user } = await createAndAuthUser(ROLES.USER);

      const byEditor = await request(app).delete(`/api/users/${user._id}`).set(auth(editorToken));
      expect(byEditor.status).to.equal(403);

      const byAdmin = await request(app).delete(`/api/users/${user._id}`).set(auth(adminToken));
      expect(byAdmin.status).to.equal(200);
      expect(await User.findById(user._id)).to.equal(null);
    });
  });

  describe('Rate limiting', () => {
    it('Las rutas de la API envían cabeceras RateLimit estándar', async () => {
      const res = await request(app).get('/api/products');
      expect(res.status).to.equal(200);
      expect(res.headers).to.have.property('ratelimit-policy');
      expect(res.headers).to.have.property('ratelimit');
    });

    it('El login tiene su propio limitador de intentos', async () => {
      const res = await request(app).post('/api/users/login').send({ email: 'nadie@example.com', password: 'x' });
      expect(res.status).to.equal(401);
      expect(res.headers['ratelimit-policy']).to.match(/login/);
    });

    it('El health check está exento del rate limiting', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).to.equal(200);
      expect(res.headers).to.not.have.property('ratelimit-policy');
    });

    it('Al superar el límite responde 429 con el formato de error estándar', async () => {
      const mini = express();
      mini.get('/limitado', createRateLimiter({ name: 'prueba', windowMs: 60000, limit: 2 }), (req, res) => res.json({ ok: true }));
      mini.use(errorHandler);

      await request(mini).get('/limitado').expect(200);
      await request(mini).get('/limitado').expect(200);
      const blocked = await request(mini).get('/limitado');
      expect(blocked.status).to.equal(429);
      expect(blocked.body).to.deep.include({ status: 'error', code: 'TOO_MANY_REQUESTS' });
    });
  });

  describe('Endpoints internos (mocks y logger) en producción', () => {
    let original;
    beforeEach(() => { original = config.isProduction; config.isProduction = true; });
    afterEach(() => { config.isProduction = original; });

    it('Sin token responden 401', async () => {
      expect((await request(app).get('/api/mocks/users?qty=1')).status).to.equal(401);
      expect((await request(app).get('/api/logger/test')).status).to.equal(401);
    });

    it('Con un usuario que no es ADMIN responden 403', async () => {
      const { token } = await createAndAuthUser(ROLES.EDITOR);
      expect((await request(app).get('/api/mocks/users?qty=1').set(auth(token))).status).to.equal(403);
    });

    it('Un ADMIN puede generar mocks en memoria, pero el seed sigue bloqueado', async () => {
      const { token } = await createAndAuthUser(ROLES.ADMIN);
      expect((await request(app).get('/api/mocks/users?qty=1').set(auth(token))).status).to.equal(200);

      const seed = await request(app).post('/api/mocks/seed').set(auth(token)).send({ users: 1 });
      expect(seed.status).to.equal(403);
      expect(seed.body.code).to.equal('MOCKS_DISABLED_IN_PROD');
    });
  });

  describe('Archivos estáticos', () => {
    it('Sirve la tienda y el panel', async () => {
      expect((await request(app).get('/')).status).to.equal(200);
      expect((await request(app).get('/admin/login.html')).status).to.equal(200);
      expect((await request(app).get('/src/js/api.js')).status).to.equal(200);
    });

    it('No expone código del backend, configuración, logs ni uploads', async () => {
      for (const path of ['/src-backend/config/env.config.js', '/package.json', '/server.js', '/.env', '/logs/combined.log', '/uploads/users/x.jpg', '/tests/setup.js']) {
        const res = await request(app).get(path);
        expect(res.status, path).to.equal(404);
      }
    });
  });
});
