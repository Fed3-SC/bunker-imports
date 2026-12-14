'use strict';

const { expect } = require('chai');
const { loadConfig, ConfigError } = require('../src-backend/config/env.config');
const { assertSafeTestDatabase, getDatabaseName } = require('../src-backend/config/database');
const { buildHealthStatus } = require('../src-backend/services/health.service');

const STRONG_SECRET = 'a'.repeat(40);

describe('Configuración de entorno y base de datos de testing', () => {
  describe('Validación de variables (loadConfig)', () => {
    it('En producción exige MONGO_URI y JWT_SECRET con un mensaje claro', () => {
      try {
        loadConfig({ NODE_ENV: 'production' });
        expect.fail('debía lanzar ConfigError');
      } catch (err) {
        expect(err).to.be.instanceOf(ConfigError);
        expect(err.problems.join(' ')).to.include('MONGO_URI').and.include('JWT_SECRET');
      }
    });

    it('En producción rechaza un JWT_SECRET corto', () => {
      expect(() => loadConfig({ NODE_ENV: 'production', MONGO_URI: 'mongodb://mongo:27017/bunker', JWT_SECRET: 'corto' }))
        .to.throw(ConfigError, /32 caracteres/);
    });

    it('Rechaza un NODE_ENV desconocido', () => {
      expect(() => loadConfig({ NODE_ENV: 'staging', JWT_SECRET: STRONG_SECRET })).to.throw(ConfigError, /NODE_ENV/);
    });

    it('Producción válida: sin consola, puerto 5000 por defecto', () => {
      const cfg = loadConfig({ NODE_ENV: 'production', MONGO_URI: 'mongodb://mongo:27017/bunker_imports', JWT_SECRET: STRONG_SECRET });
      expect(cfg.isProduction).to.equal(true);
      expect(cfg.port).to.equal(5000);
      expect(cfg.logToConsole).to.equal(false);
      expect(cfg.mongoMemoryFallback).to.equal(false);
      expect(cfg.maxFileSizeBytes).to.equal(5 * 1024 * 1024);
    });

    it('Acepta los alias MONGODB_URI y MONGODB_TEST_URI', () => {
      const cfg = loadConfig({ NODE_ENV: 'development', MONGODB_URI: 'mongodb://h/a', MONGODB_TEST_URI: 'mongodb://h/a_test', JWT_SECRET: STRONG_SECRET });
      expect(cfg.mongoUri).to.equal('mongodb://h/a');
      expect(cfg.mongoTestUri).to.equal('mongodb://h/a_test');
      expect(cfg.logToConsole).to.equal(true);
    });

    it('No permite archivos de más de 5 MB', () => {
      expect(() => loadConfig({ NODE_ENV: 'development', JWT_SECRET: STRONG_SECRET, MAX_FILE_SIZE_MB: '50' })).to.throw(ConfigError, /MAX_FILE_SIZE_MB/);
    });

    it('Interpreta TRUST_PROXY sin pasarle textos inválidos a Express', () => {
      const base = { NODE_ENV: 'development', JWT_SECRET: STRONG_SECRET };
      expect(loadConfig({ ...base, TRUST_PROXY: 'false' }).trustProxy).to.equal(false);
      expect(loadConfig({ ...base, TRUST_PROXY: '' }).trustProxy).to.equal(false);
      expect(loadConfig({ ...base, TRUST_PROXY: 'true' }).trustProxy).to.equal(true);
      expect(loadConfig({ ...base, TRUST_PROXY: '1' }).trustProxy).to.equal(1);
      expect(loadConfig({ ...base, TRUST_PROXY: 'loopback' }).trustProxy).to.equal('loopback');
    });
  });

  describe('Protección de la base de datos real en tests', () => {
    it('Obtiene el nombre de la base desde la URI', () => {
      expect(getDatabaseName('mongodb://localhost:27017/bunker_imports_test?authSource=admin')).to.equal('bunker_imports_test');
      expect(getDatabaseName('mongodb://localhost:27017')).to.equal('');
    });

    it('Rechaza URIs de test sin base, sin "test" en el nombre o iguales a la base principal', () => {
      expect(() => assertSafeTestDatabase('mongodb://localhost:27017', 'mongodb://localhost:27017/bunker_imports')).to.throw(/nombre de la base/);
      expect(() => assertSafeTestDatabase('mongodb://localhost:27017/bunker_imports', null)).to.throw(/test/);
      expect(() => assertSafeTestDatabase('mongodb://localhost:27017/test', 'mongodb://localhost:27017')).to.throw(/misma base/);
    });

    it('Acepta una base de test separada', () => {
      expect(assertSafeTestDatabase('mongodb://localhost:27017/bunker_imports_test', 'mongodb://localhost:27017/bunker_imports')).to.equal('bunker_imports_test');
    });
  });

  describe('Health check', () => {
    it('Responde 503 cuando MongoDB está desconectado', () => {
      const { httpStatus, body } = buildHealthStatus(0);
      expect(httpStatus).to.equal(503);
      expect(body.status).to.equal('error');
      expect(body.database).to.equal('disconnected');
    });

    it('Responde 200 con la base conectada y sin datos sensibles', () => {
      const { httpStatus, body } = buildHealthStatus(1);
      expect(httpStatus).to.equal(200);
      expect(body.database).to.equal('connected');
      expect(JSON.stringify(body)).to.not.match(/mongodb:\/\/|jwt|password/i);
    });
  });
});
