'use strict';

module.exports = {
  require: ['tests/env.js'],
  timeout: 30000,
  exit: true,
  recursive: true,
  spec: ['tests/setup.js', 'tests/**/*.test.js']
};
