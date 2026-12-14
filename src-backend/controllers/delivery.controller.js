'use strict';

const deliveryService = require('../services/delivery.service');
const { paginatedResponse } = require('../utils/pagination');

const deliveryController = {
  async getAll(req, res, next) {
    try {
      const { status, courier, shippingMethod, page, limit } = req.query;
      const result = await deliveryService.getAll({ status, courier, shippingMethod }, { page, limit }, req.user);
      res.status(200).json(paginatedResponse(result));
    } catch (error) {
      next(error);
    }
  },

  async getById(req, res, next) {
    try {
      const delivery = await deliveryService.getById(req.params.id, req.user);
      res.status(200).json({ status: 'success', data: delivery });
    } catch (error) {
      next(error);
    }
  },

  async getByOrderId(req, res, next) {
    try {
      const delivery = await deliveryService.getByOrderId(req.params.orderId, req.user);
      res.status(200).json({ status: 'success', data: delivery });
    } catch (error) {
      next(error);
    }
  },

  async create(req, res, next) {
    try {
      const delivery = await deliveryService.create(req.body);
      res.status(201).json({ status: 'success', message: 'Entrega registrada exitosamente', data: delivery });
    } catch (error) {
      next(error);
    }
  },

  async assignCourier(req, res, next) {
    try {
      const delivery = await deliveryService.assignCourier(req.params.id, req.body && req.body.courierId);
      res.status(200).json({ status: 'success', message: 'Repartidor asignado exitosamente', data: delivery });
    } catch (error) {
      next(error);
    }
  },

  async updateStatus(req, res, next) {
    try {
      const delivery = await deliveryService.updateStatus(req.params.id, req.body && req.body.status, req.user);
      res.status(200).json({ status: 'success', message: 'Estado de la entrega actualizado', data: delivery });
    } catch (error) {
      next(error);
    }
  },

  async uploadReceipt(req, res, next) {
    try {
      const result = await deliveryService.uploadReceipt(req.params.id, req.file, req.body.documentType, req.user);
      res.status(200).json({ status: 'success', message: 'Comprobante de entrega registrado exitosamente', data: result });
    } catch (error) {
      next(error);
    }
  },

  async getReceipts(req, res, next) {
    try {
      const receipts = await deliveryService.getReceipts(req.params.id, req.user);
      res.status(200).json({ status: 'success', count: receipts.length, data: receipts });
    } catch (error) {
      next(error);
    }
  }
};

module.exports = deliveryController;
