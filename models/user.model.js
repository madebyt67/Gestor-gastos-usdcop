const db = require('../config/db');

const PUBLIC_USER_FIELDS =
  'id, name, email, monthly_budget_cop, preferred_currency, created_at';

class UserModel {
  static normalizeEmail(email) {
    return String(email).trim().toLowerCase();
  }

  /**
   * Busca un usuario por correo incluyendo password_hash para verificación de login.
   */
  static async findByEmail(email) {
    const sql = `
      SELECT id, name, email, password_hash, monthly_budget_cop, preferred_currency, created_at
      FROM users
      WHERE email = ?
    `;
    return db.get(sql, [this.normalizeEmail(email)]);
  }

  /**
   * Busca un usuario por ID devolviendo únicamente campos públicos (sin password_hash).
   */
  static async findById(id) {
    const sql = `SELECT ${PUBLIC_USER_FIELDS} FROM users WHERE id = ?`;
    return db.get(sql, [id]);
  }

  static async create({
    name,
    email,
    passwordHash,
    monthlyBudgetCop = 0,
    preferredCurrency = 'COP',
  }) {
    const sql = `
      INSERT INTO users (name, email, password_hash, monthly_budget_cop, preferred_currency)
      VALUES (?, ?, ?, ?, ?)
    `;
    const result = await db.run(sql, [
      String(name).trim(),
      this.normalizeEmail(email),
      passwordHash,
      Number(monthlyBudgetCop),
      preferredCurrency,
    ]);
    return this.findById(result.lastID);
  }

  static async updateBudget(id, { monthlyBudgetCop, preferredCurrency }) {
    const current = await this.findById(id);
    if (!current) {
      return null;
    }

    const nextBudget =
      monthlyBudgetCop !== undefined
        ? Number(monthlyBudgetCop)
        : current.monthly_budget_cop;
    const nextCurrency = preferredCurrency || current.preferred_currency;

    const sql = `
      UPDATE users
      SET monthly_budget_cop = ?, preferred_currency = ?
      WHERE id = ?
    `;
    await db.run(sql, [nextBudget, nextCurrency, id]);
    return this.findById(id);
  }
}

module.exports = UserModel;
