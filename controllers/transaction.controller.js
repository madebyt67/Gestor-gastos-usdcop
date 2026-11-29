const TransactionModel = require('../models/transaction.model');
const CategoryModel = require('../models/category.model');
const UserModel = require('../models/user.model');
const ExchangeRateModel = require('../models/exchangeRate.model');
const { AppError, asyncHandler } = require('../middlewares/error.middleware');
const {
  parsePositiveId,
  requireNonEmptyString,
  validatePositiveAmount,
  validateType,
  validateCurrency,
  validateMonth,
  validateIsoDate,
  getCurrentMonthIso,
  getTodayIso,
} = require('../middlewares/validation.middleware');

async function resolveConversion(amount, currency, preservedUsdRate = null) {
  if (currency === 'COP') {
    return {
      exchangeRate: 1,
      amountCop: ExchangeRateModel.convertToCop(amount, 'COP', 1),
    };
  }

  let usdRate = preservedUsdRate;
  if (!usdRate || usdRate <= 0) {
    const rateInfo = await ExchangeRateModel.getUsdToCopRate();
    usdRate = rateInfo.rate;
  }

  return {
    exchangeRate: usdRate,
    amountCop: ExchangeRateModel.convertToCop(amount, 'USD', usdRate),
  };
}

async function assertUserCategory(categoryId, userId, expectedType) {
  const category = await CategoryModel.findByIdAndUser(categoryId, userId);
  if (!category) {
    throw new AppError(404, 'Categoría no encontrada.');
  }
  if (category.type !== expectedType) {
    throw new AppError(
      400,
      `La categoría '${category.name}' es de tipo '${category.type}' y no coincide con '${expectedType}'.`
    );
  }
  return category;
}

const list = asyncHandler(async (req, res) => {
  const month =
    req.query.month !== undefined ? validateMonth(req.query.month) : undefined;
  const type =
    req.query.type !== undefined ? validateType(req.query.type) : undefined;
  const categoryId =
    req.query.categoryId !== undefined
      ? parsePositiveId(req.query.categoryId, 'categoryId')
      : undefined;

  const transactions = await TransactionModel.findAllByUser(req.user.id, {
    month,
    type,
    categoryId,
  });

  res.status(200).json(transactions);
});

const summary = asyncHandler(async (req, res) => {
  const month =
    req.query.month !== undefined
      ? validateMonth(req.query.month)
      : getCurrentMonthIso();

  const [user, rawSummary, rateInfo] = await Promise.all([
    UserModel.findById(req.user.id),
    TransactionModel.getMonthlySummary(req.user.id, month),
    ExchangeRateModel.getUsdToCopRate(),
  ]);

  if (!user) {
    throw new AppError(404, 'Usuario no encontrado.');
  }

  const usdRate = rateInfo.rate;
  const budgetCop = Number(user.monthly_budget_cop || 0);
  const budgetUsd = ExchangeRateModel.convertFromCop(budgetCop, 'USD', usdRate);
  const remainingBudgetCop =
    Math.round((budgetCop - rawSummary.totalExpenseCop) * 100) / 100;
  const budgetUsedPercent =
    budgetCop > 0
      ? Math.round((rawSummary.totalExpenseCop / budgetCop) * 10000) / 100
      : null;

  res.status(200).json({
    month: rawSummary.month,
    totalIncomeCop: rawSummary.totalIncomeCop,
    totalIncomeUsd: ExchangeRateModel.convertFromCop(
      rawSummary.totalIncomeCop,
      'USD',
      usdRate
    ),
    totalExpenseCop: rawSummary.totalExpenseCop,
    totalExpenseUsd: ExchangeRateModel.convertFromCop(
      rawSummary.totalExpenseCop,
      'USD',
      usdRate
    ),
    balanceCop: rawSummary.balanceCop,
    balanceUsd: ExchangeRateModel.convertFromCop(
      rawSummary.balanceCop,
      'USD',
      usdRate
    ),
    budgetCop,
    budgetUsd,
    remainingBudgetCop,
    remainingBudgetUsd: ExchangeRateModel.convertFromCop(
      remainingBudgetCop,
      'USD',
      usdRate
    ),
    budgetUsedPercent,
    transactionCount: rawSummary.transactionCount,
    preferredCurrency: user.preferred_currency,
    exchangeRate: rateInfo,
    byCategory: rawSummary.byCategory.map((item) => ({
      ...item,
      totalUsd: ExchangeRateModel.convertFromCop(item.total_cop, 'USD', usdRate),
    })),
  });
});

