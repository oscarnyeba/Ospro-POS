# Retail ERP — Windows Installer Guide

## Prerequisites (on target PC)

1. **PostgreSQL 16** (or 14+) — [postgresql.org/download/windows](https://www.postgresql.org/download/windows/)
2. During PostgreSQL setup, note the password for the `postgres` user.
3. Create the application database (pgAdmin or `psql`):

```sql
CREATE USER retail_erp WITH PASSWORD 'your_secure_password';
CREATE DATABASE retail_erp OWNER retail_erp;
GRANT ALL PRIVILEGES ON DATABASE retail_erp TO retail_erp;
```

4. Ensure **pg_dump** and **psql** are available (installed with PostgreSQL). Default path:

`C:\Program Files\PostgreSQL\16\bin\`

---

## Build the installer (development machine)

From the project root:

```powershell
# Install all dependencies
npm install

# Build web + API and pack resources for Electron
npm run pack:desktop

# Create Windows NSIS installer (output in release/)
npm run installer:win
```

Output file:

`release/Retail-ERP-Setup-1.0.0.exe`

---

## Install on Windows

1. Run `Retail-ERP-Setup-1.0.0.exe`
2. Choose install location (default: `C:\Program Files\Retail ERP`)
3. Launch **Retail ERP** from Desktop or Start Menu
4. On first launch:
   - Migrations run automatically
   - Default admin user is seeded
   - Configuration: `%APPDATA%\retail-erp-desktop\.env`

### Default login (first run)

| Field    | Value                 |
|----------|-----------------------|
| Username | `admin`               |
| Password | `Admin@123`           |

Change the password after first login.

---

## Configuration

Edit `%APPDATA%\retail-erp-desktop\.env`:

```env
DATABASE_URL="postgresql://retail_erp:YOUR_PASSWORD@localhost:5432/retail_erp?schema=public"
```

If `pg_dump` is not in PATH, set:

```env
PG_DUMP_PATH=C:\Program Files\PostgreSQL\16\bin\pg_dump.exe
PSQL_PATH=C:\Program Files\PostgreSQL\16\bin\psql.exe
```

---

## Backups

- **Automatic:** Daily at 2:00 AM (configurable via `BACKUP_CRON_HOUR`)
- **Manual:** Settings → Backup (admin / store manager)
- **Location:** `%APPDATA%\retail-erp-desktop\backups\`

---

## Uninstall

Use **Add or Remove Programs**. User data in `%APPDATA%\retail-erp-desktop` is preserved by default.

---

## Troubleshooting

| Issue | Fix |
|-------|-----|
| `Cannot create symbolic link` during `installer:win` | Code signing is disabled in `electron/package.json` (`signAndEditExecutable: false`). If it still fails, enable **Developer Mode** in Windows Settings → System → For developers, or run the build in an elevated terminal. |
| Database connection failed | Verify PostgreSQL service is running and `DATABASE_URL` is correct |
| pg_dump not found | Set `PG_DUMP_PATH` in `.env` |
| Port 4000 in use | Change `PORT` in `.env` |
| Blank window on start | Wait for splash screen; check Windows Firewall for localhost |

The installer is **unsigned**. Windows SmartScreen may warn on first run; choose **More info** → **Run anyway**, or sign the `.exe` with your own code-signing certificate.
