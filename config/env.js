const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

function parsePositiveNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Lee la configuración desde process.env de forma dinámica para facilitar
 * sobrescrituras en entornos de pruebas automatizadas.
 */
function getEnv() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const jwtSecret =
    process.env.JWT_SECRET ||
    (nodeEnv === 'test' ? 'test_jwt_secret_solo_pruebas' : '');

  if (!jwtSecret) {
    throw new Error('Falta definir JWT_SECRET en las variables de entorno (.env).');
  }

  return {
    port: parsePositiveNumber(process.env.PORT, 3000),
    nodeEnv,
    dbPath: process.env.DB_PATH || './data/finanzas.sqlite',
    jwtSecret,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    exchangeApiUrl:
      process.env.EXCHANGE_API_URL || 'https://open.er-api.com/v6/latest/USD',
    fallbackUsdToCop: parsePositiveNumber(process.env.FALLBACK_USD_TO_COP, 4000),
  };
}

module.exports = { getEnv };
