'use strict';

const deliveryService = require('../services/delivery.service');

const deliveryController = {
  async getAll(req, res, next) {
    try {
      const filters = {
        status: req.query.status,
        courier: req.query.courier,
        shippingMethod: req.query.shippingMethod
      };
      const { page, limit } = req.query;
      const result = await deliveryService.getAll(filters, { page, limit });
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
      const delivery = await deliveryService.getById(req.params.id);
      res.status(200).json({
        status: 'success',
        data: delivery
      });
    } catch (error) {
      next(error);
    }
  },

  async getByOrderId(req, res, next) {
    try {
      const delivery = await deliveryService.getByOrderId(req.params.orderId);
      res.status(200).json({
        status: 'success',
        data: delivery
      });
    } catch (error) {
      next(error);
    }
  },

  async create(req, res, next) {
    try {
      const delivery = await deliveryService.create(req.body);
      res.status(201).json({
        status: 'success',
        message: 'Entrega registrada exitosamente',
        data: delivery
      });
    } catch (error) {
      next(error);
    }
  },

  async assignCourier(req, res, next) {
    try {
      const { courierId } = req.body;
      const delivery = await deliveryService.assignCourier(req.params.id, courierId);
      res.status(200).json({
        status: 'success',
        message: 'Repartidor asignado exitosamente',
        data: delivery
      });
    } catch (error) {
      next(error);
    }
  },

  async updateStatus(req, res, next) {
    try {
      const { status } = req.body;
      const delivery = await deliveryService.updateStatus(req.params.id, status);
      res.status(200).json({
        status: 'success',
        message: 'Estado de la entrega actualizado',
        data: delivery
      });
    } catch (error) {
      next(error);
    }
  },

  // Cargar comprobante de entrega o remito firmado (Módulo 7)
  async uploadReceipt(req, res, next) {
    try {
      const { id } = req.params;
      const { documentType } = req.body;
      const result = await deliveryService.uploadReceipt(id, req.file, documentType);
      res.status(200).json({
        status: 'success',
        message: 'Comprobante de entrega registrado exitosamente',
        data: result
      });
    } catch (error) {
      next(error);
    }
  },

  // Listar comprobantes de una entrega
  async getReceipts(req, res, next) {
    try {
      const { id } = req.params;
      const receipts = await deliveryService.getReceipts(id);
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

module.exports = deliveryController;
