import { readFile } from 'node:fs/promises';
import { pool } from './pool.js';

const initialSchemaVersion = '001_initial_schema';
const contactOwnershipVersion = '002_contact_ownership';

async function hasMigration(connection, version) {
  const [rows] = await connection.execute(
    'SELECT version FROM schema_migrations WHERE version = ?',
    [version],
  );
  return rows.length > 0;
}

async function recordMigration(connection, version) {
  await connection.execute(
    'INSERT INTO schema_migrations (version) VALUES (?)',
    [version],
  );
}

async function applyInitialSchema(connection) {
  if (await hasMigration(connection, initialSchemaVersion)) return;

  const schema = await readFile(new URL('../../db/schema.sql', import.meta.url), 'utf8');
  for (const statement of schema.split(';').map((part) => part.trim()).filter(Boolean)) {
    await connection.query(statement);
  }
  await recordMigration(connection, initialSchemaVersion);
}

async function ensureContactOwnership(connection) {
  const [columns] = await connection.execute(
    `SELECT IS_NULLABLE AS isNullable
     FROM information_schema.columns
     WHERE table_schema = DATABASE()
       AND table_name = 'contacts'
       AND column_name = 'user_id'`,
  );

  if (columns.length === 0) {
    await connection.query(
      'ALTER TABLE contacts ADD COLUMN user_id INT UNSIGNED NULL',
    );
  }

  const [[{ unownedCount }]] = await connection.query(
    'SELECT COUNT(*) AS unownedCount FROM contacts WHERE user_id IS NULL',
  );

  if (unownedCount > 0) {
    const [users] = await connection.query(
      'SELECT id FROM users ORDER BY id ASC LIMIT 1',
    );
    if (users.length === 0) {
      throw new Error(
        'Create an account before migrating legacy contacts so they can be assigned to an owner.',
      );
    }

    await connection.execute(
      'UPDATE contacts SET user_id = ? WHERE user_id IS NULL',
      [users[0].id],
    );
  }

  const [[{ isNullable }]] = await connection.execute(
    `SELECT IS_NULLABLE AS isNullable
     FROM information_schema.columns
     WHERE table_schema = DATABASE()
       AND table_name = 'contacts'
       AND column_name = 'user_id'`,
  );
  if (isNullable === 'YES') {
    await connection.query(
      'ALTER TABLE contacts MODIFY user_id INT UNSIGNED NOT NULL',
    );
  }

  const [indexes] = await connection.execute(
    `SELECT index_name
     FROM information_schema.statistics
     WHERE table_schema = DATABASE()
       AND table_name = 'contacts'
       AND index_name = 'idx_contacts_user_name'`,
  );
  if (indexes.length === 0) {
    await connection.query(
      'ALTER TABLE contacts ADD INDEX idx_contacts_user_name (user_id, name)',
    );
  }

  const [constraints] = await connection.execute(
    `SELECT constraint_name
     FROM information_schema.table_constraints
     WHERE constraint_schema = DATABASE()
       AND table_name = 'contacts'
       AND constraint_name = 'fk_contacts_user'`,
  );
  if (constraints.length === 0) {
    await connection.query(
      `ALTER TABLE contacts
       ADD CONSTRAINT fk_contacts_user
       FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE`,
    );
  }
}

async function migrate() {
  const connection = await pool.getConnection();
  try {
    await connection.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(100) NOT NULL,
        applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (version)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    );

    await applyInitialSchema(connection);
    if (!(await hasMigration(connection, contactOwnershipVersion))) {
      await ensureContactOwnership(connection);
      await recordMigration(connection, contactOwnershipVersion);
    }
  } finally {
    connection.release();
    await pool.end();
  }
}

migrate().then(
  () => console.log('Database migrations are up to date.'),
  (error) => {
    console.error('Database migration failed:', error.message);
    process.exitCode = 1;
  },
);
