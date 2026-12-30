import { projectUrl, publishableKey } from './config.js';

const root = new URL('../', import.meta.url);
const local = ['127.0.0.1', 'localhost'].includes(root.hostname);
const staging = root.href === 'https://darko986.github.io/biti_zdrav_staging/';
export const ready = (local || staging) &&
  /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(projectUrl) &&
  /^sb_publishable_[\w-]+$/.test(publishableKey);

const key = 'bz-staging:' + projectUrl;
export const token = () => sessionStorage.getItem(key);

// Supabase Auth + PostgREST. U kartici čuvamo samo kratkotrajni pristupni token.
export async function request(path, { method = 'GET', data, access = token() } = {}) {
  if (!ready || (!access && !path.startsWith('/auth/v1/token?'))) {
    throw new Error('Prijava nije dostupna.');
  }
  const headers = { apikey: publishableKey };
  if (access) headers.Authorization = 'Bearer ' + access;
  if (data) headers['Content-Type'] = 'application/json';
  if (path.startsWith('/rest/v1/') && method !== 'GET') headers.Prefer = 'return=representation';
  const response = await fetch(projectUrl + path, {
    method, headers, body: JSON.stringify(data), cache: 'no-store',
    redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw Object.assign(new Error('Zahtjev nije uspio.'), { status: response.status, code: payload.code });
  }
  if (response.status !== 204) return response.json();
}

export async function signIn(email, password) {
  const result = await request('/auth/v1/token?grant_type=password', {
    method: 'POST', access: null, data: { email, password }
  });
  if (!result?.access_token || !result.expires_in) throw new Error('Neispravna sesija.');
  sessionStorage.setItem(key, result.access_token);
  sessionStorage.setItem(key + ':expires', String(Date.now() + result.expires_in * 1000));
}

export const remaining = () => Number(sessionStorage.getItem(key + ':expires')) - Date.now();

export async function signOut(reason = '') {
  const access = token();
  sessionStorage.removeItem(key);
  sessionStorage.removeItem(key + ':expires');
  if (access && reason !== 'expired') {
    try {
      await request('/auth/v1/logout?scope=local', { method: 'POST', access });
    } catch {
      // Lokalna sesija je već uklonjena. Nema sačuvanog tokena za obnovu.
    }
  }
  location.replace('../login/' + (reason ? '?' + reason : ''));
}
