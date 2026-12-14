const fs = require('fs');

if (typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile();
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }
} else if (fs.existsSync('.env')) {
  require('dotenv').config();
}

/**
 * Server application configuration loaded from environment variables (.env).
 */
const config = {
  /** Express server port (defaults to 3000) */
  port: process.env.PORT || 3000,
  /** JWT secret key for signing and verifying tokens */
  jwtSecret: process.env.JWT_SECRET || 'development-only-change-me',
  /** JWT default token expiration time string (e.g. '8h', '1d', '60m') */
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  /** PostgreSQL connection URI */
  databaseUrl: 'postgresql://postgres1:MqnbASYewOO5JBTxaQAAUXco7K5zb6nR@dpg-dcfq0tutlv9c73ee4qt0-a.oregon-postgres.render.com/demo_r8cl' || 'postgres://postgres:postgres@localhost:5432/demo',
};

module.exports = { config };
