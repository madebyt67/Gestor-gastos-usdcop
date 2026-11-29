const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const UserModel = require('../models/user.model');
const CategoryModel = require('../models/category.model');
const { getEnv } = require('../config/env');
const { AppError, asyncHandler } = require('../middlewares/error.middleware');
const {
  requireNonEmptyString,
  validateEmail,
  validateNonNegativeNumber,
  validateCurrency,
} = require('../middlewares/validation.middleware');

function signToken(user) {
  const env = getEnv();
  return jwt.sign({ id: user.id, email: user.email }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

const register = asyncHandler(async (req, res) => {
  const name = requireNonEmptyString(req.body.name, 'name', 100);
  const email = validateEmail(req.body.email);
  const password = requireNonEmptyString(req.body.password, 'password', 128);

  if (password.length < 6) {
    throw new AppError(400, 'La contraseña debe tener al menos 6 caracteres.');
  }

  const monthlyBudgetCop =
    req.body.monthlyBudgetCop !== undefined
      ? validateNonNegativeNumber(req.body.monthlyBudgetCop, 'monthlyBudgetCop')
      : 0;
  const preferredCurrency =
    req.body.preferredCurrency !== undefined
      ? validateCurrency(req.body.preferredCurrency)
      : 'COP';

  const existing = await UserModel.findByEmail(email);
  if (existing) {
    throw new AppError(409, 'El correo electrónico ya está registrado.');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await UserModel.create({
    name,
    email,
    passwordHash,
    monthlyBudgetCop,
    preferredCurrency,
  });

  await CategoryModel.seedDefaults(user.id);
  const token = signToken(user);

  res.status(201).json({ token, user });
});

const login = asyncHandler(async (req, res) => {
  const email = validateEmail(req.body.email);
  const password = requireNonEmptyString(req.body.password, 'password', 128);

  const userWithHash = await UserModel.findByEmail(email);
  if (!userWithHash) {
    throw new AppError(401, 'Credenciales inválidas.');
  }

  const isMatch = await bcrypt.compare(password, userWithHash.password_hash);
  if (!isMatch) {
    throw new AppError(401, 'Credenciales inválidas.');
  }

  const user = await UserModel.findById(userWithHash.id);
  const token = signToken(user);

  res.status(200).json({ token, user });
});

const me = asyncHandler(async (req, res) => {
  const user = await UserModel.findById(req.user.id);
  if (!user) {
    throw new AppError(404, 'Usuario no encontrado.');
  }
  res.status(200).json({ user });
});

const updateBudget = asyncHandler(async (req, res) => {
  const { monthlyBudgetCop, preferredCurrency } = req.body;

  if (monthlyBudgetCop === undefined && preferredCurrency === undefined) {
    throw new AppError(
      400,
      'Debes enviar al menos monthlyBudgetCop o preferredCurrency.'
    );
  }

  const nextBudget =
    monthlyBudgetCop !== undefined
      ? validateNonNegativeNumber(monthlyBudgetCop, 'monthlyBudgetCop')
      : undefined;
  const nextCurrency =
    preferredCurrency !== undefined
      ? validateCurrency(preferredCurrency)
      : undefined;

  const updated = await UserModel.updateBudget(req.user.id, {
    monthlyBudgetCop: nextBudget,
    preferredCurrency: nextCurrency,
  });

  if (!updated) {
    throw new AppError(404, 'Usuario no encontrado.');
  }

  res.status(200).json({ user: updated });
});

module.exports = {
  register,
  login,
  me,
  updateBudget,
};
