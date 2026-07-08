-- Retail ERP — local PostgreSQL bootstrap
-- Run as the postgres superuser (pgAdmin Query Tool or psql).

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'retail_erp') THEN
    CREATE USER retail_erp WITH PASSWORD 'retail_erp_dev';
  ELSE
    ALTER USER retail_erp WITH PASSWORD 'retail_erp_dev';
  END IF;
END
$$;

SELECT 'CREATE DATABASE retail_erp OWNER retail_erp'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'retail_erp')\gexec

GRANT ALL PRIVILEGES ON DATABASE retail_erp TO retail_erp;
