const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const ExchangeRateModel = require('../models/exchangeRate.model');
const {
  parsePositiveId,
  validateEmail,
  validatePositiveAmount,
  validateIsoDate,
  validateMonth,
} = require('../middlewares/validation.middleware');

describe('Conversión COP/USD en ExchangeRateModel', () => {
  it('mantiene el mismo valor cuando la moneda origen es COP', () => {
    assert.equal(ExchangeRateModel.convertToCop(150000, 'COP', 4000), 150000);
  });

  it('convierte USD a COP multiplicando por la tasa y redondeando a 2 decimales', () => {
    assert.equal(ExchangeRateModel.convertToCop(14.99, 'USD', 4000), 59960);
    assert.equal(ExchangeRateModel.convertToCop(10.5, 'USD', 3950.33), 41478.47);
  });

  it('convierte COP a USD dividiendo por la tasa y redondeando a 2 decimales', () => {
    assert.equal(ExchangeRateModel.convertFromCop(400000, 'USD', 4000), 100);
    assert.equal(ExchangeRateModel.convertFromCop(100000, 'USD', 3950), 25.32);
    assert.equal(ExchangeRateModel.convertFromCop(100000, 'COP', 3950), 100000);
  });
});

describe('Utilidades frontend (public/js/formatters.js)', () => {
  it('convierte y formatea valores COP/USD y fechas ISO', async () => {
    const formatters = await import('../public/js/formatters.js');

    assert.equal(formatters.convertCopToUsd(200000, 4000), 50);
    assert.equal(formatters.convertUsdToCop(25, 4000), 100000);

    const dualCop = formatters.formatDualCurrency(400000, 'COP', 4000);
    assert.match(dualCop.primary, /400/);
    assert.match(dualCop.secondary, /US\$100\.00/);

    const dualUsd = formatters.formatDualCurrency(400000, 'USD', 4000);
    assert.equal(dualUsd.primary, 'US$100.00');
    assert.match(dualUsd.secondary, /400/);

    assert.equal(formatters.formatDateShort('2026-11-28'), '28/11/2026');
  });
});

describe('Validadores HTTP (validation.middleware.js)', () => {
  it('acepta IDs positivos y rechaza formatos inválidos', () => {
    assert.equal(parsePositiveId('42'), 42);
    assert.throws(() => parsePositiveId('0'), /inválido/i);
    assert.throws(() => parsePositiveId('-5'), /inválido/i);
    assert.throws(() => parsePositiveId('abc'), /inválido/i);
  });

  it('valida correos, montos positivos, meses y fechas reales de calendario', () => {
    assert.equal(validateEmail('  Demo@Finanzas.COM '), 'demo@finanzas.com');
    assert.throws(() => validateEmail('correo-invalido'), /inválido/i);

    assert.equal(validatePositiveAmount('2500.5'), 2500.5);
    assert.throws(() => validatePositiveAmount(0), /mayor a 0/i);
    assert.throws(() => validatePositiveAmount(-10), /mayor a 0/i);

    assert.equal(validateMonth('2026-11'), '2026-11');
    assert.throws(() => validateMonth('2026-13'), /YYYY-MM/i);

    assert.equal(validateIsoDate('2026-11-28'), '2026-11-28');
    assert.throws(() => validateIsoDate('2026-02-31'), /no existe/i);
  });
});
