# OSPRO Solutions Retail ERP

A desktop-ready retail management system for inventory, point of sale, purchasing, reporting, users, roles, stores, and audit logs.

## Technology

- React, TypeScript, Redux Toolkit, and Material UI
- Node.js and Express
- PostgreSQL and Prisma
- Electron for the Windows desktop application

## Requirements

Install the following before you begin:

- [Node.js](https://nodejs.org/) 20 or newer
- npm (included with Node.js)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) for the easiest database setup, or PostgreSQL 16+
- Git

## Install and run

### 1. Clone and install dependencies

```powershell
git clone https://github.com/oscarnyeba/Ospro-POS.git
cd Ospro-POS
npm install
```

### 2. Start PostgreSQL

The recommended option is Docker:

```powershell
npm run db:up
```

Alternatively, with a local PostgreSQL installation on Windows:

```powershell
.\scripts\setup-db.ps1 -PostgresPassword "YOUR_POSTGRES_SUPERUSER_PASSWORD"
```

The local setup script creates the `retail_erp` database and user, applies migrations, and seeds the initial data.

### 3. Configure the server

```powershell
Copy-Item server\.env.example server\.env
```

Review `server/.env` and change `JWT_SECRET` before using the application outside local development. If you are not using the included Docker database, update `DATABASE_URL` too.

### 4. Prepare the database

If you started PostgreSQL with Docker, run:

```powershell
npm run db:setup
```

The local PostgreSQL setup script from step 2 already performs this step.

### 5. Start the application

```powershell
npm run dev
```

Open:

- Web application: <http://localhost:5173>
- API health check: <http://localhost:4000/api/health>

### Default sign-in

| Field | Value |
| --- | --- |
| Username | `admin` |
| Password | `Admin@123` |
| Email | `admin@retailerp.local` |

Change the default password after your first sign-in.

## Desktop development

To run the API, web app, and Electron desktop shell together:

```powershell
npm run dev:desktop
```

## Build

Build the web client and server:

```powershell
npm run build
```

Create the Windows installer:

```powershell
npm run installer:win
```

The installer is written to `release/`. See [Windows installer documentation](docs/WINDOWS_INSTALLER.md) for production packaging and database configuration.

## Main features

- Product variants and stock by store
- Departments and suppliers
- Purchase orders and stock transfers
- Stock counts, adjustments, and reorder alerts
- Cashier shifts, sales, payments, receipts, returns, and voids
- Sales, profit, inventory, transfer, supplier, and activity reports
- PDF and Excel exports
- User, role, permission, store, and audit-log management
- Database backup and restore

## Useful commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the API and web app |
| `npm run dev:desktop` | Start the complete desktop development environment |
| `npm run db:up` | Start PostgreSQL with Docker |
| `npm run db:setup` | Apply development migrations and seed data |
| `npm run db:deploy` | Apply production migrations |
| `npm run build` | Build the client and server |
| `npm run installer:win` | Create the Windows installer |

## Project structure

```text
client/              React web application
server/              Express API and Prisma schema
electron/            Electron desktop shell
scripts/             Database and packaging scripts
docs/                Additional documentation
docker-compose.yml   Local PostgreSQL service
```

## Troubleshooting

- If sign-in returns an internal server error, open the API health check and confirm that the database reports as connected.
- If Prisma reports authentication error `P1000`, make sure the username and password in `DATABASE_URL` match PostgreSQL.
- If the desktop app cannot sign in, verify PostgreSQL is running and check `%APPDATA%\retail-erp-desktop\.env`.

## License

Proprietary. Internal use only.
