'use strict';

// Se carga antes que la app (.mocharc.js): modo test y uploads en una carpeta temporal
const os = require('os');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.UPLOADS_DIR = path.join(os.tmpdir(), `bunker-imports-test-uploads-${process.pid}`);
