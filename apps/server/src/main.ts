import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { openDatabase } from './db.js';
import { createApp } from './app.js';

const root = resolve(import.meta.dirname, '../../..');
const dataDir = process.env.NOVA_DATA_DIR ?? join(root, 'data');
mkdirSync(dataDir, { recursive: true });

const dbPath = process.env.NOVA_DB ?? join(dataDir, 'nova.db');
const secretFile = join(dataDir, 'jwt-secret');
let secret = process.env.NOVA_JWT_SECRET;
if (!secret) {
  if (existsSync(secretFile)) {
    secret = readFileSync(secretFile, 'utf8').trim();
  } else {
    secret = randomBytes(48).toString('hex');
    writeFileSync(secretFile, secret, { mode: 0o600 });
  }
}

const exportDir = process.env.NOVA_EXPORT_DIR ?? join(dataDir, 'exports');
mkdirSync(exportDir, { recursive: true });

const webDist = process.env.NOVA_WEB_DIST ?? join(root, 'apps/web/dist');
const port = Number(process.env.PORT ?? 12001);
const webOrigin = process.env.NOVA_WEB_ORIGIN ?? `http://localhost:${process.env.NOVA_WEB_PORT ?? 12000}`;

const db = openDatabase(dbPath);
const bundle = createApp({
  db,
  secret: secret!,
  exportDir,
  webOrigin,
  corsOrigin: process.env.NOVA_CORS_ORIGIN ?? '*',
  webDist,
  previewsEnabled: process.env.NOVA_PREVIEWS !== '0',
});

bundle.server.listen(port, () => {
  console.log(`NOVA Studio server listening on http://localhost:${port}`);
  console.log(`  database: ${dbPath}`);
  console.log(`  exports:  ${exportDir}`);
  console.log(`  web dist: ${existsSync(join(webDist, 'index.html')) ? webDist : '(not built — use the Vite dev server)'}`);
});

const shutdown = async () => {
  console.log('Shutting down…');
  await bundle.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
