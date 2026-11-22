'use strict';

const orderService = require('../services/order.service');

const orderController = {
  async getAll(req, res, next) {
    try {
      const filters = {
        status: req.query.status,
        user: req.query.user,
        paymentMethod: req.query.paymentMethod
      };
      const { page, limit } = req.query;
      const result = await orderService.getAll(filters, { page, limit });
      const items = Array.isArray(result) ? result : result.results;
      const pagination = Array.isArray(result)
        ? { page: 1, limit: items.length, total: items.length, totalPages: 1, hasNextPage: false, hasPrevPage: false, results: items.length }
        : {
            page: result.page,
            limit: result.limit,
            total: result.total,
            totalPages: result.totalPages,
            hasNextPage: result.hasNextPage,
            hasPrevPage: result.hasPrevPage,
            results: items.length
          };

      res.status(200).json({
        status: 'success',
        count: items.length,
        data: items,
        page: pagination.page,
        limit: pagination.limit,
        total: pagination.total,
        totalPages: pagination.totalPages,
        hasNextPage: pagination.hasNextPage,
        hasPrevPage: pagination.hasPrevPage,
        pagination
      });
    } catch (error) {
      next(error);
    }
  },

  async getById(req, res, next) {
    try {
      const order = await orderService.getById(req.params.id);
      res.status(200).json({
        status: 'success',
        data: order
      });
    } catch (error) {
      next(error);
    }
  },

  async getByCode(req, res, next) {
    try {
      const order = await orderService.getByCode(req.params.code);
      res.status(200).json({
        status: 'success',
        data: order
      });
    } catch (error) {
      next(error);
    }
  },

  async getMyOrders(req, res, next) {
    try {
      const orders = await orderService.getByUser(req.user._id);
      res.status(200).json({
        status: 'success',
        count: orders.length,
        data: orders
      });
    } catch (error) {
      next(error);
    }
  },

  async create(req, res, next) {
    try {
      const orderData = {
        ...req.body,
        user: req.user ? req.user._id : req.body.user || null
      };

      const order = await orderService.create(orderData);
      res.status(201).json({
        status: 'success',
        message: 'Pedido creado exitosamente',
        data: order
      });
    } catch (error) {
      next(error);
    }
  },

  async updateStatus(req, res, next) {
    try {
      const { status } = req.body;
      const order = await orderService.updateStatus(req.params.id, status);
      res.status(200).json({
        status: 'success',
        message: 'Estado del pedido actualizado exitosamente',
        data: order
      });
    } catch (error) {
      next(error);
    }
  },

  // Cargar comprobante de pago/transferencia del pedido (Módulo 7)
  async uploadReceipt(req, res, next) {
    try {
      const { id } = req.params;
      const { documentType } = req.body;
      const result = await orderService.uploadReceipt(id, req.file, documentType);
      res.status(200).json({
        status: 'success',
        message: 'Comprobante subido y asociado correctamente al pedido',
        data: result
      });
    } catch (error) {
      next(error);
    }
  },

  // Listar comprobantes de un pedido
  async getReceipts(req, res, next) {
    try {
      const { id } = req.params;
      const receipts = await orderService.getReceipts(id);
      res.status(200).json({
        status: 'success',
        count: receipts.length,
        data: receipts
      });
    } catch (error) {
      next(error);
    }
  }
};

module.exports = orderController;
