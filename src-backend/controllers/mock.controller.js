'use strict';

const mockService = require('../services/mock.service');

function listResponse(res, data) {
  res.status(200).json({ status: 'success', count: data.length, data });
}

const mockController = {
  getUsers(req, res, next) {
    try {
      listResponse(res, mockService.generateUsers(req.query.qty ?? 5));
    } catch (error) {
      next(error);
    }
  },

  getCouriers(req, res, next) {
    try {
      listResponse(res, mockService.generateCouriers(req.query.qty ?? 5));
    } catch (error) {
      next(error);
    }
  },

  getProducts(req, res, next) {
    try {
      listResponse(res, mockService.generateProducts(req.query.qty ?? 5));
    } catch (error) {
      next(error);
    }
  },

  async getOrders(req, res, next) {
    try {
      listResponse(res, await mockService.generateOrders(req.query.qty ?? 5));
    } catch (error) {
      next(error);
    }
  },

  getDeliveries(req, res, next) {
    try {
      listResponse(res, mockService.generateDeliveries(req.query.qty ?? 5));
    } catch (error) {
      next(error);
    }
  },

  async seed(req, res, next) {
    try {
      const body = req.body || {};
      const params = {
        users: body.users ?? req.query.users ?? 5,
        couriers: body.couriers ?? req.query.couriers ?? 2,
        products: body.products ?? req.query.products ?? 0,
        orders: body.orders ?? req.query.orders ?? 5,
        deliveries: body.deliveries ?? req.query.deliveries ?? 3
      };
      const result = await mockService.seed(params);
      res.status(201).json({ status: 'success', ...result });
    } catch (error) {
      next(error);
    }
  }
};

module.exports = mockController;
