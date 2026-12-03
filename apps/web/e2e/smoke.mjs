import { chromium } from 'playwright';
import { readFile, mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const BASE = process.env.NOVA_BASE_URL ?? 'http://127.0.0.1:12001';
const API = process.env.NOVA_API_URL ?? 'http://127.0.0.1:12001';
const stamp = Date.now().toString(36).slice(-6);

const results = [];
let failures = 0;

function check(name, condition, detail = '') {
  results.push({ name, ok: Boolean(condition), detail });
  if (!condition) failures += 1;
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function api(pathname, options = {}, token) {
  const response = await fetch(`${API}${pathname}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  return { status: response.status, data };
}

async function register(label) {
  const email = `${label}.${stamp}@nova.studio`;
  const username = `${label}_${stamp}`;
  const { status, data } = await api('/api/auth/register', {
    method: 'POST',
    body: { email, username, displayName: `${label[0].toUpperCase()}${label.slice(1)} ${stamp}`, password: 'nova-demo-1234' },
  });
  if (status !== 201 && status !== 200) throw new Error(`register ${label} failed: ${status} ${JSON.stringify(data)}`);
  return { token: data.token, user: data.user, email, username };
}

async function newContext(browser, token) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 950 } });
  await context.addInitScript((value) => {
    try { window.localStorage.setItem('nova.token', value); } catch { /* sandboxed frames */ }
  }, token);
  return context;
}

async function main() {
  await mkdir('/tmp/nova-e2e', { recursive: true });
  const owner = await register('ada');
  const guest = await register('grace');
  console.log(`owner=${owner.username} guest=${guest.username}`);

  const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const context = await newContext(browser, owner.token);
  const page = await context.newPage();
  page.on('pageerror', (error) => console.log('PAGE ERROR:', error.message));
  page.on('console', (message) => { if (message.type() === 'error') console.log('CONSOLE ERROR:', message.text()); });

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'New project' }).first().waitFor();
  check('dashboard loads after auth', await page.getByText('Welcome back, Ada').isVisible());

  await page.getByRole('button', { name: 'New project' }).first().click();
  await page.getByPlaceholder('Checkout flow').fill('E2E Commerce');
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.waitForURL(/\/p\/prj_/, { timeout: 20000 });
  const projectId = page.url().split('/p/')[1];
  check('project created and editor opened', Boolean(projectId), projectId);
  await page.locator('.canvas-screen').waitFor({ timeout: 20000 });
  check('starter canvas renders nodes', (await page.locator('.canvas-screen [data-id]').count()) >= 5);

  await page.locator('.layer-row', { hasText: 'Glassmorphism' }).first().click();
  await page.locator('.sel-box').first().waitFor();
  check('layer selection shows canvas selection box', await page.locator('.sel-box').first().isVisible());
  check('inspector exposes glassmorphism controls', await page.locator('.panel.right').getByText('Glassmorphism', { exact: true }).first().isVisible());

  const before = (await api(`/api/projects/${projectId}`, {}, owner.token)).data.project.doc;
  const beforeScreens = JSON.stringify(before.screens);
  const box = await page.locator('.sel-box').first().boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 46, box.y + box.height / 2 + 28, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(900);
  }
  const afterMove = (await api(`/api/projects/${projectId}`, {}, owner.token)).data.project.doc;
  const afterScreens = JSON.stringify(afterMove.screens);
  check('canvas drag persists a document change', afterScreens !== beforeScreens);

  await page.keyboard.press('Control+z');
  await page.waitForTimeout(800);
  const undone = (await api(`/api/projects/${projectId}`, {}, owner.token)).data.project.doc;
  check('undo restores the previous document state', JSON.stringify(undone.screens) === beforeScreens);
  await page.keyboard.press('Control+Shift+z');
  await page.waitForTimeout(800);
  const redone = (await api(`/api/projects/${projectId}`, {}, owner.token)).data.project.doc;
  check('redo re-applies the change', JSON.stringify(redone.screens) === afterScreens);

  await page.locator('.layer-row', { hasText: 'Glassmorphism' }).first().click();
  const fillInput = page.locator('.panel.right input[placeholder="#rrggbb or $token"]').first();
  await fillInput.fill('#ff2d55');
  await page.waitForTimeout(700);
  const filled = (await api(`/api/projects/${projectId}`, {}, owner.token)).data.project.doc;
  const filledNode = JSON.parse(JSON.stringify(filled)).screens[0].nodes.find((n) => n.name === 'Glassmorphism');
  check('appearance edit persists the new fill', filledNode.style.fill === '#ff2d55', filledNode.style.fill);

  await page.locator('.mode-switch button', { hasText: 'Preview' }).click();
  await page.locator('.preview-frame iframe').waitFor();
  check('preview renders an iframe of the real document', (await page.locator('.preview-frame iframe').count()) === 1);
  check('preview shows the neon blue outline', await page.locator('.preview-frame.neon').isVisible());
  const iframeBefore = await page.locator('.preview-frame iframe').evaluate((el) => el.style.width);
  await page.getByRole('button', { name: 'Tablet', exact: true }).click();
  await page.waitForTimeout(600);
  const iframeAfter = await page.locator('.preview-frame iframe').evaluate((el) => el.style.width);
  check('device preview resizes to tablet dimensions', iframeBefore !== iframeAfter, `${iframeBefore} -> ${iframeAfter}`);
  await page.getByRole('button', { name: 'Custom', exact: true }).click();
  const widthInput = page.locator('.preview-bar input[type="number"]').first();
  await widthInput.fill('500');
  await page.waitForTimeout(500);
  const customWidth = await page.locator('.preview-frame iframe').evaluate((el) => el.style.width);
  check('custom device width applies', customWidth === '500px', customWidth);
  await page.getByRole('button', { name: 'Phone', exact: true }).click();

  await page.locator('.mode-switch button', { hasText: 'Test' }).click();
  const frame = page.frameLocator('.preview-frame iframe');
  await frame.getByText('Start building').waitFor({ timeout: 15000 });
  check('test mode exposes the live document', await frame.getByText('Design without limits.').isVisible());
  await frame.getByText('Start building').click();
  await page.waitForTimeout(600);
  check('test mode navigation switches screens', await frame.getByText('Settings', { exact: true }).first().isVisible());
  await page.getByRole('button', { name: 'Restart' }).click();
  await page.waitForTimeout(500);

  await page.locator('.mode-switch button', { hasText: 'Code' }).click();
  await page.locator('.cm-content').first().waitFor({ timeout: 15000 });
  const codeText = await page.locator('.cm-content').first().innerText();
  check('compose code view renders Kotlin', codeText.includes('package ') && codeText.includes('@Composable'));
  await page.locator('.code-toolbar select').selectOption('html');
  await page.waitForTimeout(600);
  const htmlCode = await page.locator('.cm-content').first().innerText();
  check('format switch regenerates HTML output', htmlCode.includes('<') && htmlCode.toLowerCase().includes('html'));

  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('button', { name: 'Start export' }).click();
  await page.getByText('Export complete').waitFor({ timeout: 120000 });
  const summary = await page.locator('.dialog').innerText();
  console.log('EXPORT DIALOG:', summary.replace(/\n/g, ' | '));
  check('export dialog reports a finished archive', await page.getByRole('button', { name: 'Download ZIP' }).isVisible());
  const downloadPromise = page.waitForEvent('download', { timeout: 30000 });
  await page.getByRole('button', { name: 'Download ZIP' }).click();
  const download = await downloadPromise;
  const zipPath = path.join('/tmp/nova-e2e', 'export.zip');
  await download.saveAs(zipPath);
  const zip = await readFile(zipPath);
  check('downloaded archive is a real ZIP', zip[0] === 0x50 && zip[1] === 0x4b && zip.length > 50000, `${(zip.length / 1024).toFixed(0)} KB`);
  await page.locator('.dialog').getByRole('button', { name: 'Close', exact: true }).last().click();

  const invite = await api(`/api/projects/${projectId}/invitations`, { method: 'POST', body: { identifier: guest.username, role: 'editor' } }, owner.token);
  check('owner can invite a discovered user', invite.status === 201 || invite.status === 200, String(invite.status));
  const invitations = await api('/api/invitations', {}, guest.token);
  const invitationId = invitations.data.invitations.find((entry) => entry.projectId === projectId)?.id;
  const accepted = invitationId ? await api(`/api/invitations/${invitationId}/accept`, { method: 'POST' }, guest.token) : { status: 0 };
  check('invitee can accept the invitation', accepted.status === 200, String(accepted.status));

  const guestContext = await newContext(browser, guest.token);
  const guestPage = await guestContext.newPage();
  await guestPage.goto(`${BASE}/p/${projectId}`, { waitUntil: 'networkidle' });
  await guestPage.locator('.canvas-screen').waitFor({ timeout: 20000 });
  check('collaborator opens the shared project', (await guestPage.locator('.layer-row').count()) > 0);
  await guestPage.waitForTimeout(1500);
  check('presence shows the other collaborator', (await guestPage.locator('.avatar[title*="Ada"]').count()) > 0);

  const guestHtmlBefore = await guestPage.locator('.canvas-screen').innerHTML();
  await page.locator('.mode-switch button', { hasText: 'Design' }).click();
  await page.locator('.layer-row', { hasText: 'Every device' }).first().click();
  const selBox = await page.locator('.sel-box').first().boundingBox();
  if (selBox) {
    await page.mouse.move(selBox.x + selBox.width / 2, selBox.y + selBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(selBox.x + selBox.width / 2 - 30, selBox.y + selBox.height / 2 - 18, { steps: 6 });
    await page.mouse.up();
  }
  let synced = false;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await guestPage.waitForTimeout(250);
    const current = await guestPage.locator('.canvas-screen').innerHTML();
    if (current !== guestHtmlBefore) { synced = true; break; }
  }
  check('live operations reach the collaborator without refresh', synced);

  const guestId = guest.user.id;
  const roleChange = await api(`/api/projects/${projectId}/members/${guestId}`, { method: 'PATCH', body: { role: 'viewer' } }, owner.token);
  check('owner can downgrade a collaborator', roleChange.status === 200, String(roleChange.status));
  const forbidden = await api(`/api/projects/${projectId}/sync`, { method: 'POST', body: { ops: [{ k: 'node.set', id: 'x', path: 'name', value: 'hacked', clock: { site: 'evil', counter: 1 } }] } }, guest.token);
  check('server rejects edits from a viewer', forbidden.status === 403, String(forbidden.status));
  await guestPage.reload({ waitUntil: 'networkidle' });
  await guestPage.locator('.canvas-screen').waitFor({ timeout: 20000 });
  check('viewer UI is read-only', await guestPage.getByText('Read only').first().isVisible());

  const persisted = (await api(`/api/projects/${projectId}`, {}, owner.token)).data.project.doc;
  const persistedNode = JSON.parse(JSON.stringify(persisted)).screens[0].nodes.find((n) => n.name === 'Glassmorphism');
  check('document edits persist on the server', persistedNode.style.fill === '#ff2d55', persistedNode.style.fill);

  const importSource = (await api(`/api/projects/${projectId}`, {}, owner.token)).data.project.doc;
  const importPath = path.join('/tmp', `nova-import-${stamp}.json`);
  await writeFile(importPath, JSON.stringify(importSource));
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  const beforeImport = page.url();
  await page.setInputFiles('input[type=file]', importPath);
  await page.waitForURL((url) => url.toString() !== beforeImport, { timeout: 20000 });
  await page.locator('.canvas-screen').waitFor({ timeout: 20000 });
  check('dashboard imports a JSON document into a new project', (await page.locator('.canvas-screen [data-id]').count()) >= 5, page.url());
  await rm(importPath, { force: true });

  await guestContext.close();
  await context.close();
  await browser.close();

  console.log(`\n${results.length - failures}/${results.length} checks passed`);
  if (failures) process.exitCode = 1;
}

main().catch((error) => {
  console.error('E2E FAILED:', error);
  process.exitCode = 1;
});
