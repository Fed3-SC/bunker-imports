'use strict';

const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const swaggerUi = require('swagger-ui-express');

const config = require('./config/env.config');
const routes = require('./routes');
const swaggerSpec = require('./config/swagger.js');
const requestLogger = require('./middlewares/request-logger.middleware');
const { apiLimiter } = require('./middlewares/rate-limit.middleware');
const errorHandler = require('./middlewares/error.middleware');
const notFoundHandler = require('./middlewares/not-found.middleware');

const app = express();

app.disable('x-powered-by');
if (config.trustProxy) {
  app.set('trust proxy', config.trustProxy);
}

// Seguridad, CORS y compresión
app.use(helmet({
  contentSecurityPolicy: false, // la tienda usa Google Fonts y scripts inline propios
  crossOriginEmbedderPolicy: false
}));

app.use(cors({
  origin: config.corsOrigin,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(compression());
app.use(requestLogger);

// Parsers con límite de tamaño (los archivos van por Multer)
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));

// Swagger
app.get('/api/docs.json', (req, res) => res.json(swaggerSpec));
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customSiteTitle: 'BUNKER IMPORTS API — Documentación'
}));

// API
app.use('/api', apiLimiter, routes);

// Solo la tienda y el panel; la raíz del proyecto no se publica
const projectRoot = config.projectRoot;
const staticOptions = { maxAge: config.isProduction ? '1d' : 0, dotfiles: 'ignore' };
const sendIndex = (req, res) => res.sendFile(path.join(projectRoot, 'index.html'));

app.get(['/', '/index.html'], sendIndex);
app.use('/src', express.static(path.join(projectRoot, 'src'), staticOptions));
app.use('/admin', express.static(path.join(projectRoot, 'admin'), staticOptions));

// uploads/ no es público: los archivos se consultan por la API con permisos

// Rutas inexistentes y middleware global de errores
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
