export function createAuthRepository(pool) {
  return {
    async createUser({ name, email, passwordHash }) {
      const [result] = await pool.execute(
        'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
        [name, email, passwordHash],
      );

      return this.findUserById(result.insertId);
    },

    async findUserByEmail(email) {
      const [rows] = await pool.execute(
        'SELECT id, name, email, password_hash AS passwordHash FROM users WHERE email = ? LIMIT 1',
        [email],
      );
      return rows[0] ?? null;
    },

    async findUserById(id) {
      const [rows] = await pool.execute(
        'SELECT id, name, email FROM users WHERE id = ? LIMIT 1',
        [id],
      );
      return rows[0] ?? null;
    },

    async createSession({ tokenHash, userId }) {
      await pool.execute(
        `INSERT INTO sessions (token_hash, user_id, expires_at)
         VALUES (?, ?, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 7 DAY))`,
        [tokenHash, userId],
      );
    },

    async findSession(tokenHash) {
      const [rows] = await pool.execute(
        `SELECT users.id, users.name, users.email
         FROM sessions
         JOIN users ON users.id = sessions.user_id
         WHERE sessions.token_hash = ? AND sessions.expires_at > CURRENT_TIMESTAMP
         LIMIT 1`,
        [tokenHash],
      );
      return rows[0] ?? null;
    },

    async deleteSession(tokenHash) {
      await pool.execute('DELETE FROM sessions WHERE token_hash = ?', [tokenHash]);
    },
  };
}
