'use strict';

const productService = require('../services/product.service');
const { paginatedResponse } = require('../utils/pagination');

function toNumber(value) {
  if (value === undefined || value === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

// Filtros admitidos por el catálogo (alineados con el repository)
function catalogFilters(query) {
  return {
    search: query.search,
    brand: query.brand,
    category: query.category,
    gender: query.gender,
    featured: query.featured === 'true',
    bestseller: query.bestseller === 'true',
    newArrival: query.newArrival === 'true',
    hasDiscount: query.hasDiscount === 'true',
    inStock: query.inStock === 'true',
    priceMin: toNumber(query.minPrice),
    priceMax: toNumber(query.maxPrice),
    sortBy: query.sort
  };
}

const productController = {
  async getAll(req, res, next) {
    try {
      const { page, limit } = req.query;
      const result = await productService.getAll(catalogFilters(req.query), { page, limit });
      res.status(200).json(paginatedResponse(result));
    } catch (error) {
      next(error);
    }
  },

  async getAllAdmin(req, res, next) {
    try {
      const { page, limit, status } = req.query;
      const filters = { ...catalogFilters(req.query), status };
      const result = await productService.getAllAdmin(filters, { page, limit });
      res.status(200).json(paginatedResponse(result));
    } catch (error) {
      next(error);
    }
  },

  async getById(req, res, next) {
    try {
      const product = await productService.getById(req.params.id);
      res.status(200).json({ status: 'success', data: product });
    } catch (error) {
      next(error);
    }
  },

  async getBySlug(req, res, next) {
    try {
      const product = await productService.getBySlug(req.params.slug);
      res.status(200).json({ status: 'success', data: product });
    } catch (error) {
      next(error);
    }
  },

  async create(req, res, next) {
    try {
      const product = await productService.create(req.body || {});
      res.status(201).json({ status: 'success', message: 'Producto creado exitosamente', data: product });
    } catch (error) {
      next(error);
    }
  },

  async update(req, res, next) {
    try {
      const product = await productService.update(req.params.id, req.body || {});
      res.status(200).json({ status: 'success', message: 'Producto actualizado exitosamente', data: product });
    } catch (error) {
      next(error);
    }
  },

  async remove(req, res, next) {
    try {
      const product = await productService.remove(req.params.id);
      res.status(200).json({ status: 'success', message: 'Producto eliminado exitosamente', data: product });
    } catch (error) {
      next(error);
    }
  },

  async updateStock(req, res, next) {
    try {
      const { stock, reason } = req.body || {};
      const product = await productService.updateStock(req.params.id, stock, reason);
      res.status(200).json({ status: 'success', message: 'Stock actualizado exitosamente', data: product });
    } catch (error) {
      next(error);
    }
  }
};

module.exports = productController;
