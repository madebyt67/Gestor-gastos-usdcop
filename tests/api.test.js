process.env.NODE_ENV = 'test';
process.env.DB_PATH = ':memory:';
process.env.JWT_SECRET = 'test_jwt_secret_ci_only';
process.env.FALLBACK_USD_TO_COP = '4000';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../app');
const { initDb, closeDb } = require('../config/db');
const ExchangeRateModel = require('../models/exchangeRate.model');

const originalFetch = globalThis.fetch;

describe('API REST Gestor de Gastos COP/USD', () => {
  let tokenUserA = '';
  let tokenUserB = '';
  let expenseCategoryIdA = null;
  let incomeCategoryIdA = null;
  let customCategoryIdA = null;
  let createdTxId = null;

  before(async () => {
    ExchangeRateModel.clearCache();
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ result: 'success', rates: { COP: 4100 } }),
    });
    await initDb(':memory:');
  });

  after(async () => {
    globalThis.fetch = originalFetch;
    ExchangeRateModel.clearCache();
    await closeDb();
  });

  it('GET /api/health responde 200 y confirma conexión SQLite', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.database, 'connected');
  });

  it('GET /api/exchange-rate devuelve tasa USD->COP y usa caché', async () => {
    const liveRes = await request(app).get('/api/exchange-rate');
    assert.equal(liveRes.status, 200);
    assert.equal(liveRes.body.base, 'USD');
    assert.equal(liveRes.body.target, 'COP');
    assert.equal(liveRes.body.rate, 4100);
    assert.equal(liveRes.body.source, 'live');

    const cachedRes = await request(app).get('/api/exchange-rate');
    assert.equal(cachedRes.status, 200);
    assert.equal(cachedRes.body.source, 'cache');
  });

  it('GET /api/categories rechaza con 401 si no se envía token', async () => {
    const res = await request(app).get('/api/categories');
    assert.equal(res.status, 401);
    assert.ok(res.body.error);
  });

  it('POST /api/auth/register crea usuario con contraseña hasheada y categorías semilla', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Ana Tester',
      email: 'ana@test.com',
      password: 'Password123',
      monthlyBudgetCop: 2000000,
      preferredCurrency: 'COP',
    });

    assert.equal(res.status, 201);
    assert.ok(res.body.token);
    assert.equal(res.body.user.email, 'ana@test.com');
    assert.equal(res.body.user.password_hash, undefined);
    tokenUserA = res.body.token;

    // Correo duplicado -> 409 Conflict
    const dupRes = await request(app).post('/api/auth/register').send({
      name: 'Ana Duplicada',
      email: 'ana@test.com',
      password: 'Password123',
    });
    assert.equal(dupRes.status, 409);

    // Segundo usuario para probar aislamiento entre cuentas
    const resB = await request(app).post('/api/auth/register').send({
      name: 'Usuario B',
      email: 'usuariob@test.com',
      password: 'Password123',
    });
    assert.equal(resB.status, 201);
    tokenUserB = resB.body.token;
  });

  it('POST /api/auth/login autentica correctamente y rechaza contraseñas inválidas o SQLi', async () => {
    const okRes = await request(app).post('/api/auth/login').send({
      email: 'ana@test.com',
      password: 'Password123',
    });
    assert.equal(okRes.status, 200);
    assert.ok(okRes.body.token);

    const badPassRes = await request(app).post('/api/auth/login').send({
      email: 'ana@test.com',
      password: 'Incorrecta',
    });
    assert.equal(badPassRes.status, 401);

    // Intento de SQL Injection clásico sin formato válido de correo -> 400 Bad Request
    const sqliBadFormatRes = await request(app).post('/api/auth/login').send({
      email: "' OR 1=1 --@test.com",
      password: "' OR '1'='1",
    });
    assert.equal(sqliBadFormatRes.status, 400);
    assert.equal(sqliBadFormatRes.body.token, undefined);

    // Intento de SQL Injection que sí pasa formato de correo -> llega a SQL parametrizado y responde 401
    const sqliQueryRes = await request(app).post('/api/auth/login').send({
      email: "admin'/**/OR/**/1=1--@test.com",
      password: "' OR '1'='1",
    });
    assert.equal(sqliQueryRes.status, 401);
    assert.equal(sqliQueryRes.body.token, undefined);
  });

  it('CRUD de categorías + validación de pertenencia y 409 si está en uso', async () => {
    const listRes = await request(app)
      .get('/api/categories')
      .set('Authorization', `Bearer ${tokenUserA}`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.length, 7);

    expenseCategoryIdA = listRes.body.find((c) => c.type === 'expense').id;
    incomeCategoryIdA = listRes.body.find((c) => c.type === 'income').id;

    // Crear categoría nueva
    const createRes = await request(app)
      .post('/api/categories')
      .set('Authorization', `Bearer ${tokenUserA}`)
      .send({ name: 'Educación', type: 'expense', color: '#6610f2' });
    assert.equal(createRes.status, 201);
    customCategoryIdA = createRes.body.id;

    // Actualizar categoría
    const updateRes = await request(app)
      .put(`/api/categories/${customCategoryIdA}`)
      .set('Authorization', `Bearer ${tokenUserA}`)
      .send({ name: 'Educación Superior' });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.name, 'Educación Superior');

    // Usuario B no puede editar categoría de Usuario A -> 404
    const crossUserRes = await request(app)
      .put(`/api/categories/${customCategoryIdA}`)
      .set('Authorization', `Bearer ${tokenUserB}`)
      .send({ name: 'Hack' });
    assert.equal(crossUserRes.status, 404);

    // Crear transacción temporal sobre customCategoryIdA para probar rechazo 409 al borrarla
    const txTemp = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${tokenUserA}`)
      .send({
        categoryId: customCategoryIdA,
        type: 'expense',
        description: 'Curso Node.js',
        amount: 100000,
        currency: 'COP',
        transactionDate: '2026-11-10',
      });
    assert.equal(txTemp.status, 201);

    const conflictDelete = await request(app)
      .delete(`/api/categories/${customCategoryIdA}`)
      .set('Authorization', `Bearer ${tokenUserA}`);
    assert.equal(conflictDelete.status, 409);

    // Eliminar la transacción y ahora sí borrar la categoría -> 204
    const delTempTx = await request(app)
      .delete(`/api/transactions/${txTemp.body.id}`)
      .set('Authorization', `Bearer ${tokenUserA}`);
    assert.equal(delTempTx.status, 204);

    const okDeleteCat = await request(app)
      .delete(`/api/categories/${customCategoryIdA}`)
      .set('Authorization', `Bearer ${tokenUserA}`);
    assert.equal(okDeleteCat.status, 204);
  });

  it('CRUD de transacciones COP/USD, filtros, resumen mensual y protección XSS/SQLi', async () => {
    // Crear ingreso en COP
    const incomeRes = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${tokenUserA}`)
      .send({
        categoryId: incomeCategoryIdA,
        type: 'income',
        description: 'Pago nómina noviembre',
        amount: 3000000,
        currency: 'COP',
        transactionDate: '2026-11-01',
      });
    assert.equal(incomeRes.status, 201);

    // Crear gasto en USD (tasa mockeada 4100 -> 10 * 4100 = 41000 COP)
    // Incluye payload SQLi en descripción para confirmar que se guarda literal sin alterar la BD
    const sqliText = "Dominio '; DROP TABLE users; --";
    const expenseRes = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${tokenUserA}`)
      .send({
        categoryId: expenseCategoryIdA,
        type: 'expense',
        description: sqliText,
        amount: 10,
        currency: 'USD',
        transactionDate: '2026-11-15',
      });
    assert.equal(expenseRes.status, 201);
    assert.equal(expenseRes.body.amount_cop, 41000);
    assert.equal(expenseRes.body.exchange_rate, 4100);
    assert.equal(expenseRes.body.description, sqliText);
    createdTxId = expenseRes.body.id;

    // Filtro válido
    const filtered = await request(app)
      .get('/api/transactions?month=2026-11&type=expense')
      .set('Authorization', `Bearer ${tokenUserA}`);
    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.length, 1);

    // Intento de SQLi en filtro ?type -> rechazado con 400
    const sqliFilter = await request(app)
      .get("/api/transactions?type=' OR 1=1 --")
      .set('Authorization', `Bearer ${tokenUserA}`);
    assert.equal(sqliFilter.status, 400);

    // Resumen mensual (/api/transactions/summary debe responder antes de /:id)
    const summaryRes = await request(app)
      .get('/api/transactions/summary?month=2026-11')
      .set('Authorization', `Bearer ${tokenUserA}`);
    assert.equal(summaryRes.status, 200);
    assert.equal(summaryRes.body.totalIncomeCop, 3000000);
    assert.equal(summaryRes.body.totalExpenseCop, 41000);
    assert.equal(summaryRes.body.balanceCop, 2959000);
    assert.equal(summaryRes.body.budgetCop, 2000000);
    assert.equal(summaryRes.body.budgetUsedPercent, 2.05);

    // Editar transacción USD -> 20 USD = 82000 COP
    const updateRes = await request(app)
      .put(`/api/transactions/${createdTxId}`)
      .set('Authorization', `Bearer ${tokenUserA}`)
      .send({ amount: 20, description: 'Dominio anual' });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.amount_cop, 82000);

    // Usuario B no puede leer transacción de Usuario A -> 404
    const forbiddenRead = await request(app)
      .get(`/api/transactions/${createdTxId}`)
      .set('Authorization', `Bearer ${tokenUserB}`);
    assert.equal(forbiddenRead.status, 404);

    // Eliminar transacción -> 204
    const deleteRes = await request(app)
      .delete(`/api/transactions/${createdTxId}`)
      .set('Authorization', `Bearer ${tokenUserA}`);
    assert.equal(deleteRes.status, 204);
  });

  it('Rechaza entradas inválidas con 400 Bad Request y rutas inexistentes con 404', async () => {
    const negRes = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${tokenUserA}`)
      .send({
        categoryId: expenseCategoryIdA,
        type: 'expense',
        description: 'Monto inválido',
        amount: -50,
        currency: 'COP',
        transactionDate: '2026-11-15',
      });
    assert.equal(negRes.status, 400);

    const badDateRes = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${tokenUserA}`)
      .send({
        categoryId: expenseCategoryIdA,
        type: 'expense',
        description: 'Fecha inválida',
        amount: 5000,
        currency: 'COP',
        transactionDate: '2026-02-31',
      });
    assert.equal(badDateRes.status, 400);

    const badIdRes = await request(app)
      .get('/api/transactions/no-numerico')
      .set('Authorization', `Bearer ${tokenUserA}`);
    assert.equal(badIdRes.status, 400);

    const notFoundRes = await request(app).get('/api/no-existe');
    assert.equal(notFoundRes.status, 404);
    assert.ok(notFoundRes.body.error);
  });
});

