import fs from 'fs';
import path from 'path';

export interface SystemSettings {
  appName: string;
  currencyCode: string;
  currencySymbol: string;
}

const DEFAULT_SETTINGS: SystemSettings = {
  appName: 'OSPRO SOLUTIONS',
  currencyCode: 'USD',
  currencySymbol: '$',
};

function getSettingsFilePath(): string {
  const appDataPath = process.env.APP_DATA_PATH;
  if (appDataPath) {
    return path.join(appDataPath, 'settings.json');
  }
  return path.resolve(process.cwd(), 'settings.json');
}

let cachedSettings: SystemSettings | null = null;

export function getSettings(): SystemSettings {
  if (cachedSettings) {
    return cachedSettings;
  }

  const filePath = getSettingsFilePath();
  try {
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, 'utf8');
      cachedSettings = { ...DEFAULT_SETTINGS, ...JSON.parse(data) };
      return cachedSettings!;
    }
  } catch (err) {
    console.error('Error reading settings file, using defaults:', err);
  }

  // If file doesn't exist, try to write the defaults
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(DEFAULT_SETTINGS, null, 2), 'utf8');
  } catch (err) {
    console.error('Error creating default settings file:', err);
  }

  cachedSettings = DEFAULT_SETTINGS;
  return cachedSettings;
}

export function updateSettings(newSettings: Partial<SystemSettings>): SystemSettings {
  const current = getSettings();
  const updated = {
    ...current,
    ...newSettings,
  };

  const filePath = getSettingsFilePath();
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(updated, null, 2), 'utf8');
    cachedSettings = updated;
  } catch (err) {
    console.error('Error writing settings file:', err);
    throw err;
  }

  return updated;
}
