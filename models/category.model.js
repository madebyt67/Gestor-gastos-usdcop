const db = require('../config/db');

const DEFAULT_CATEGORIES = [
  { name: 'Salario', type: 'income', color: '#198754' },
  { name: 'Freelance', type: 'income', color: '#20c997' },
  { name: 'Alimentación', type: 'expense', color: '#fd7e14' },
  { name: 'Vivienda', type: 'expense', color: '#0d6efd' },
  { name: 'Transporte', type: 'expense', color: '#6f42c1' },
  { name: 'Suscripciones', type: 'expense', color: '#0dcaf0' },
  { name: 'Entretenimiento', type: 'expense', color: '#d63384' },
];

class CategoryModel {
  static async findAllByUser(userId, type = null) {
    let sql = `
      SELECT id, user_id, name, type, color, created_at
      FROM categories
      WHERE user_id = ?
    `;
    const params = [userId];

    if (type) {
      sql += ' AND type = ?';
      params.push(type);
    }

    sql += ' ORDER BY type ASC, name ASC';
    return db.all(sql, params);
  }

  static async findByIdAndUser(id, userId) {
    const sql = `
      SELECT id, user_id, name, type, color, created_at
      FROM categories
      WHERE id = ? AND user_id = ?
    `;
    return db.get(sql, [id, userId]);
  }

  static async create({ userId, name, type, color = '#0d6efd' }) {
    const sql = `
      INSERT INTO categories (user_id, name, type, color)
      VALUES (?, ?, ?, ?)
    `;
    const result = await db.run(sql, [
      userId,
      String(name).trim(),
      type,
      color,
    ]);
    return this.findByIdAndUser(result.lastID, userId);
  }

  static async update(id, userId, { name, type, color }) {
    const current = await this.findByIdAndUser(id, userId);
    if (!current) {
      return null;
    }

    const nextName = name !== undefined ? String(name).trim() : current.name;
    const nextType = type !== undefined ? type : current.type;
    const nextColor = color !== undefined ? color : current.color;

    const sql = `
      UPDATE categories
      SET name = ?, type = ?, color = ?
      WHERE id = ? AND user_id = ?
    `;
    await db.run(sql, [nextName, nextType, nextColor, id, userId]);
    return this.findByIdAndUser(id, userId);
  }

  static async countTransactions(id, userId) {
    const sql = `
      SELECT COUNT(*) AS total
      FROM transactions
      WHERE category_id = ? AND user_id = ?
    `;
    const row = await db.get(sql, [id, userId]);
    return row ? row.total : 0;
  }

  static async remove(id, userId) {
    const sql = 'DELETE FROM categories WHERE id = ? AND user_id = ?';
    const result = await db.run(sql, [id, userId]);
    return result.changes > 0;
  }

  /**
   * Crea categorías iniciales de forma idempotente para un usuario recién registrado.
   */
  static async seedDefaults(userId) {
    const sql = `
      INSERT OR IGNORE INTO categories (user_id, name, type, color)
      VALUES (?, ?, ?, ?)
    `;
    for (const cat of DEFAULT_CATEGORIES) {
      await db.run(sql, [userId, cat.name, cat.type, cat.color]);
    }
    return this.findAllByUser(userId);
  }
}

module.exports = CategoryModel;
module.exports.DEFAULT_CATEGORIES = DEFAULT_CATEGORIES;
