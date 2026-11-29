const db = require('../config/db');

class TransactionModel {
  static async findAllByUser(userId, filters = {}) {
    const { month, type, categoryId } = filters;

    let sql = `
      SELECT
        t.id,
        t.user_id,
        t.category_id,
        c.name AS category_name,
        c.color AS category_color,
        t.type,
        t.description,
        t.amount,
        t.currency,
        t.exchange_rate,
        t.amount_cop,
        t.transaction_date,
        t.created_at
      FROM transactions t
      INNER JOIN categories c ON c.id = t.category_id
      WHERE t.user_id = ?
    `;
    const params = [userId];

    if (month) {
      sql += ' AND substr(t.transaction_date, 1, 7) = ?';
      params.push(month);
    }

    if (type) {
      sql += ' AND t.type = ?';
      params.push(type);
    }

    if (categoryId) {
      sql += ' AND t.category_id = ?';
      params.push(Number(categoryId));
    }

    sql += ' ORDER BY t.transaction_date DESC, t.id DESC';
    return db.all(sql, params);
  }

  static async findByIdAndUser(id, userId) {
    const sql = `
      SELECT
        t.id,
        t.user_id,
        t.category_id,
        c.name AS category_name,
        c.color AS category_color,
        t.type,
        t.description,
        t.amount,
        t.currency,
        t.exchange_rate,
        t.amount_cop,
        t.transaction_date,
        t.created_at
      FROM transactions t
      INNER JOIN categories c ON c.id = t.category_id
      WHERE t.id = ? AND t.user_id = ?
    `;
    return db.get(sql, [id, userId]);
  }

  static async create({
    userId,
    categoryId,
    type,
    description,
    amount,
    currency,
    exchangeRate,
    amountCop,
    transactionDate,
  }) {
    const sql = `
      INSERT INTO transactions (
        user_id,
        category_id,
        type,
        description,
        amount,
        currency,
        exchange_rate,
        amount_cop,
        transaction_date
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const result = await db.run(sql, [
      userId,
      Number(categoryId),
      type,
      String(description).trim(),
      Number(amount),
      currency,
      Number(exchangeRate),
      Number(amountCop),
      transactionDate,
    ]);
    return this.findByIdAndUser(result.lastID, userId);
  }

  static async update(id, userId, data) {
    const current = await this.findByIdAndUser(id, userId);
    if (!current) {
      return null;
    }

    const nextCategoryId =
      data.categoryId !== undefined ? Number(data.categoryId) : current.category_id;
    const nextType = data.type !== undefined ? data.type : current.type;
    const nextDescription =
      data.description !== undefined
        ? String(data.description).trim()
        : current.description;
    const nextAmount =
      data.amount !== undefined ? Number(data.amount) : current.amount;
    const nextCurrency =
      data.currency !== undefined ? data.currency : current.currency;
    const nextExchangeRate =
      data.exchangeRate !== undefined
        ? Number(data.exchangeRate)
        : current.exchange_rate;
    const nextAmountCop =
      data.amountCop !== undefined ? Number(data.amountCop) : current.amount_cop;
    const nextDate =
      data.transactionDate !== undefined
        ? data.transactionDate
        : current.transaction_date;

    const sql = `
      UPDATE transactions
      SET
        category_id = ?,
        type = ?,
        description = ?,
        amount = ?,
        currency = ?,
        exchange_rate = ?,
        amount_cop = ?,
        transaction_date = ?
      WHERE id = ? AND user_id = ?
    `;
    await db.run(sql, [
      nextCategoryId,
      nextType,
      nextDescription,
      nextAmount,
      nextCurrency,
      nextExchangeRate,
      nextAmountCop,
      nextDate,
      id,
      userId,
    ]);

    return this.findByIdAndUser(id, userId);
  }

  static async remove(id, userId) {
    const sql = 'DELETE FROM transactions WHERE id = ? AND user_id = ?';
    const result = await db.run(sql, [id, userId]);
    return result.changes > 0;
  }

  static async getMonthlySummary(userId, month) {
    const totalsSql = `
      SELECT
        COALESCE(SUM(CASE WHEN type = 'income' THEN amount_cop ELSE 0 END), 0) AS total_income_cop,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_cop ELSE 0 END), 0) AS total_expense_cop,
        COUNT(*) AS transaction_count
      FROM transactions
      WHERE user_id = ? AND substr(transaction_date, 1, 7) = ?
    `;
    const totals = await db.get(totalsSql, [userId, month]);

    const byCategorySql = `
      SELECT
        c.id AS category_id,
        c.name AS category_name,
        c.type AS category_type,
        c.color AS category_color,
        COALESCE(SUM(t.amount_cop), 0) AS total_cop,
        COUNT(t.id) AS count
      FROM transactions t
      INNER JOIN categories c ON c.id = t.category_id
      WHERE t.user_id = ? AND substr(t.transaction_date, 1, 7) = ?
      GROUP BY c.id, c.name, c.type, c.color
      ORDER BY total_cop DESC
    `;
    const byCategory = await db.all(byCategorySql, [userId, month]);

    const totalIncomeCop = Number(totals?.total_income_cop || 0);
    const totalExpenseCop = Number(totals?.total_expense_cop || 0);

    return {
      month,
      totalIncomeCop,
      totalExpenseCop,
      balanceCop: Number((totalIncomeCop - totalExpenseCop).toFixed(2)),
      transactionCount: Number(totals?.transaction_count || 0),
      byCategory,
    };
  }
}

module.exports = TransactionModel;
