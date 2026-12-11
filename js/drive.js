// Optional backup to the user's own Google Drive, in the hidden app folder only this app can open (scope drive.appdata).
// Nothing is sent until the user signs in with Google and approves on Google's own screen. No server, no API key, no secret:
// the OAuth client ID below is public by design. Google Identity Services is loaded only when the user taps Sign in.
import { settings, saveSettings, backupSnapshot, restoreBackup } from './store.js';

export const CLIENT_ID = '223618355730-e0a22l56jnabo8lkcd518pa7arl7r0c2.apps.googleusercontent.com';
export const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
export const FILE_NAME = 'hisab-one-backup.json';
export const BOUNDARY = 'hisab-one-boundary-7f3a';
const API = 'https://www.googleapis.com';
const TOKEN_KEY = 'bdsc.driveToken';

export const listUrl = () => `${API}/drive/v3/files?spaces=appDataFolder&fields=${encodeURIComponent('files(id,modifiedTime,size)')}&q=${encodeURIComponent(`name = '${FILE_NAME}' and trashed = false`)}`;
export const multipartBody = (content) =>
  `--${BOUNDARY}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
  JSON.stringify({ name: FILE_NAME, parents: ['appDataFolder'], mimeType: 'application/json' }) + '\r\n' +
  `--${BOUNDARY}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` + content + `\r\n--${BOUNDARY}--`;

export class DriveError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

// Access tokens last about an hour; kept only for this tab session.
function token() {
  try { const t = JSON.parse(sessionStorage.getItem(TOKEN_KEY)); return t && t.exp > Date.now() + 60_000 ? t.t : null; } catch { return null; }
}
const saveToken = (t, sec) => { try { sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ t, exp: Date.now() + (sec || 3600) * 1000 })); } catch { /* private mode */ } };
export const hasToken = () => !!token();

let gisPromise;
function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  gisPromise ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => res(); s.onerror = () => { gisPromise = null; rej(new DriveError(0, 'LOAD')); };
    document.head.appendChild(s);
  });
  return gisPromise;
}

/** Loads Google's script early (on screens that offer sign-in) so the window opens directly from the tap. */
export const preload = () => { loadGis().catch(() => {}); };

// iPhone/iPad browsers and apps added to the home screen often cannot hear back from Google's pop-up window,
// so the sign-in would wait forever. There the whole page goes to Google and comes back instead (redirect).
const STATE_KEY = 'bdsc.oauthState';
export const redirectUri = (loc = location) => loc.origin + loc.pathname.replace(/index\.html$/, '');
export function needsRedirect(nav = navigator, win = window) {
  const ios = /iPad|iPhone|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  const standalone = nav.standalone === true || win.matchMedia?.('(display-mode: standalone)').matches;
  return ios || !!standalone;
}
export function authUrl(state, uri = redirectUri()) {
  const q = new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: uri, response_type: 'token', scope: SCOPE,
    include_granted_scopes: 'true', state, prompt: settings.driveEmail ? 'select_account' : 'consent' });
  if (settings.driveEmail) q.set('login_hint', settings.driveEmail);
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + q;
}
/** Reads Google's answer from the address after a redirect sign-in. Returns {ok} / {error} / null (not a sign-in return). */
export function parseRedirect(hash, expectedState) {
  if (!hash || !/[#&](access_token|error)=/.test(hash)) return null;
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  if (!expectedState || p.get('state') !== expectedState) return { error: 'STATE' };
  if (p.get('error')) return { error: p.get('error') };
  if (!(p.get('scope') || '').split(' ').includes(SCOPE)) return { error: 'SCOPE' };
  return { ok: true, token: p.get('access_token'), expires: Number(p.get('expires_in')) || 3600 };
}
let redirectResult = null;
try {
  const expected = localStorage.getItem(STATE_KEY);
  redirectResult = parseRedirect(location.hash, expected);
  if (redirectResult) {
    localStorage.removeItem(STATE_KEY);
    history.replaceState(null, '', location.pathname + location.search); // drop the token from the address bar
    if (redirectResult.ok) saveToken(redirectResult.token, redirectResult.expires);
  }
} catch { /* storage blocked */ }
/** True when the page has just come back from Google's sign-in. */
export const cameBackFromGoogle = () => !!redirectResult;
/** Finishes a redirect sign-in. Resolves with {email, name}; throws DriveError(-1) if it was cancelled. */
export async function finishRedirect() {
  const r = redirectResult; redirectResult = null;
  if (!r?.ok) throw new DriveError(-1, r?.error || 'CANCELLED');
  return saveAccount();
}

/** Opens Google's sign-in and permission window. Must be called from a tap. Resolves with {email, name}.
 *  On iPhone/iPad and home-screen apps the page goes to Google instead, and this promise never settles:
 *  the result arrives through finishRedirect() when the page comes back. */
export async function signIn() {
  if (needsRedirect()) {
    const state = crypto.getRandomValues(new Uint32Array(4)).join('-');
    localStorage.setItem(STATE_KEY, state);
    location.assign(authUrl(state));
    return new Promise(() => {});
  }
  await loadGis();
  const t = await new Promise((res, rej) => {
    let done = false;
    const finish = (f) => (v) => { if (done) return; done = true; window.removeEventListener('focus', onFocus); f(v); };
    const ok = finish(res), fail = finish(rej);
    // Some browsers never report a closed pop-up: once this window has focus again and Google stays silent, stop waiting.
    const onFocus = () => setTimeout(() => fail(new DriveError(-1, 'CLOSED')), 4000);
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID, scope: SCOPE, hint: settings.driveEmail || undefined,
      callback: (r) => (r.error ? fail(new DriveError(-1, r.error)) : ok(r)),
      error_callback: (e) => fail(new DriveError(-1, e?.type || 'CANCELLED')),
    });
    client.requestAccessToken({ prompt: settings.driveEmail ? '' : 'consent' });
    setTimeout(() => window.addEventListener('focus', onFocus), 500);
  });
  if (!window.google.accounts.oauth2.hasGrantedAllScopes(t, SCOPE)) throw new DriveError(-1, 'SCOPE');
  saveToken(t.access_token, Number(t.expires_in));
  return saveAccount();
}

async function saveAccount() {
  const me = await call('GET', `${API}/drive/v3/about?fields=${encodeURIComponent('user(displayName,emailAddress)')}`);
  const email = me?.user?.emailAddress; if (!email) throw new DriveError(0, 'NO_USER');
  saveSettings({ driveEmail: email, driveName: me.user.displayName || null });
  return { email, name: me.user.displayName || null };
}

async function call(method, url, body, type, raw = false) {
  const t = token(); if (!t) throw new DriveError(401, 'AUTH');
  const res = await fetch(url, { method, headers: { Authorization: 'Bearer ' + t, ...(body != null ? { 'Content-Type': type || 'application/json' } : {}) }, body });
  if (res.status === 401) { sessionStorage.removeItem(TOKEN_KEY); throw new DriveError(401, 'AUTH'); }
  if (!res.ok) { let m = 'HTTP ' + res.status; try { m = (await res.json()).error?.message || m; } catch { /* not JSON */ } throw new DriveError(res.status, m); }
  if (res.status === 204) return null;
  return raw ? res.text() : res.json();
}

export async function remoteInfo() { const r = await call('GET', listUrl()); return r?.files?.[0] || null; }

/** Uploads the current backup; with force=false skips when nothing changed. Returns true when uploaded. */
export async function backupNow(force = true) {
  if (!settings.driveEmail) return false;
  const { text, sum } = await backupSnapshot();
  if (!force && sum === settings.driveHash) return false;
  const f = await remoteInfo();
  if (!f) await call('POST', `${API}/upload/drive/v3/files?uploadType=multipart&fields=id`, multipartBody(text), `multipart/related; boundary=${BOUNDARY}`);
  else await call('PATCH', `${API}/upload/drive/v3/files/${f.id}?uploadType=media&fields=id`, text, 'application/json; charset=UTF-8');
  saveSettings({ driveLast: Date.now(), driveHash: sum });
  return true;
}

let autoBusy = false;
/** Quiet backup while the Google session is valid: at most every 5 minutes and only if something changed. */
export async function autoBackup() {
  if (autoBusy || !settings.driveEmail || !settings.driveAuto || !token()) return;
  if (settings.driveLast && Date.now() - settings.driveLast < 5 * 60_000) return;
  autoBusy = true;
  try { await backupNow(false); } catch { /* try again later */ } finally { autoBusy = false; }
}

/** Next local midnight after `now` (ms). */
export const nextMidnight = (now = Date.now()) => { const d = new Date(now); d.setHours(24, 0, 0, 0); return d.getTime(); };
/** True when the last Drive backup was before the most recent midnight. */
export const nightlyDue = (last, now = Date.now()) => { const d = new Date(now); d.setHours(0, 0, 0, 0); return !last || last < d.getTime(); };

let nightTimer;
/** Daily 12 AM backup while the page is open, plus a catch-up on load if last night's was missed.
 *  A browser can't run anything while the page is closed, and Google's sign-in lasts about an hour there. */
export function startNightly() {
  clearTimeout(nightTimer);
  const run = async () => {
    if (settings.driveEmail && settings.driveNightly && token() && nightlyDue(settings.driveLast)) { try { await backupNow(false); } catch { /* next time */ } }
  };
  run();
  nightTimer = setTimeout(() => { run().finally(startNightly); }, Math.min(nextMidnight() - Date.now() + 1000, 2 ** 31 - 1));
}

/** Downloads the Drive backup and replaces this browser's data with it. Returns the count, or null if none. */
export async function restore() {
  const f = await remoteInfo(); if (!f) return null;
  const text = await call('GET', `${API}/drive/v3/files/${f.id}?alt=media`, undefined, undefined, true);
  const n = await restoreBackup(text);
  const { sum } = await backupSnapshot();
  saveSettings({ driveHash: sum, driveLast: Date.now() });
  return n;
}

export async function deleteRemote() {
  const f = await remoteInfo(); if (!f) return false;
  await call('DELETE', `${API}/drive/v3/files/${f.id}`);
  saveSettings({ driveLast: 0, driveHash: null });
  return true;
}

/** Removes the app's Google access and forgets the account here. The Drive file stays. */
export async function signOut() {
  const t = token();
  if (t) { try { await loadGis(); await new Promise((res) => window.google.accounts.oauth2.revoke(t, res)); } catch { /* offline */ } }
  try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
  saveSettings({ driveEmail: null, driveName: null, driveLast: 0, driveHash: null });
}
