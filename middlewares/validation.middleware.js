const { AppError } = require('./error.middleware');

const VALID_TYPES = new Set(['income', 'expense']);
const VALID_CURRENCIES = new Set(['COP', 'USD']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_REGEX = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

function parsePositiveId(rawId, label = 'ID') {
  const str = String(rawId || '').trim();
  if (!/^\d+$/.test(str)) {
    throw new AppError(400, `${label} inválido.`);
  }
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw new AppError(400, `${label} inválido.`);
  }
  return num;
}

function requireNonEmptyString(value, fieldName, maxLength = 200) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new AppError(400, `El campo '${fieldName}' es obligatorio.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new AppError(
      400,
      `El campo '${fieldName}' no puede superar ${maxLength} caracteres.`
    );
  }
  return trimmed;
}

function validateEmail(email) {
  const value = requireNonEmptyString(email, 'email', 150).toLowerCase();
  if (!EMAIL_REGEX.test(value)) {
    throw new AppError(400, 'El formato del correo electrónico es inválido.');
  }
  return value;
}

function validatePositiveAmount(value, fieldName = 'amount') {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    throw new AppError(400, `El campo '${fieldName}' debe ser un número mayor a 0.`);
  }
  return num;
}

function validateNonNegativeNumber(value, fieldName) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new AppError(
      400,
      `El campo '${fieldName}' debe ser un número mayor o igual a 0.`
    );
  }
  return num;
}

function validateType(type) {
  if (!VALID_TYPES.has(type)) {
    throw new AppError(400, "El campo 'type' debe ser 'income' o 'expense'.");
  }
  return type;
}

function validateCurrency(currency) {
  if (!VALID_CURRENCIES.has(currency)) {
    throw new AppError(400, "El campo 'currency' debe ser 'COP' o 'USD'.");
  }
  return currency;
}

function validateColor(color) {
  if (typeof color !== 'string' || !HEX_COLOR_REGEX.test(color.trim())) {
    throw new AppError(400, "El campo 'color' debe tener formato hexadecimal #RRGGBB.");
  }
  return color.trim();
}

function validateMonth(month) {
  if (typeof month !== 'string' || !MONTH_REGEX.test(month.trim())) {
    throw new AppError(400, "El parámetro 'month' debe tener formato YYYY-MM.");
  }
  return month.trim();
}

function validateIsoDate(dateStr) {
  if (typeof dateStr !== 'string' || !DATE_REGEX.test(dateStr.trim())) {
    throw new AppError(400, "La fecha debe tener formato válido YYYY-MM-DD.");
  }
  const trimmed = dateStr.trim();
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
    throw new AppError(400, 'La fecha ingresada no existe en el calendario.');
  }
  return trimmed;
}

function getCurrentMonthIso() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function getTodayIso() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

module.exports = {
  parsePositiveId,
  requireNonEmptyString,
  validateEmail,
  validatePositiveAmount,
  validateNonNegativeNumber,
  validateType,
  validateCurrency,
  validateColor,
  validateMonth,
  validateIsoDate,
  getCurrentMonthIso,
  getTodayIso,
};
