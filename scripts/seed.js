const bcrypt = require('bcryptjs');
const { initDb, closeDb } = require('../config/db');
const { getEnv } = require('../config/env');
const UserModel = require('../models/user.model');
const CategoryModel = require('../models/category.model');
const TransactionModel = require('../models/transaction.model');
const ExchangeRateModel = require('../models/exchangeRate.model');

function currentMonthPrefix() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

async function runSeed() {
  await initDb();
  const env = getEnv();
  const demoEmail = 'demo@finanzas.com';

  let user = await UserModel.findByEmail(demoEmail);
  let createdUser = false;

  if (!user) {
    const passwordHash = await bcrypt.hash('Demo1234*', 10);
    user = await UserModel.create({
      name: 'Usuario Demo',
      email: demoEmail,
      passwordHash,
      monthlyBudgetCop: 3500000,
      preferredCurrency: 'COP',
    });
    createdUser = true;
  }

  const categories = await CategoryModel.seedDefaults(user.id);
  const categoryByName = new Map(categories.map((cat) => [cat.name, cat]));

  const existingTransactions = await TransactionModel.findAllByUser(user.id);
  let insertedTransactions = 0;

  if (existingTransactions.length === 0) {
    const usdRate = env.fallbackUsdToCop;
    const ym = currentMonthPrefix();

    const demoTransactions = [
      {
        category: 'Salario',
        type: 'income',
        description: 'Salario mensual empresa',
        amount: 4500000,
        currency: 'COP',
        date: `${ym}-01`,
      },
      {
        category: 'Freelance',
        type: 'income',
        description: 'Consultoría landing page cliente exterior',
        amount: 220,
        currency: 'USD',
        date: `${ym}-05`,
      },
      {
        category: 'Vivienda',
        type: 'expense',
        description: 'Arriendo apartamento',
        amount: 1450000,
        currency: 'COP',
        date: `${ym}-02`,
      },
      {
        category: 'Alimentación',
        type: 'expense',
        description: 'Mercado quincenal supermercado',
        amount: 420000,
        currency: 'COP',
        date: `${ym}-04`,
      },
      {
        category: 'Transporte',
        type: 'expense',
        description: 'Recarga tarjeta metro y bus',
        amount: 95000,
        currency: 'COP',
        date: `${ym}-07`,
      },
      {
        category: 'Suscripciones',
        type: 'expense',
        description: 'Plan almacenamiento en la nube y GitHub Pro',
        amount: 14.99,
        currency: 'USD',
        date: `${ym}-10`,
      },
      {
        category: 'Alimentación',
        type: 'expense',
        description: 'Almuerzos semana laboral',
        amount: 185000,
        currency: 'COP',
        date: `${ym}-12`,
      },
      {
        category: 'Entretenimiento',
        type: 'expense',
        description: 'Suscripción streaming mensual',
        amount: 12.5,
        currency: 'USD',
        date: `${ym}-15`,
      },
      {
        category: 'Entretenimiento',
        type: 'expense',
        description: 'Salidas de fin de semana y cine',
        amount: 160000,
        currency: 'COP',
        date: `${ym}-18`,
      },
    ];

    for (const item of demoTransactions) {
      const category = categoryByName.get(item.category);
      if (!category) continue;

      const appliedRate = item.currency === 'USD' ? usdRate : 1;
      const amountCop = ExchangeRateModel.convertToCop(
        item.amount,
        item.currency,
        appliedRate
      );

      await TransactionModel.create({
        userId: user.id,
        categoryId: category.id,
        type: item.type,
        description: item.description,
        amount: item.amount,
        currency: item.currency,
        exchangeRate: appliedRate,
        amountCop,
        transactionDate: item.date,
      });
      insertedTransactions += 1;
    }
  }

  console.log(
    `[seed] Usuario demo: ${demoEmail} (${createdUser ? 'creado' : 'ya existía'})`
  );
  console.log(`[seed] Categorías disponibles: ${categories.length}`);
  console.log(
    `[seed] Transacciones insertadas en esta ejecución: ${insertedTransactions}`
  );
}

runSeed()
  .catch((err) => {
    console.error('[seed] Error ejecutando seed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
