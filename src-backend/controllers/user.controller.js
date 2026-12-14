'use strict';

const userService = require('../services/user.service');
const { paginatedResponse } = require('../utils/pagination');

const userController = {
  async register(req, res, next) {
    try {
      const result = await userService.register(req.body);
      res.status(201).json({ status: 'success', message: 'Usuario registrado exitosamente', data: result });
    } catch (error) {
      next(error);
    }
  },

  async login(req, res, next) {
    try {
      const { email, password } = req.body || {};
      const result = await userService.login(email, password);
      res.status(200).json({ status: 'success', message: 'Inicio de sesión exitoso', data: result });
    } catch (error) {
      next(error);
    }
  },

  getCurrentUser(req, res) {
    res.status(200).json({ status: 'success', data: req.user });
  },

  async getAll(req, res, next) {
    try {
      const { role, status, search, page, limit } = req.query;
      const result = await userService.getAll({ role, status, search }, { page, limit });
      res.status(200).json(paginatedResponse(result));
    } catch (error) {
      next(error);
    }
  },

  async getById(req, res, next) {
    try {
      const user = await userService.getById(req.params.id, req.user);
      res.status(200).json({ status: 'success', data: user });
    } catch (error) {
      next(error);
    }
  },

  async update(req, res, next) {
    try {
      const user = await userService.update(req.params.id, req.body, req.user);
      res.status(200).json({ status: 'success', message: 'Usuario actualizado correctamente', data: user });
    } catch (error) {
      next(error);
    }
  },

  async remove(req, res, next) {
    try {
      const user = await userService.remove(req.params.id);
      res.status(200).json({ status: 'success', message: 'Usuario eliminado correctamente', data: user });
    } catch (error) {
      next(error);
    }
  },

  async getCouriers(req, res, next) {
    try {
      const couriers = await userService.getCouriers();
      res.status(200).json({ status: 'success', count: couriers.length, data: couriers });
    } catch (error) {
      next(error);
    }
  },

  async uploadDocument(req, res, next) {
    try {
      const result = await userService.uploadDocument(req.params.id, req.file, req.body.documentType, req.user);
      res.status(200).json({ status: 'success', message: 'Documento subido y asociado correctamente al usuario', data: result });
    } catch (error) {
      next(error);
    }
  },

  async getDocuments(req, res, next) {
    try {
      const documents = await userService.getDocuments(req.params.id, req.user);
      res.status(200).json({ status: 'success', count: documents.length, data: documents });
    } catch (error) {
      next(error);
    }
  }
};

module.exports = userController;
