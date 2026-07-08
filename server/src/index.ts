import fs from 'fs';
import path from 'path';
import { config } from 'dotenv';
import { createApp } from './app.js';
import { scheduleAutoBackup } from './services/backup.service.js';

const userEnv = process.env.USER_ENV_PATH;
if (userEnv && fs.existsSync(userEnv)) {
  config({ path: userEnv, override: true });
} else {
  config();
}

const port = Number(process.env.PORT) || 4000;
const host = process.env.HOST ?? '127.0.0.1';
const app = createApp();

app.listen(port, host, () => {
  console.log(`Retail ERP API listening on http://${host}:${port}`);
  scheduleAutoBackup();
});
