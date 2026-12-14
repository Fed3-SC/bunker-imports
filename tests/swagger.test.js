'use strict';

const request = require('supertest');
const { expect } = require('chai');
const app = require('../src-backend/app');
const { ROUTE_MODULES } = require('../src-backend/routes');

// Lista "MÉTODO /api/ruta/{param}" a partir de los routers reales de Express
function expressRoutes() {
  const routes = [];
  for (const { prefix, router } of ROUTE_MODULES) {
    for (const layer of router.stack) {
      if (!layer.route) continue;
      const subPath = layer.route.path === '/' ? '' : layer.route.path;
      const fullPath = `/api${prefix}${subPath}`.replace(/:(\w+)/g, '{$1}');
      for (const method of Object.keys(layer.route.methods)) {
        routes.push(`${method.toUpperCase()} ${fullPath}`);
      }
    }
  }
  return routes.sort();
}

describe('Swagger', () => {
  let spec;

  before(async () => {
    const res = await request(app).get('/api/docs.json');
    expect(res.status).to.equal(200);
    spec = res.body;
  });

  it('La interfaz está disponible en /api/docs', async () => {
    const res = await request(app).get('/api/docs/');
    expect(res.status).to.equal(200);
    expect(res.text).to.include('swagger-ui');
  });

  it('Es una especificación OpenAPI 3 con los schemas principales', () => {
    expect(spec.openapi).to.match(/^3\./);
    expect(spec.components.schemas).to.include.keys(
      'User', 'Product', 'Order', 'Delivery', 'DocumentMetadata',
      'ErrorResponse', 'SuccessResponse', 'PaginatedResponse', 'HealthResponse'
    );
    expect(spec.components.securitySchemes.BearerAuth.scheme).to.equal('bearer');
  });

  it('Documenta exactamente las rutas reales del backend (ni más ni menos)', () => {
    const documented = [];
    for (const [path, ops] of Object.entries(spec.paths)) {
      for (const method of Object.keys(ops)) documented.push(`${method.toUpperCase()} ${path}`);
    }
    documented.sort();
    const real = expressRoutes();

    const missing = real.filter(r => !documented.includes(r));
    const invented = documented.filter(d => !real.includes(d));
    expect(missing, 'rutas sin documentar').to.deep.equal([]);
    expect(invented, 'rutas documentadas que no existen').to.deep.equal([]);
  });

  it('Cada operación tiene descripción y respuestas de éxito y error', () => {
    for (const [path, ops] of Object.entries(spec.paths)) {
      for (const [method, op] of Object.entries(ops)) {
        expect(op.summary, `${method} ${path}`).to.be.a('string').and.not.empty;
        const codes = Object.keys(op.responses);
        expect(codes.some(c => c.startsWith('2')), `${method} ${path} sin 2xx`).to.equal(true);
        if (path !== '/api/health') {
          expect(codes.some(c => /^[45]/.test(c)), `${method} ${path} sin errores`).to.equal(true);
        }
      }
    }
  });

  it('Las cargas de archivos usan multipart/form-data', () => {
    for (const path of ['/api/users/{id}/documents', '/api/orders/{id}/receipt', '/api/deliveries/{id}/receipt']) {
      expect(spec.paths[path].post.requestBody.content).to.have.property('multipart/form-data');
    }
  });

  it('Las rutas protegidas declaran autenticación Bearer', () => {
    expect(spec.paths['/api/orders'].get.security).to.deep.equal([{ BearerAuth: [] }]);
    expect(spec.paths['/api/products/{id}'].put.security).to.deep.equal([{ BearerAuth: [] }]);
    expect(spec.paths['/api/products'].get.security).to.equal(undefined);
  });
});
