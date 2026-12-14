'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const config = require('../config/env.config');
const Product = require('../models/product.model');
const User = require('../models/user.model');
const { ROLES, USER_STATUS, PRODUCT_STATUS, GENDERS, FRAGRANCE_FAMILIES } = require('../constants');
const logger = require('../logger/logger');

const DATA_JS_PATH = path.join(config.projectRoot, 'src', 'js', 'data.js');

// Lee el catálogo original de la tienda (src/js/data.js) en un sandbox
function loadStoreCatalog() {
  if (!fs.existsSync(DATA_JS_PATH)) return [];
  const sandbox = {
    window: { location: { pathname: '/' } },
    document: { dispatchEvent: () => {} },
    localStorage: { getItem: () => null, setItem: () => {} },
    console: { log: () => {}, error: () => {}, warn: () => {} }
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(DATA_JS_PATH, 'utf8'), sandbox);
  return (sandbox.window.BunkerData && sandbox.window.BunkerData.PRODUCTS) || [];
}

function toProductPayload(p) {
  const stock = Number.isFinite(Number(p.stock)) ? Number(p.stock) : 10;
  return {
    name: p.name,
    sku: (p.sku || `BK-${String(p.id).toUpperCase()}`).toUpperCase(),
    slug: p.slug || p.id,
    brand: p.brandName || p.brand || 'Bunker Imports',
    brandName: p.brandName || p.brand || 'Bunker Imports',
    category: Array.isArray(p.category) ? p.category : [p.category || 'arabes'],
    gender: Object.values(GENDERS).includes(p.gender) ? p.gender : GENDERS.UNISEX,
    type: p.type || 'Eau de Parfum',
    concentration: p.concentration || 'EDP',
    price: Number(p.price) || 80000,
    compareAtPrice: Number(p.compareAtPrice) || null,
    costPrice: Number(p.costPrice) || 45000,
    stock,
    minStock: Number(p.minStock) || 3,
    status: p.status === 'inactive' ? PRODUCT_STATUS.INACTIVE : (stock > 0 ? PRODUCT_STATUS.AVAILABLE : PRODUCT_STATUS.OUT_OF_STOCK),
    sizes: p.sizes || ['100ml'],
    imageFile: p.imageFile || 'cat-arabes.jpg',
    shortDescription: p.shortDescription || '',
    description: p.description || '',
    fragranceFamily: FRAGRANCE_FAMILIES.includes(p.fragranceFamily) ? p.fragranceFamily : '',
    notes: p.notes || { top: [], heart: [], base: [] },
    occasion: p.occasion || [],
    longevity: p.longevity || 'Alta (8-10 hs)',
    sillage: p.sillage || 'Moderada',
    batchCodeVerifiable: p.batchCodeVerifiable !== false,
    featured: Boolean(p.featured),
    bestseller: Boolean(p.bestseller),
    newArrival: Boolean(p.newArrival),
    discount: Number(p.discount) || 0,
    tags: p.tags || []
  };
}

async function ensureUser(data) {
  const existing = await User.findOne({ email: data.email });
  if (existing) return { user: existing, created: false };
  return { user: await User.create(data), created: true };
}

// Se puede correr varias veces: actualiza por SKU y no duplica usuarios
async function runSeed({ includeDemoUsers = !config.isProduction } = {}) {
  logger.info('Inicializando catálogo base de BUNKER IMPORTS...');

  if (includeDemoUsers) {
    const admin = await ensureUser({
      name: 'Admin', lastName: 'Bunker', email: config.admin.email,
      password: config.admin.password || 'Admin123!',
      role: ROLES.ADMIN, status: USER_STATUS.ACTIVE, phone: '+54 11 5555-4321',
      address: { street: 'Av. Libertador 4850', city: 'CABA', province: 'Buenos Aires', postalCode: '1425' }
    });
    if (admin.created) logger.info(`Administrador de demostración creado: ${config.admin.email}`);

    const courier = await ensureUser({
      name: 'Carlos', lastName: 'Méndez', email: 'courier@bunkerimports.com', password: 'Courier123!',
      role: ROLES.COURIER, status: USER_STATUS.ACTIVE, phone: '+54 11 6666-7777',
      address: { street: 'Av. Corrientes 2450', city: 'CABA', province: 'Buenos Aires', postalCode: '1046' }
    });
    if (courier.created) logger.info('Repartidor de demostración creado: courier@bunkerimports.com');
  }

  const catalog = loadStoreCatalog();
  let inserted = 0;
  let updated = 0;
  for (const p of catalog) {
    const payload = toProductPayload(p);
    const result = await Product.updateOne({ sku: payload.sku }, payload, { upsert: true, runValidators: true });
    if (result.upsertedCount) inserted++; else updated++;
  }

  logger.info(`Catálogo verificado: ${inserted} productos nuevos, ${updated} actualizados.`);
  return { inserted, updated };
}

module.exports = runSeed;
