'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const winston = require('winston');
const request = require('supertest');
const { expect } = require('chai');
const app = require('../src-backend/app');
const { buildTransports, redactString, redactValue, levels } = require('../src-backend/logger/logger');

function fileTransports(transports) {
  return transports.filter(t => t instanceof winston.transports.File);
}

describe('Logging centralizado con Winston', () => {
  it('Endpoint de diagnóstico emite los 6 niveles (GET /api/logger/test)', async () => {
    const res = await request(app).get('/api/logger/test');
    expect(res.status).to.equal(200);
    expect(res.body.status).to.equal('success');
    expect(res.body.levelsTested).to.have.members(['debug', 'http', 'info', 'warning', 'error', 'fatal']);
  });

  it('Define niveles personalizados ordenados por severidad', () => {
    expect(levels).to.deep.equal({ fatal: 0, error: 1, warning: 2, info: 3, http: 4, debug: 5 });
  });

  describe('Transports según entorno', () => {
    const logDir = path.join(os.tmpdir(), 'bunker-logs-config-test');

    it('development: consola + error.log (solo errores) + combined.log', () => {
      const transports = buildTransports({ nodeEnv: 'development', logLevel: 'debug', logDir, logToConsole: true });
      expect(transports.some(t => t instanceof winston.transports.Console)).to.equal(true);
      const files = fileTransports(transports);
      expect(files.map(f => f.filename)).to.have.members(['error.log', 'combined.log']);
      expect(files.find(f => f.filename === 'error.log').level).to.equal('error');
    });

    it('production: solo archivos, sin consola', () => {
      const transports = buildTransports({ nodeEnv: 'production', logLevel: 'info', logDir, logToConsole: false });
      expect(transports.some(t => t instanceof winston.transports.Console)).to.equal(false);
      expect(fileTransports(transports)).to.have.lengthOf(2);
    });

    it('test: no escribe archivos', () => {
      const transports = buildTransports({ nodeEnv: 'test', logLevel: 'info', logDir, logToConsole: false });
      expect(fileTransports(transports)).to.have.lengthOf(0);
    });
  });

  describe('Información sensible', () => {
    it('Oculta tokens, contraseñas y credenciales de MongoDB en los mensajes', () => {
      const text = redactString('Bearer eyJhbGciOiJIUzI1NiJ9.eyJpZCI6IjEifQ.abc password=Secreta123 mongodb://admin:clave@mongo:27017/db');
      expect(text).to.not.include('eyJhbGciOiJIUzI1NiJ9');
      expect(text).to.not.include('Secreta123');
      expect(text).to.not.include('admin:clave');
    });

    it('Oculta campos sensibles en objetos de metadatos', () => {
      const out = redactValue({ email: 'a@b.com', password: 'x', nested: { token: 'y', jwtSecret: 'z' } });
      expect(out.email).to.equal('a@b.com');
      expect(out.password).to.equal('[REDACTADO]');
      expect(out.nested.token).to.equal('[REDACTADO]');
      expect(out.nested.jwtSecret).to.equal('[REDACTADO]');
    });
  });

  it('Escribe error.log y combined.log con el contenido correcto (configuración de producción)', async () => {
    const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bunker-logs-'));
    const testLogger = winston.createLogger({
      levels,
      level: 'info',
      transports: buildTransports({ nodeEnv: 'production', logLevel: 'info', logDir, logToConsole: false })
    });

    const finished = new Promise(resolve => testLogger.on('finish', resolve));
    testLogger.info('Pedido BK-12345 creado');
    testLogger.error('Fallo al procesar pago con password=NoDebeVerse');
    testLogger.debug('Detalle de depuración que no corresponde en producción');
    testLogger.end();
    await finished;
    await new Promise(resolve => setTimeout(resolve, 100));

    const errorLog = fs.readFileSync(path.join(logDir, 'error.log'), 'utf8');
    const combinedLog = fs.readFileSync(path.join(logDir, 'combined.log'), 'utf8');

    expect(errorLog).to.include('Fallo al procesar pago');
    expect(errorLog).to.not.include('Pedido BK-12345');
    expect(combinedLog).to.include('Pedido BK-12345').and.include('Fallo al procesar pago');
    expect(combinedLog).to.not.include('Detalle de depuración');
    expect(errorLog + combinedLog).to.not.include('NoDebeVerse');

    // Formato JSON estructurado con timestamp y nivel
    const firstLine = JSON.parse(combinedLog.trim().split('\n')[0]);
    expect(firstLine).to.have.all.keys('level', 'message', 'timestamp');

    fs.rmSync(logDir, { recursive: true, force: true });
  });
});
