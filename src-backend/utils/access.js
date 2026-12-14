'use strict';

const mongoose = require('mongoose');
const CustomError = require('../errors/CustomError');
const { ROLES } = require('../constants');

const STAFF_ROLES = [ROLES.ADMIN, ROLES.EDITOR];

function isStaff(user) {
  return Boolean(user && STAFF_ROLES.includes(user.role));
}

function isAdmin(user) {
  return Boolean(user && user.role === ROLES.ADMIN);
}

function sameId(a, b) {
  if (!a || !b) return false;
  const idA = a._id ? a._id : a;
  const idB = b._id ? b._id : b;
  return String(idA) === String(idB);
}

/**
 * Permite el acceso al propio recurso o al personal de la tienda.
 */
function assertSelfOrStaff(actor, ownerId) {
  if (!actor) throw new CustomError('UNAUTHORIZED');
  if (isStaff(actor) || sameId(actor._id, ownerId)) return;
  throw new CustomError('FORBIDDEN');
}

function assertValidObjectId(id, field = 'id') {
  if (!mongoose.isValidObjectId(id) || !/^[0-9a-fA-F]{24}$/.test(String(id))) {
    throw new CustomError('INVALID_ID', `Identificador inválido en el campo "${field}".`);
  }
}

module.exports = { isStaff, isAdmin, sameId, assertSelfOrStaff, assertValidObjectId, STAFF_ROLES };
