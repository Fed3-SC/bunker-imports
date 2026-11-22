'use strict';

const userService = require('../services/user.service');

const userController = {
  async register(req, res, next) {
    try {
      const result = await userService.register(req.body);
      res.status(201).json({
        status: 'success',
        message: 'Usuario registrado exitosamente',
        data: result
      });
    } catch (error) {
      next(error);
    }
  },

  async login(req, res, next) {
    try {
      const { email, password } = req.body;
      const result = await userService.login(email, password);
      res.status(200).json({
        status: 'success',
        message: 'Inicio de sesión exitoso',
        data: result
      });
    } catch (error) {
      next(error);
    }
  },

  async getCurrentUser(req, res, next) {
    try {
      res.status(200).json({
        status: 'success',
        data: req.user
      });
    } catch (error) {
      next(error);
    }
  },

  async getAll(req, res, next) {
    try {
      const { role, status, search, page, limit } = req.query;
      const result = await userService.getAll({ role, status, search }, { page, limit });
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
      const user = await userService.getById(req.params.id);
      res.status(200).json({
        status: 'success',
        data: user
      });
    } catch (error) {
      next(error);
    }
  },

  async update(req, res, next) {
    try {
      const user = await userService.update(req.params.id, req.body);
      res.status(200).json({
        status: 'success',
        message: 'Usuario actualizado correctamente',
        data: user
      });
    } catch (error) {
      next(error);
    }
  },

  async remove(req, res, next) {
    try {
      const user = await userService.remove(req.params.id);
      res.status(200).json({
        status: 'success',
        message: 'Usuario eliminado correctamente',
        data: user
      });
    } catch (error) {
      next(error);
    }
  },

  async getCouriers(req, res, next) {
    try {
      const couriers = await userService.getCouriers();
      res.status(200).json({
        status: 'success',
        count: couriers.length,
        data: couriers
      });
    } catch (error) {
      next(error);
    }
  },

  // Carga de documento de usuario (Módulo 7)
  async uploadDocument(req, res, next) {
    try {
      const { id } = req.params;
      const { documentType } = req.body;
      const result = await userService.uploadDocument(id, req.file, documentType);
      res.status(200).json({
        status: 'success',
        message: 'Documento subido y asociado correctamente al usuario',
        data: result
      });
    } catch (error) {
      next(error);
    }
  },

  // Listar documentos de un usuario (Módulo 7)
  async getDocuments(req, res, next) {
    try {
      const { id } = req.params;
      const documents = await userService.getDocuments(id);
      res.status(200).json({
        status: 'success',
        count: documents.length,
        data: documents
      });
    } catch (error) {
      next(error);
    }
  }
};

module.exports = userController;
