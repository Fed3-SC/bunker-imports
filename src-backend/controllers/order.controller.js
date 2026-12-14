'use strict';

const orderService = require('../services/order.service');
const { paginatedResponse } = require('../utils/pagination');

const orderController = {
  async getAll(req, res, next) {
    try {
      const { status, user, paymentMethod, page, limit } = req.query;
      const result = await orderService.getAll({ status, user, paymentMethod }, { page, limit });
      res.status(200).json(paginatedResponse(result));
    } catch (error) {
      next(error);
    }
  },

  async getById(req, res, next) {
    try {
      const order = await orderService.getById(req.params.id, req.user);
      res.status(200).json({ status: 'success', data: order });
    } catch (error) {
      next(error);
    }
  },

  // Seguimiento del pedido por código (público con datos limitados)
  async getByCode(req, res, next) {
    try {
      const order = await orderService.getByCode(req.params.code, req.user);
      res.status(200).json({ status: 'success', data: order });
    } catch (error) {
      next(error);
    }
  },

  async getMyOrders(req, res, next) {
    try {
      const { page, limit } = req.query;
      const result = await orderService.getByUser(req.user._id, { page, limit });
      res.status(200).json(paginatedResponse(result));
    } catch (error) {
      next(error);
    }
  },

  async create(req, res, next) {
    try {
      // El dueño del pedido sale del token, nunca del body
      const order = await orderService.create(req.body || {}, req.user || null);
      res.status(201).json({ status: 'success', message: 'Pedido creado exitosamente', data: order });
    } catch (error) {
      next(error);
    }
  },

  async updateStatus(req, res, next) {
    try {
      const order = await orderService.updateStatus(req.params.id, req.body && req.body.status);
      res.status(200).json({ status: 'success', message: 'Estado del pedido actualizado exitosamente', data: order });
    } catch (error) {
      next(error);
    }
  },

  async uploadReceipt(req, res, next) {
    try {
      const result = await orderService.uploadReceipt(req.params.id, req.file, req.body.documentType, req.user || null);
      res.status(200).json({ status: 'success', message: 'Comprobante subido y asociado correctamente al pedido', data: result });
    } catch (error) {
      next(error);
    }
  },

  async getReceipts(req, res, next) {
    try {
      const receipts = await orderService.getReceipts(req.params.id, req.user);
      res.status(200).json({ status: 'success', count: receipts.length, data: receipts });
    } catch (error) {
      next(error);
    }
  }
};

module.exports = orderController;
