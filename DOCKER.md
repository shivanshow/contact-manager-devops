# Docker Compose setup

This guide runs the React application, Express API, and MySQL database as three Compose services.

## Architecture

The browser connects to Nginx in the `client` container on port 80. Nginx serves the built React application and proxies `/api/` requests to the `server` container. Express accesses MySQL at `mysql:3306` over a dedicated Compose bridge network. The database has no host port mapping; the browser never connects directly to MySQL.

```text
Browser -> localhost:80 -> Nginx -> React static files
                              |
                              +-> Express API -> MySQL -> mysql_data volume
```

## Prerequisites

- Docker Engine and the Docker Compose plugin (`docker compose`).
- Host port 80 available. If it is occupied, change the left-hand port in the `client` service's `ports` setting in `docker-compose.yml`.

The Dockerfiles use official Node.js, Nginx, and MySQL images. The backend runs on Node.js 22; MySQL uses the 8.4 LTS series.

## Configure environment

Create a private root `.env` file from the tracked template:

```sh
cp .env.example .env
```

Set strong, unique values for `MYSQL_PASSWORD` and `MYSQL_ROOT_PASSWORD`. `MYSQL_DATABASE` and `MYSQL_USER` default to `contact_manager`. `COOKIE_SECURE=false` allows session cookies over local HTTP at `http://localhost`; set it to `true` when the service is behind HTTPS. Do not commit `.env`.

Compose passes the database settings only to MySQL and the backend. MySQL 8.4 uses `caching_sha2_password`; the backend permits MySQL2's public-key retrieval for its initial authentication over the private Compose network. The database is not published to the host. For deployments where untrusted workloads can join that network, configure verified TLS for the database connection instead of enabling public-key retrieval. Vite uses same-origin relative `/api/...` URLs; database credentials are never included in the frontend build.

For an AWS deployment, do not store production secrets in a committed file or baked image. Use an appropriate secret manager or protected deployment environment and enable secure cookies behind HTTPS.

## Build and start

From the repository root:

```sh
# Build images
docker compose build

# Start services
docker compose up -d

# List running services
docker compose ps

# View logs
docker compose logs -f

# View logs for a specific service
docker compose logs -f server
```

Open <http://localhost>. The API health check is <http://localhost/api/health>. Contact routes such as `/api/contacts` require a signed-in session; requests without one correctly return `401`.

The backend runs the existing versioned migration command before its production start script. Compose waits for the MySQL health check before starting the backend, then waits for the backend health check before starting Nginx.

## Stop and persistence

Stop the services without deleting database data:

```sh
docker compose down
```

MySQL stores its data in the named `mysql_data` volume, which remains after containers stop or are removed. A later `docker compose up -d` reuses that data.

On a new volume, the official MySQL entrypoint executes `server/db/schema.sql` from its initialization directory. Initialization scripts run only when MySQL initializes an empty data directory. They are not re-run on an existing volume; the backend's versioned migrations handle schema changes when it starts.

To deliberately reset the development database and erase all database data, run:

```sh
docker compose down -v
```

**Warning:** `-v` deletes the `mysql_data` volume and all contacts, accounts, and sessions stored in it. This is irreversible unless you have a backup. Do not use this command when you intend to preserve data.

## Tests

These are the existing project test/build commands:

```sh
npm test --prefix server
npm test --prefix client
npm run build --prefix client
```

Backend tests use in-memory repositories and do not require a local MySQL service. Compose configuration and image checks:

```sh
docker compose config
docker compose build
```

## Troubleshooting

- **Compose says a required password is missing:** create root `.env` from `.env.example` and set both password variables.
- **Port 80 is already in use:** stop the conflicting service or change the host-side port in `client.ports`; continue to access the new port.
- **Backend is waiting or restarting:** inspect `docker compose logs -f mysql server`. MySQL must become healthy, and the backend migration must complete before Express starts.
- **API returns 502 during startup:** wait for the services to become healthy and check `docker compose ps` and the server logs.
- **Login/signup appears not to persist over local HTTP:** leave `COOKIE_SECURE=false` for local HTTP. For HTTPS deployments, set it to `true`.
- **Schema changes do not appear on an existing database:** initialization scripts only run on an empty data directory. Use a versioned backend migration for existing data; do not remove the volume to force initialization.
- **Database contents disappeared:** check that Compose is using the expected project and `mysql_data` volume. Avoid `docker compose down -v` unless you intend to erase the database.

## Development and deployment notes

The production frontend container serves the Vite build through Nginx; it does not run the Vite development server. For local development without Docker, follow the existing setup in [README.md](./README.md).

The Compose setup is a foundation for CI image builds, a registry such as Docker Hub or Amazon ECR, and EC2 deployment. Put TLS termination in front of Nginx and use managed secrets for production. It intentionally does not introduce orchestration or infrastructure-management systems.
