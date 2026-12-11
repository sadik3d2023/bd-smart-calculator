import { test } from 'node:test';
import assert from 'node:assert/strict';

// Minimal browser stand-ins so the modules load under Node.
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const sess = new Map();
globalThis.sessionStorage = { getItem: (k) => (sess.has(k) ? sess.get(k) : null), setItem: (k, v) => sess.set(k, String(v)), removeItem: (k) => sess.delete(k) };

const drive = await import('../js/drive.js');
const store = await import('../js/store.js');

test('list query searches only the hidden app folder for our file', () => {
  const u = decodeURIComponent(drive.listUrl());
  assert.ok(u.startsWith('https://www.googleapis.com/drive/v3/files?spaces=appDataFolder'));
  assert.ok(u.includes("name = 'hisab-one-backup.json' and trashed = false"));
});

test('multipart body places the file in appDataFolder', () => {
  const b = drive.multipartBody('{"a":1}');
  assert.ok(b.includes('"parents":["appDataFolder"]'));
  assert.ok(b.endsWith(`--${drive.BOUNDARY}--`));
  assert.ok(b.includes('\r\n\r\n{"a":1}\r\n'));
});

test('scope is only the app folder and the client id is the public web id', () => {
  assert.equal(drive.SCOPE, 'https://www.googleapis.com/auth/drive.appdata');
  assert.match(drive.CLIENT_ID, /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/);
});

test('backups never contain the Google account, PIN or AI key, and restore keeps them', async () => {
  store.saveSettings({ driveEmail: 'a@b.com', driveName: 'A', driveHash: 'x', pinHash: 'p', aiKey: 'k', googleOffered: true });
  const { text, sum } = await store.backupSnapshot();
  const inner = JSON.parse(JSON.parse(text).data);
  for (const k of ['driveEmail', 'driveName', 'driveHash', 'pinHash', 'aiKey', 'googleOffered']) assert.ok(!(k in inner.settings), k);
  const again = await store.backupSnapshot();
  assert.equal(again.sum, sum, 'same data gives the same checksum');
  store.saveSettings({ driveLast: 123 });
  assert.equal((await store.backupSnapshot()).sum, sum, 'drive bookkeeping does not change the checksum');
  await store.restoreBackup(text);
  assert.equal(store.settings.driveEmail, 'a@b.com');
  assert.equal(store.settings.pinHash, 'p');
});

test('without a token, Drive calls ask for sign-in and auto backup stays quiet', async () => {
  assert.equal(drive.hasToken(), false);
  await assert.rejects(drive.remoteInfo(), (e) => e.code === 401);
  await drive.autoBackup(); // must not throw
});

test('nightly backup: next midnight and whether last night was missed', () => {
  const now = new Date(2026, 11, 11, 16, 2).getTime();
  assert.equal(drive.nextMidnight(now), new Date(2026, 11, 12, 0, 0).getTime());
  assert.equal(drive.nextMidnight(new Date(2026, 11, 31, 23, 59).getTime()), new Date(2027, 0, 1).getTime());
  assert.equal(drive.nightlyDue(new Date(2026, 11, 11, 1, 0).getTime(), now), false, 'backed up after midnight today');
  assert.equal(drive.nightlyDue(new Date(2026, 11, 10, 23, 0).getTime(), now), true, 'last backup was yesterday');
  assert.equal(drive.nightlyDue(0, now), true);
});
