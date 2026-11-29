const { getEnv } = require('../config/env');

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hora
let cachedRate = null;

function roundTwo(value) {
  return Math.round(Number((Number(value) * 100).toFixed(6))) / 100;
}

class ExchangeRateModel {
  static clearCache() {
    cachedRate = null;
  }

  /**
   * Obtiene la tasa USD -> COP desde una API pública, con caché en memoria
   * y respaldo configurable en .env para operar sin conexión o en pruebas.
   */
  static async getUsdToCopRate({ forceRefresh = false } = {}) {
    const env = getEnv();
    const now = Date.now();

    if (
      !forceRefresh &&
      cachedRate &&
      now - cachedRate.fetchedAtMs < CACHE_TTL_MS
    ) {
      return {
        base: 'USD',
        target: 'COP',
        rate: cachedRate.rate,
        source: 'cache',
        updatedAt: cachedRate.updatedAt,
      };
    }

    try {
      const response = await fetch(env.exchangeApiUrl, {
        signal: AbortSignal.timeout(4000),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} al consultar tasa de cambio`);
      }

      const data = await response.json();
      const liveRate = Number(data?.rates?.COP);

      if (!Number.isFinite(liveRate) || liveRate <= 0) {
        throw new Error('La respuesta de la API de cambio no contiene rates.COP válido');
      }

      const roundedRate = roundTwo(liveRate);
      const updatedAt = new Date().toISOString();
      cachedRate = {
        rate: roundedRate,
        updatedAt,
        fetchedAtMs: now,
      };

      return {
        base: 'USD',
        target: 'COP',
        rate: roundedRate,
        source: 'live',
        updatedAt,
      };
    } catch {
      return {
        base: 'USD',
        target: 'COP',
        rate: env.fallbackUsdToCop,
        source: 'fallback',
        updatedAt: new Date().toISOString(),
      };
    }
  }

  static convertToCop(amount, currency, usdToCopRate) {
    const numericAmount = Number(amount);
    if (currency === 'COP') {
      return roundTwo(numericAmount);
    }
    return roundTwo(numericAmount * Number(usdToCopRate));
  }

  static convertFromCop(amountCop, targetCurrency, usdToCopRate) {
    const numericCop = Number(amountCop);
    if (targetCurrency === 'COP') {
      return roundTwo(numericCop);
    }
    return roundTwo(numericCop / Number(usdToCopRate));
  }
}

module.exports = ExchangeRateModel;
