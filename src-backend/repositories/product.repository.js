'use strict';

const Product = require('../models/product.model');
const { PRODUCT_STATUS, PAGINATION } = require('../constants');
const { parsePagination, buildPage, escapeRegex } = require('../utils/pagination');

const SORT_MAP = {
  'price-asc': { price: 1 },
  'price-desc': { price: -1 },
  'name-asc': { name: 1 },
  'name-desc': { name: -1 },
  rating: { rating: -1 },
  bestseller: { bestseller: -1, createdAt: -1 },
  newest: { createdAt: -1 }
};

function buildCatalogQuery(filters = {}) {
  const query = {};
  if (filters.status) query.status = filters.status;
  if (filters.excludeInactive) query.status = { $ne: PRODUCT_STATUS.INACTIVE };
  if (filters.brand) query.brand = new RegExp(`^${escapeRegex(filters.brand)}$`, 'i');
  if (filters.gender) query.gender = filters.gender;
  if (filters.category) query.category = filters.category;
  if (filters.featured) query.featured = true;
  if (filters.bestseller) query.bestseller = true;
  if (filters.newArrival) query.newArrival = true;
  if (filters.hasDiscount) query.discount = { $gt: 0 };
  if (filters.inStock) query.stock = { $gt: 0 };
  if (filters.search) {
    const q = new RegExp(escapeRegex(String(filters.search).slice(0, 100)), 'i');
    query.$or = [
      { name: q }, { brand: q }, { brandName: q }, { tags: q },
      { shortDescription: q }, { fragranceFamily: q }
    ];
  }
  if (filters.priceMin !== undefined || filters.priceMax !== undefined) {
    query.price = {};
    if (filters.priceMin !== undefined) query.price.$gte = Number(filters.priceMin);
    if (filters.priceMax !== undefined) query.price.$lte = Number(filters.priceMax);
  }
  return query;
}

const productRepository = {
  // Catálogo (sin costPrice) siempre paginado
  async findAll(filters = {}, pagination = {}) {
    const query = buildCatalogQuery(filters);
    const sort = SORT_MAP[filters.sortBy] || { featured: -1, createdAt: -1 };
    const pageInfo = parsePagination(pagination, PAGINATION.PRODUCTS_DEFAULT_LIMIT);

    const [total, results] = await Promise.all([
      Product.countDocuments(query),
      Product.find(query).sort(sort).skip(pageInfo.skip).limit(pageInfo.limit)
    ]);
    return buildPage(results, total, pageInfo);
  },

  // Listado del panel (incluye costPrice e inactivos) siempre paginado
  async findAllAdmin(filters = {}, pagination = {}) {
    const query = buildCatalogQuery(filters);
    const pageInfo = parsePagination(pagination, PAGINATION.PRODUCTS_DEFAULT_LIMIT);

    const [total, results] = await Promise.all([
      Product.countDocuments(query),
      Product.find(query).sort({ createdAt: -1 }).select('+costPrice').skip(pageInfo.skip).limit(pageInfo.limit)
    ]);
    return buildPage(results, total, pageInfo);
  },

  // Productos vendibles (con stock) para generar pedidos de prueba
  async findSellable(limit = 50) {
    return Product.find({ status: PRODUCT_STATUS.AVAILABLE, stock: { $gt: 0 } })
      .sort({ createdAt: -1 })
      .limit(Math.min(limit, PAGINATION.MAX_LIMIT));
  },

  async findById(id) {
    return Product.findById(id);
  },

  async findByIdAdmin(id) {
    return Product.findById(id).select('+costPrice');
  },

  async findBySlug(slug) {
    return Product.findOne({ slug: String(slug).toLowerCase() });
  },

  async create(data) {
    const product = new Product(data);
    return product.save();
  },

  async updateById(id, data) {
    return Product.findByIdAndUpdate(id, data, { returnDocument: 'after', runValidators: true });
  },

  async deleteById(id) {
    return Product.findByIdAndDelete(id);
  },

  // Ajuste manual de stock desde el panel. No reactiva productos inactivos.
  async updateStock(id, newStock) {
    const product = await Product.findById(id);
    if (!product) return null;
    product.stock = newStock;
    if (product.status !== PRODUCT_STATUS.INACTIVE) {
      product.status = newStock <= 0 ? PRODUCT_STATUS.OUT_OF_STOCK : PRODUCT_STATUS.AVAILABLE;
    }
    return product.save();
  },

  // Descuenta stock en una sola operación; null si no alcanza o está inactivo
  async reserveStock(id, qty) {
    const product = await Product.findOneAndUpdate(
      { _id: id, stock: { $gte: qty }, status: { $ne: PRODUCT_STATUS.INACTIVE } },
      { $inc: { stock: -qty } },
      { returnDocument: 'after' }
    );
    if (product && product.stock <= 0 && product.status === PRODUCT_STATUS.AVAILABLE) {
      await Product.updateOne(
        { _id: id, stock: { $lte: 0 }, status: PRODUCT_STATUS.AVAILABLE },
        { status: PRODUCT_STATUS.OUT_OF_STOCK }
      );
      product.status = PRODUCT_STATUS.OUT_OF_STOCK;
    }
    return product;
  },

  // Devuelve stock (cancelaciones o reversión de una reserva parcial)
  async releaseStock(id, qty) {
    const product = await Product.findByIdAndUpdate(
      id,
      { $inc: { stock: qty } },
      { returnDocument: 'after' }
    );
    if (product && product.stock > 0 && product.status === PRODUCT_STATUS.OUT_OF_STOCK) {
      await Product.updateOne({ _id: id, status: PRODUCT_STATUS.OUT_OF_STOCK }, { status: PRODUCT_STATUS.AVAILABLE });
      product.status = PRODUCT_STATUS.AVAILABLE;
    }
    return product;
  },

  async count() {
    return Product.countDocuments();
  }
};

module.exports = productRepository;
