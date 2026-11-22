'use strict';

const Product = require('../models/product.model');

const productRepository = {
  // Obtener todos (sin costPrice) con soporte de paginación
  async findAll(filters = {}, pagination = {}) {
    const query = {};
    if (filters.status) query.status = filters.status;
    if (filters.brand) query.brand = filters.brand;
    if (filters.gender) query.gender = filters.gender;
    if (filters.category) query.category = filters.category;
    if (filters.featured) query.featured = true;
    if (filters.bestseller) query.bestseller = true;
    if (filters.newArrival) query.newArrival = true;
    if (filters.hasDiscount) query.discount = { $gt: 0 };
    if (filters.search) {
      const q = new RegExp(filters.search, 'i');
      query.$or = [
        { name: q }, { brandName: q }, { tags: q },
        { shortDescription: q }, { fragranceFamily: q }
      ];
    }
    if (filters.priceMin || filters.priceMax) {
      query.price = {};
      if (filters.priceMin) query.price.$gte = Number(filters.priceMin);
      if (filters.priceMax) query.price.$lte = Number(filters.priceMax);
    }

    const sortMap = {
      'price-asc': { price: 1 },
      'price-desc': { price: -1 },
      'name-asc': { name: 1 },
      'name-desc': { name: -1 },
      'rating': { rating: -1 },
      'bestseller': { bestseller: -1 }
    };
    const sort = sortMap[filters.sortBy] || { featured: -1, createdAt: -1 };

    const total = await Product.countDocuments(query);
    const page = Math.max(1, parseInt(pagination.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(pagination.limit, 10) || 50));
    const skip = (page - 1) * limit;
    const totalPages = Math.ceil(total / limit) || 1;

    let mongoQuery = Product.find(query).sort(sort);
    if (pagination.page || pagination.limit) {
      const results = await mongoQuery.skip(skip).limit(limit);
      return {
        results,
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1
      };
    }

    const results = await mongoQuery;
    return results;
  },

  // Obtener todos para admin (incluye costPrice y inactivos)
  async findAllAdmin(filters = {}, pagination = {}) {
    const total = await Product.countDocuments();
    const page = Math.max(1, parseInt(pagination.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(pagination.limit, 10) || 50));
    const skip = (page - 1) * limit;
    const totalPages = Math.ceil(total / limit) || 1;

    let mongoQuery = Product.find().sort({ createdAt: -1 }).select('+costPrice');
    if (pagination.page || pagination.limit) {
      const results = await mongoQuery.skip(skip).limit(limit);
      return {
        results,
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1
      };
    }

    const results = await mongoQuery;
    return results;
  },

  async findById(id) {
    return Product.findById(id);
  },

  async findByIdAdmin(id) {
    return Product.findById(id).select('+costPrice');
  },

  async findBySlug(slug) {
    return Product.findOne({ slug: slug.toLowerCase() });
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

  // Actualizar stock directamente (operación atómica)
  async updateStock(id, newStock) {
    const status = newStock <= 0 ? 'soldout' : 'active';
    return Product.findByIdAndUpdate(
      id,
      { stock: newStock, status },
      { returnDocument: 'after' }
    );
  },

  // Decrementar stock de varios productos (usado al crear pedido)
  async decrementStocks(items) {
    const promises = items.map(item =>
      Product.findByIdAndUpdate(
        item.product,
        { $inc: { stock: -item.qty } },
        { returnDocument: 'after' }
      ).then(product => {
        if (product && product.stock <= 0) {
          product.status = 'soldout';
          return product.save();
        }
        return product;
      })
    );
    return Promise.all(promises);
  },

  // Incrementar stock (para devoluciones por cancelación)
  async incrementStocks(items) {
    const promises = items.map(item =>
      Product.findByIdAndUpdate(
        item.product,
        { $inc: { stock: item.qty } },
        { returnDocument: 'after' }
      ).then(product => {
        if (product && product.stock > 0 && product.status === 'soldout') {
          product.status = 'active';
          return product.save();
        }
        return product;
      })
    );
    return Promise.all(promises);
  },

  async count() {
    return Product.countDocuments();
  }
};

module.exports = productRepository;
