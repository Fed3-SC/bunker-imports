'use strict';

const { PAGINATION } = require('../constants');

// limit nunca supera MAX_LIMIT, aunque no se envíe
function parsePagination({ page, limit } = {}, defaultLimit = PAGINATION.DEFAULT_LIMIT) {
  const p = Math.max(PAGINATION.DEFAULT_PAGE, parseInt(page, 10) || PAGINATION.DEFAULT_PAGE);
  const l = Math.min(PAGINATION.MAX_LIMIT, Math.max(1, parseInt(limit, 10) || defaultLimit));
  return { page: p, limit: l, skip: (p - 1) * l };
}

function buildPage(results, total, { page, limit }) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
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

// Mantiene el formato que ya usan la tienda y el panel
function paginatedResponse(result) {
  const pagination = {
    page: result.page,
    limit: result.limit,
    total: result.total,
    totalPages: result.totalPages,
    hasNextPage: result.hasNextPage,
    hasPrevPage: result.hasPrevPage,
    results: result.results.length
  };
  return {
    status: 'success',
    count: result.results.length,
    data: result.results,
    page: pagination.page,
    limit: pagination.limit,
    total: pagination.total,
    totalPages: pagination.totalPages,
    hasNextPage: pagination.hasNextPage,
    hasPrevPage: pagination.hasPrevPage,
    pagination
  };
}

// Escapa caracteres especiales para usar texto del usuario dentro de un RegExp
function escapeRegex(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = { parsePagination, buildPage, paginatedResponse, escapeRegex };
