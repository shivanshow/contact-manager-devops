# kept

A small, personal address book built with React, Express, and MySQL. Kept gives each account a private place to create, edit, and remove contacts, with room for an email, phone number, and notes.

## Requirements

- Node.js 20 or newer and npm.
- MySQL 8 or newer.
- Docker Engine with the Docker Compose plugin (for the containerized setup).

## Run with Docker Compose

The recommended containerized setup, its architecture, database persistence, and troubleshooting steps are documented in [DOCKER.md](./DOCKER.md). Quick start:

```sh
cp .env.example .env
# Set MYSQL_PASSWORD and MYSQL_ROOT_PASSWORD in .env.
docker compose build
docker compose up -d
```

Open <http://localhost>. The API is available through the same address under `/api`; MySQL is not published to the host.

## Setup

### 1. Create the database and application user

Connect to MySQL with an administrator account:

```sh
mysql -u root -p
```

Create a database and a dedicated account. Replace the sample password with a strong local password:

```sql
CREATE DATABASE contact_manager
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
CREATE USER 'contact_manager'@'localhost' IDENTIFIED BY 'replace-with-a-local-password';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
  ON contact_manager.* TO 'contact_manager'@'localhost';
```

For an existing database, grant the additional migration privileges to the configured DB user using the admin account:

```sql
GRANT CREATE, ALTER, INDEX, REFERENCES
  ON contact_manager.* TO 'contact_manager'@'localhost';
```

### 2. Configure the server

```sh
cp server/.env.example server/.env
```

Edit `server/.env` and set `DB_PASSWORD` to the password created above.

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3002` | Express API port |
| `DB_HOST` | `localhost` | MySQL host |
| `DB_PORT` | `3306` | MySQL port |
| `DB_USER` | `contact_manager` | MySQL application user |
| `DB_PASSWORD` | empty | MySQL application password |
| `DB_NAME` | `contact_manager` | MySQL database name |

Keep `server/.env` private; it is ignored by Git. `.env.example` contains placeholders only.

### 3. Install dependencies

From the repository root:

```sh
npm ci --prefix server
npm ci --prefix client
```

### 4. Create or update the database schema

Run the versioned migration command from the repository root:

```sh
npm run migrate --prefix server
```

It creates the tables on a new database and upgrades the original contacts table. On upgrade, existing unowned contacts are assigned to the first account.

### 5. Start the application

Run the API and frontend in separate terminals:

```sh
npm run dev --prefix server
```

```sh
npm run dev --prefix client
```

Open <http://localhost:5173>. Vite forwards `/api` requests to Express at `http://localhost:3002`.

## Using kept

The home page introduces the address book. Create an account with your name, email, and a password of at least 10 characters, or sign in to an existing account. Once signed in, add a person, edit their details, or remove them after confirmation. Use **Sign out** to end the current session.

Sessions use random, server-side tokens stored as SHA-256 hashes and are sent in an `HttpOnly`, `SameSite=Lax` cookie. Passwords are stored as salted scrypt hashes. Contacts are scoped to their owner; one account cannot read or change another account's records.

## Contact fields

- `name` — required, up to 255 characters.
- `email` — optional, validated when provided, up to 254 characters.
- `phone` — optional, up to 50 characters.
- `notes` — optional, up to 10,000 characters.

The API trims provided text values and returns empty optional fields as `null`. Contact responses include numeric `id`, `createdAt`, and `updatedAt` values.

## API

All endpoints are served under `/api`. Contact and auth request bodies use JSON. Errors have the shape `{"error":"message"}`.

### Authentication

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/signup` | Create an account and sign in |
| `POST` | `/api/auth/login` | Sign in |
| `GET` | `/api/auth/me` | Return the current user |
| `POST` | `/api/auth/logout` | Revoke the current session |

Sign-up accepts `{"name":"Ada Lovelace","email":"ada@example.com","password":"a long password"}` and returns `201` with the user and a session cookie. Login accepts email and password. Invalid credentials return `401`; an email already in use returns `409`. Passwords must be between 10 and 128 characters.

### Contacts

All contact endpoints require a signed-in session. An unauthenticated request returns `401`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/contacts` | List the signed-in user's contacts |
| `GET` | `/api/contacts/:id` | Read one owned contact |
| `POST` | `/api/contacts` | Create a contact |
| `PUT` | `/api/contacts/:id` | Replace a contact's fields |
| `DELETE` | `/api/contacts/:id` | Delete a contact (`204`, no body) |

The create and update endpoints accept `name`, `email`, `phone`, and `notes`. A supplied email must be valid. Contacts that do not belong to the signed-in user return `404`.

### Health check

`GET /api/health` returns `{"status":"ok"}`.

## Existing database upgrade

For an older database, first grant the configured database user the migration privileges above, then run:

```sh
npm run migrate --prefix server
```

The migration adds contact ownership and assigns old contacts to the first account. It is safe to run again; applied migration versions are recorded in `schema_migrations`.

## Verification

Run the server API/repository tests and client interaction tests from the repository root:

```sh
npm test --prefix server
npm test --prefix client
npm run build --prefix client
```

Server tests use in-memory repositories and need no running MySQL instance. Client tests cover account entry points and contact management flows. To verify MySQL persistence, configure `server/.env`, run the migrations, start both services, then create an account and contact in the browser.
