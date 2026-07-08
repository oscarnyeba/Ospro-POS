# Retail ERP — create PostgreSQL user/database and run migrations + seed.
# Usage: .\scripts\setup-db.ps1 -PostgresPassword "your_postgres_password"

param(
  [Parameter(Mandatory = $true)]
  [string]$PostgresPassword,
  [string]$PgBin = "C:\Program Files\PostgreSQL\18\bin"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$sqlFile = Join-Path $root "scripts\setup-postgres.sql"
$psql = Join-Path $PgBin "psql.exe"

if (-not (Test-Path $psql)) {
  throw "psql not found at $psql. Pass -PgBin with your PostgreSQL bin folder."
}

Write-Host "Creating retail_erp user and database..."
$env:PGPASSWORD = $PostgresPassword
& $psql -U postgres -h localhost -f $sqlFile
if ($LASTEXITCODE -ne 0) { throw "PostgreSQL setup failed." }

Write-Host "Running migrations..."
Push-Location (Join-Path $root "server")
npm run db:generate
npm run db:deploy
if ($LASTEXITCODE -ne 0) { throw "Migration failed." }

Write-Host "Seeding default admin user..."
npm run db:seed
if ($LASTEXITCODE -ne 0) { throw "Seed failed." }
Pop-Location

Write-Host ""
Write-Host "Done. Start the app with: npm run dev"
Write-Host "Login: admin / Admin@123"
