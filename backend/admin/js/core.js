// Chronoscope core: shared state, DOM building, formatting, the API client and toasts.
// Log text comes from browsers and is untrusted: the DOM is only ever built with
// createElement and text nodes, never parsed from strings.

export const TOKEN_KEY = 'chronoscope.token';
/**
 * Where the API lives, from where the console is served: '' at /admin/,
 * '/api' at /api/admin/ behind the reverse proxy (which strips /api before the backend).
 */
export const BASE = location.pathname.replace(/\/admin(\/.*)?$/, '');
const LOCALE = 'en-GB';

/** What every view shares. Each view module adds its own fields. */
export const state = {
  hours: 168,
  view: 'log',
  component: null,
  range: null,
  stats: null,
  cursor: -1,
  ribbonCursor: -1,
  live: true,
  missed: 0,
};

/**
 * Cross-view links, filled in by the view modules that provide them
 * (openIncident, openTrace, openPlayer, filterRequest). A missing one hides its button.
 */
export const links = {};

// ---------- DOM helpers ----------

export const $ = (selector, root = document) => root.querySelector(selector);

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key === 'style') for (const [prop, v] of Object.entries(value)) el.style.setProperty(prop, v);
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
    else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

export const tag = (text, cls = '') => h('span', { class: `tag ${cls}` }, text);

export const fact = (label, value, small) => h('div', {}, h('dt', {}, label), h('dd', {}, value, small ? h('small', {}, small) : null));

// ---------- Formatting ----------

export const fmtTime = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
export const fmtShortTime = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' });
export const fmtDay = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric' });
export const fmtFull = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });

export function ago(iso) {
  const seconds = (Date.parse(iso) - Date.now()) / 1000;
  const abs = Math.abs(seconds);
  if (abs < 45) return 'just now';
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), 'hour');
  return rtf.format(Math.round(seconds / 86400), 'day');
}

export const withKey = (label, key) => [label, ' ', h('kbd', { 'aria-hidden': 'true' }, key)];
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const short = (text, max = 90) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

// ---------- API ----------

const tokenListeners = new Set();
/** Called after the admin enters a new token (the live stream reconnects with it). */
export const onToken = (listener) => tokenListeners.add(listener);

let tokenPrompt = null;

function askToken() {
  if (tokenPrompt) return tokenPrompt;
  const dialog = $('#token-dialog');
  const form = $('#token-form');
  const input = $('#token-input');
  tokenPrompt = new Promise((resolve) => {
    const onSubmit = (event) => {
      event.preventDefault();
      const token = input.value.trim();
      if (!token) return;
      sessionStorage.setItem(TOKEN_KEY, token);
      form.removeEventListener('submit', onSubmit);
      dialog.close();
      tokenPrompt = null;
      for (const listener of tokenListeners) listener();
      resolve();
    };
    form.addEventListener('submit', onSubmit);
    // Esc would leave the page half-loaded: the data is locked, so keep asking.
    dialog.addEventListener('cancel', (event) => event.preventDefault(), { once: true });
    input.value = '';
    dialog.showModal();
    input.focus();
  });
  return tokenPrompt;
}

export async function api(path, init = {}) {
  const token = sessionStorage.getItem(TOKEN_KEY);
  const headers = {
    ...(init.body ? { 'content-type': 'application/json' } : {}),
    ...(token ? { 'x-admin-token': token } : {}),
  };
  const response = await fetch(`${BASE}${path}`, { ...init, headers });
  if (response.status === 401) {
    await askToken();
    return api(path, init);
  }
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} on ${path}`);
  const type = response.headers.get('content-type') ?? '';
  return type.includes('json') ? response.json() : response.text();
}

export const query = (params) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== null && value !== undefined && value !== '') search.set(key, value);
  return search.toString();
};

// ---------- Toasts ----------

export function toast(title, text, tone = 'error', onClick = null) {
  const el = h(
    onClick ? 'button' : 'div',
    { class: `toast ${tone}`, type: onClick ? 'button' : null, onclick: onClick },
    h('strong', {}, title),
    text ? h('span', {}, text) : null,
  );
  $('#toasts').append(el);
  setTimeout(() => el.remove(), 6000);
  while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
}
