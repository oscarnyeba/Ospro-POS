/**
 * Prepares desktop-bundle/ for electron-builder extraResources.
 * Run from repo root: node scripts/prepare-desktop.mjs
 */
import { execSync } from 'child_process';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const bundleRoot = path.join(root, 'desktop-bundle');
const serverBundle = path.join(bundleRoot, 'server');
const clientBundle = path.join(bundleRoot, 'client', 'dist');

function run(cmd, cwd = root) {
  console.log(`> ${cmd}`);
  execSync(cmd, { cwd, stdio: 'inherit', shell: true });
}

async function copyDir(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  await fs.cp(src, dest, { recursive: true });
}

async function writeServerPackageJson() {
  const pkg = JSON.parse(await fs.readFile(path.join(root, 'server/package.json'), 'utf8'));
  const production = {
    name: 'retail-erp-server',
    version: pkg.version,
    type: 'module',
    main: 'dist/index.js',
    dependencies: pkg.dependencies,
  };
  await fs.writeFile(
    path.join(serverBundle, 'package.json'),
    JSON.stringify(production, null, 2)
  );
}

async function main() {
  console.log('Building Retail ERP desktop bundle...\n');

  run('npm run build -w client');
  run('npm run build -w server');

  await fs.rm(bundleRoot, { recursive: true, force: true });
  await fs.mkdir(serverBundle, { recursive: true });

  await copyDir(path.join(root, 'server/dist'), path.join(serverBundle, 'dist'));
  await copyDir(path.join(root, 'server/prisma'), path.join(serverBundle, 'prisma'));
  await writeServerPackageJson();

  await copyDir(path.join(root, 'client/dist'), clientBundle);

  await fs.copyFile(
    path.join(root, 'electron/default.env.template'),
    path.join(bundleRoot, 'default.env.template')
  );

  console.log('\nInstalling production server dependencies...');
  run('npm install --omit=dev', serverBundle);

  const schemaPath = path.join(serverBundle, 'prisma', 'schema.prisma');
  run(`npx prisma generate --schema="${schemaPath}"`, root);

  const bundleModules = path.join(serverBundle, 'node_modules');
  await fs.mkdir(path.join(bundleModules, '@prisma'), { recursive: true });
  await fs.cp(path.join(root, 'node_modules', '.prisma'), path.join(bundleModules, '.prisma'), {
    recursive: true,
  });
  await fs.cp(
    path.join(root, 'node_modules', '@prisma', 'client'),
    path.join(bundleModules, '@prisma', 'client'),
    { recursive: true }
  );

  console.log('\nCompiling database seed script...');
  const seedOut = path.join(serverBundle, 'prisma', 'seed.js');
  run(
    `npx esbuild "${path.join(root, 'server/prisma/seed.ts')}" --platform=node --format=esm --outfile="${seedOut}" --packages=external`
  );

  console.log('\nDesktop bundle ready at:', bundleRoot);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
