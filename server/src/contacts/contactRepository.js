const contactColumns =
  'id, name, email, phone, notes, created_at AS createdAt, updated_at AS updatedAt';

export function createContactRepository(pool) {
  async function findById(id, userId) {
    const [rows] = await pool.execute(
      `SELECT ${contactColumns} FROM contacts WHERE id = ? AND user_id = ? LIMIT 1`,
      [id, userId],
    );

    return rows[0] ?? null;
  }

  return {
    async list(userId) {
      const [rows] = await pool.execute(
        `SELECT ${contactColumns} FROM contacts WHERE user_id = ? ORDER BY name ASC, id ASC`,
        [userId],
      );

      return rows;
    },

    findById,

    async create(contact, userId) {
      const [result] = await pool.execute(
        'INSERT INTO contacts (user_id, name, email, phone, notes) VALUES (?, ?, ?, ?, ?)',
        [userId, contact.name, contact.email, contact.phone, contact.notes],
      );

      return findById(result.insertId, userId);
    },

    async update(id, contact, userId) {
      await pool.execute(
        'UPDATE contacts SET name = ?, email = ?, phone = ?, notes = ? WHERE id = ? AND user_id = ?',
        [contact.name, contact.email, contact.phone, contact.notes, id, userId],
      );

      return findById(id, userId);
    },

    async deleteById(id, userId) {
      const [result] = await pool.execute(
        'DELETE FROM contacts WHERE id = ? AND user_id = ?',
        [id, userId],
      );

      return result.affectedRows > 0;
    },
  };
}