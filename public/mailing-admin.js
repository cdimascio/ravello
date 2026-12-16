const $ = id => document.getElementById(id);
const status = text => { $('status').textContent = text; };
const config = await fetch('/mailing-config.json', { cache: 'no-store' }).then(r => r.json());
const redirect = location.origin + '/cmd-mailing.html';
const enc = bytes => btoa(String.fromCharCode(...bytes)).split('+').join('-').split('/').join('_').replace(/=+$/, '');
const random = () => enc(crypto.getRandomValues(new Uint8Array(32)));
let token = sessionStorage.getItem('ravello-id-token');
let cursor = null;
let rows = [];
async function request(method, body, next) {
  const url = new URL(config.apiUrl + '/subscribers');
  if (next) url.searchParams.set('cursor', next);
  const response = await fetch(url, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  if (response.status === 401 || response.status === 403) { sessionStorage.removeItem('ravello-id-token'); location.replace(redirect); throw Error('Please sign in again.'); }
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'Request failed');
  return data;
}
function render() {
  $('list').replaceChildren();
  for (const row of rows) {
    const li = document.createElement('li');
    const text = document.createElement('span');
    text.textContent = row.email + ' · ' + row.subscribedAt.slice(0, 10) + ' ';
    const remove = document.createElement('button');
    remove.textContent = 'Remove';
    remove.onclick = async () => {
      if (!confirm('Remove this subscriber?')) return;
      try { await request('DELETE', { email: row.email }); await load(true); status('Subscriber removed.'); } catch (e) { status(e.message); }
    };
    li.append(text, remove); $('list').append(li);
  }
  $('more').hidden = !cursor;
}
async function load(reset) {
  const result = await request('GET', null, reset ? null : cursor);
  rows = reset ? result.subscribers : rows.concat(result.subscribers);
  cursor = result.cursor; render();
}
async function signIn() {
  const verifier = random(), state = random();
  sessionStorage.setItem('ravello-verifier', verifier); sessionStorage.setItem('ravello-state', state);
  const challenge = enc(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const url = new URL(config.authDomain + '/oauth2/authorize');
  url.search = new URLSearchParams({ response_type: 'code', client_id: config.clientId, redirect_uri: redirect, scope: 'openid', state, code_challenge: challenge, code_challenge_method: 'S256' });
  location.assign(url);
}
async function initialize() {
  if (!config.apiUrl || !config.clientId || !config.authDomain) { status('Mailing service is being configured.'); return; }
  const params = new URLSearchParams(location.search);
  if (params.has('error')) { history.replaceState({}, '', redirect); status('Sign-in was cancelled.'); }
  if (params.has('code')) {
    const verifier = sessionStorage.getItem('ravello-verifier');
    const state = sessionStorage.getItem('ravello-state');
    sessionStorage.removeItem('ravello-verifier'); sessionStorage.removeItem('ravello-state');
    history.replaceState({}, '', redirect);
    if (!verifier || !state || params.get('state') !== state) throw Error('Invalid sign-in state. Please try again.');
    const response = await fetch(config.authDomain + '/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', client_id: config.clientId, code: params.get('code'), redirect_uri: redirect, code_verifier: verifier }) });
    if (!response.ok) throw Error('Sign-in failed. Please try again.');
    token = (await response.json()).id_token;
    sessionStorage.setItem('ravello-id-token', token);
  }
  $('login').hidden = !!token; $('logout').hidden = !token; $('admin').hidden = !token;
  if (!token) { status('Sign in with your administrator account.'); return; }
  await load(true); status('Signed in.');
}
$('login').onclick = () => signIn().catch(e => status(e.message));
$('logout').onclick = () => { sessionStorage.removeItem('ravello-id-token'); location.assign(config.authDomain + '/logout?' + new URLSearchParams({ client_id: config.clientId, logout_uri: redirect })); };
$('add').onsubmit = async event => {
  event.preventDefault(); const form = event.currentTarget;
  try { await request('POST', { email: form.email.value, consent: form.consent.checked }); form.reset(); await load(true); status('Subscriber saved.'); } catch (e) { status(e.message); }
};
$('more').onclick = () => load(false).catch(e => status(e.message));
$('export').onclick = async () => {
  try {
    const all = []; let next = null;
    do { const result = await request('GET', null, next); all.push(...result.subscribers); next = result.cursor; } while (next);
    const cell = value => '"' + String(value).replace(/^[=+@-]/, "'$&").replace(/"/g, '""') + '"';
    const csv = [['email','subscribedAt','unsubscribeUrl'], ...all.map(row => [row.email, row.subscribedAt, location.origin + '/unsubscribe.html#' + new URLSearchParams({ email: row.email, token: row.token })])].map(row => row.map(cell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); const a = document.createElement('a'); a.href = url; a.download = 'ravello-subscribers.csv'; a.click(); URL.revokeObjectURL(url);
    status('Export downloaded. Keep it private.');
  } catch (e) { status(e.message); }
};
initialize().catch(e => { status(e.message); $('login').hidden = false; });
