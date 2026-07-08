import { spawn } from 'child_process';
import fs from 'fs/promises';
import path from 'path';
import { existsSync } from 'fs';
import { AppError } from '../lib/errors.js';

export function getBackupDirectory(): string {
  if (process.env.BACKUP_DIR) return process.env.BACKUP_DIR;
  if (process.env.APP_DATA_PATH) {
    return path.join(process.env.APP_DATA_PATH, 'backups');
  }
  return path.join(process.cwd(), 'backups');
}

function formatTimestamp(d: Date) {
  return d.toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

function parseDatabaseUrl(url: string) {
  const parsed = new URL(url);
  return {
    host: parsed.hostname,
    port: parsed.port || '5432',
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: parsed.pathname.replace(/^\//, ''),
  };
}

async function findPgDump(): Promise<string | null> {
  if (process.env.PG_DUMP_PATH && existsSync(process.env.PG_DUMP_PATH)) {
    return process.env.PG_DUMP_PATH;
  }

  const candidates = ['pg_dump', 'pg_dump.exe'];
  for (const bin of candidates) {
    try {
      await execCommand(bin, ['--version'], {});
      return bin;
    } catch {
      // try next
    }
  }

  const winRoots = [
    'C:\\Program Files\\PostgreSQL\\16\\bin\\pg_dump.exe',
    'C:\\Program Files\\PostgreSQL\\15\\bin\\pg_dump.exe',
    'C:\\Program Files\\PostgreSQL\\14\\bin\\pg_dump.exe',
  ];
  for (const p of winRoots) {
    if (existsSync(p)) return p;
  }

  return null;
}

function execCommand(
  command: string,
  args: string[],
  options: { env?: NodeJS.ProcessEnv; cwd?: string }
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      env: { ...process.env, ...options.env },
      cwd: options.cwd,
      windowsHide: true,
    });

    let stderr = '';
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });

    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr || `Command failed: ${command}`));
    });
  });
}

export async function listBackups() {
  const dir = getBackupDirectory();
  await fs.mkdir(dir, { recursive: true });
  const files = await fs.readdir(dir);
  const backups = await Promise.all(
    files
      .filter((f) => f.endsWith('.sql') || f.endsWith('.sql.gz'))
      .map(async (filename) => {
        const filepath = path.join(dir, filename);
        const stat = await fs.stat(filepath);
        return {
          filename,
          size: stat.size,
          createdAt: stat.mtime.toISOString(),
        };
      })
  );
  return backups.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function createDatabaseBackup(): Promise<{ filename: string; filepath: string }> {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) throw new AppError(500, 'DATABASE_URL is not configured');

  const pgDump = await findPgDump();
  if (!pgDump) {
    throw new AppError(
      500,
      'pg_dump not found. Install PostgreSQL client tools or set PG_DUMP_PATH in environment.'
    );
  }

  const dir = getBackupDirectory();
  await fs.mkdir(dir, { recursive: true });

  const filename = `retail-erp-backup-${formatTimestamp(new Date())}.sql`;
  const filepath = path.join(dir, filename);
  const db = parseDatabaseUrl(dbUrl);

  const args = [
    '-h',
    db.host,
    '-p',
    db.port,
    '-U',
    db.user,
    '-d',
    db.database,
    '-F',
    'p',
    '-f',
    filepath,
    '--no-owner',
    '--no-acl',
  ];

  await execCommand(pgDump, args, {
    env: { ...process.env, PGPASSWORD: db.password },
  });

  return { filename, filepath };
}

export async function restoreDatabaseBackup(filename: string) {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) throw new AppError(500, 'DATABASE_URL is not configured');

  const filepath = path.join(getBackupDirectory(), path.basename(filename));
  if (!existsSync(filepath)) throw new AppError(404, 'Backup file not found');

  const psql = process.env.PSQL_PATH ?? (process.platform === 'win32' ? 'psql.exe' : 'psql');
  const db = parseDatabaseUrl(dbUrl);

  const args = [
    '-h',
    db.host,
    '-p',
    db.port,
    '-U',
    db.user,
    '-d',
    db.database,
    '-f',
    filepath,
  ];

  await execCommand(psql, args, {
    env: { ...process.env, PGPASSWORD: db.password },
  });
}

export async function deleteBackup(filename: string) {
  const filepath = path.join(getBackupDirectory(), path.basename(filename));
  await fs.unlink(filepath);
}

export function scheduleAutoBackup() {
  if (process.env.ENABLE_AUTO_BACKUP !== 'true') return;

  const hour = Number(process.env.BACKUP_CRON_HOUR ?? '2');
  const runBackup = async () => {
    try {
      console.log('[backup] Running scheduled backup...');
      const result = await createDatabaseBackup();
      console.log(`[backup] Created ${result.filename}`);
    } catch (err) {
      console.error('[backup] Scheduled backup failed:', err);
    }
  };

  const now = new Date();
  const next = new Date(now);
  next.setHours(hour, 0, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);

  const delay = next.getTime() - now.getTime();
  setTimeout(() => {
    runBackup();
    setInterval(runBackup, 24 * 60 * 60 * 1000);
  }, delay);

  console.log(`[backup] Auto-backup scheduled daily at ${hour}:00`);
}