const getById = asyncHandler(async (req, res) => {
  const id = parsePositiveId(req.params.id, 'ID de transacción');
  const transaction = await TransactionModel.findByIdAndUser(id, req.user.id);

  if (!transaction) {
    throw new AppError(404, 'Transacción no encontrada.');
  }

  res.status(200).json(transaction);
});

const create = asyncHandler(async (req, res) => {
  const categoryId = parsePositiveId(req.body.categoryId, 'categoryId');
  const type = validateType(req.body.type);
  const description = requireNonEmptyString(req.body.description, 'description', 200);
  const amount = validatePositiveAmount(req.body.amount, 'amount');
  const currency =
    req.body.currency !== undefined
      ? validateCurrency(req.body.currency)
      : 'COP';
  const transactionDate =
    req.body.transactionDate !== undefined
      ? validateIsoDate(req.body.transactionDate)
      : getTodayIso();

  await assertUserCategory(categoryId, req.user.id, type);
  const { exchangeRate, amountCop } = await resolveConversion(amount, currency);

  const created = await TransactionModel.create({
    userId: req.user.id,
    categoryId,
    type,
    description,
    amount,
    currency,
    exchangeRate,
    amountCop,
    transactionDate,
  });

  res.status(201).json(created);
});

const update = asyncHandler(async (req, res) => {
  const id = parsePositiveId(req.params.id, 'ID de transacción');
  const current = await TransactionModel.findByIdAndUser(id, req.user.id);

  if (!current) {
    throw new AppError(404, 'Transacción no encontrada.');
  }

  const {
    categoryId,
    type,
    description,
    amount,
    currency,
    transactionDate,
  } = req.body;

  if (
    categoryId === undefined &&
    type === undefined &&
    description === undefined &&
    amount === undefined &&
    currency === undefined &&
    transactionDate === undefined
  ) {
    throw new AppError(400, 'Debes enviar al menos un campo para actualizar.');
  }

  const nextCategoryId =
    categoryId !== undefined
      ? parsePositiveId(categoryId, 'categoryId')
      : current.category_id;
  const nextType = type !== undefined ? validateType(type) : current.type;
  const nextDescription =
    description !== undefined
      ? requireNonEmptyString(description, 'description', 200)
      : current.description;
  const nextAmount =
    amount !== undefined
      ? validatePositiveAmount(amount, 'amount')
      : current.amount;
  const nextCurrency =
    currency !== undefined ? validateCurrency(currency) : current.currency;
  const nextDate =
    transactionDate !== undefined
      ? validateIsoDate(transactionDate)
      : current.transaction_date;

  await assertUserCategory(nextCategoryId, req.user.id, nextType);

  const preservedRate =
    current.currency === 'USD' && nextCurrency === 'USD'
      ? current.exchange_rate
      : null;
  const { exchangeRate, amountCop } = await resolveConversion(
    nextAmount,
    nextCurrency,
    preservedRate
  );

  const updated = await TransactionModel.update(id, req.user.id, {
    categoryId: nextCategoryId,
    type: nextType,
    description: nextDescription,
    amount: nextAmount,
    currency: nextCurrency,
    exchangeRate,
    amountCop,
    transactionDate: nextDate,
  });

  res.status(200).json(updated);
});

const remove = asyncHandler(async (req, res) => {
  const id = parsePositiveId(req.params.id, 'ID de transacción');
  const deleted = await TransactionModel.remove(id, req.user.id);

  if (!deleted) {
    throw new AppError(404, 'Transacción no encontrada.');
  }

  res.status(204).send();
});

module.exports = {
  list,
  summary,
  getById,
  create,
  update,
  remove,
};
