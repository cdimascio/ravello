const $ = id => document.getElementById(id);
const status = text => { $('status').textContent = text; };
const config = await fetch('/mailing-config.json', { cache: 'no-store' }).then(r => r.json());
const redirect = location.origin + '/cmd-mailing.html';
const enc = bytes => btoa(String.fromCharCode(...bytes)).split('+').join('-').split('/').join('_').replace(/=+$/, '');
const random = () => enc(crypto.getRandomValues(new Uint8Array(32)));
let token = sessionStorage.getItem('ravello-id-token');
let cursor = null;
let rows = [];
async function request(method, body, next, path = '/subscribers') {
  const url = new URL(config.apiUrl + path);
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
    text.textContent = row.email + ' · ' + row.subscribedAt.slice(0, 10) + (row.suppressed ? ' · ' + row.suppressed : '') + ' ';
    const remove = document.createElement('button');
    remove.textContent = 'Delete';
    remove.onclick = async () => {
      if (!confirm('Delete this subscriber from the mailing list?')) return;
      if (!confirm('Confirm permanent deletion of ' + row.email + '?')) return;
      try { await request('DELETE', { email: row.email }); await load(true); status('Subscriber removed.'); } catch (e) { status(e.message); }
    };
    const edit = document.createElement('button');
    edit.textContent = 'Edit';
    edit.onclick = () => {
      const form = document.createElement('form');
      const input = document.createElement('input');
      input.type = 'email'; input.required = true; input.value = row.email; input.setAttribute('aria-label', 'Updated email');
      const save = document.createElement('button'); save.textContent = 'Save';
      const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = 'Cancel';
      cancel.onclick = () => form.remove();
      form.append(input, save, cancel); li.append(form); input.focus(); edit.disabled = true;
      cancel.onclick = () => { form.remove(); edit.disabled = false; };
      form.onsubmit = async event => {
        event.preventDefault(); save.disabled = true;
        try { await request('PUT', { oldEmail: row.email, email: input.value }); await load(true); status('Subscriber updated.'); }
        catch (e) { status(e.message); save.disabled = false; }
      };
    };
    li.append(text, edit, remove); $('list').append(li);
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
  await load(true); await loadCampaigns(); status('Signed in.');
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
    const csv = [['email','subscribedAt','unsubscribeUrl'], ...all.filter(row => !row.suppressed).map(row => [row.email, row.subscribedAt, location.origin + '/unsubscribe.html#' + new URLSearchParams({ email: row.email, token: row.token })])].map(row => row.map(cell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); const a = document.createElement('a'); a.href = url; a.download = 'ravello-subscribers.csv'; a.click(); URL.revokeObjectURL(url);
    status('Export downloaded. Keep it private.');
  } catch (e) { status(e.message); }
};
initialize().catch(e => { status(e.message); $('login').hidden = false; });

let campaignReady = false, pendingCampaign = null;
async function loadCampaigns() {
  const data = await request('GET', null, null, '/campaigns');
  campaignReady = data.ready;
  $('send').disabled = !campaignReady;
  $('sending-status').textContent = campaignReady ? 'SES is ready to send.' : 'Sending is disabled until SES production access and DNS verification are complete.';
  $('campaigns').replaceChildren();
  for (const campaign of data.campaigns) {
    const li = document.createElement('li');
    li.textContent = campaign.createdAt.slice(0,10) + ' · ' + campaign.subject + ' · ' + campaign.status +
      ' · ' + campaign.accepted + ' accepted · ' + campaign.review + ' need review';
    $('campaigns').append(li);
  }
}
const compose = $('compose');
function preview() {
  $('preview').textContent = compose.subject.value + '\n\n' + compose.body.value + '\n\n' +
    compose.address.value + '\nUnsubscribe: [individual link]';
}
compose.addEventListener('input', () => { pendingCampaign = null; preview(); });
let confirmationPayload = null, sending = false;
const dialog = $('confirm-send');
compose.onsubmit = event => {
  event.preventDefault();
  if (!campaignReady) return;
  confirmationPayload = { id: pendingCampaign || crypto.randomUUID(), subject: compose.subject.value,
    body: compose.body.value, address: compose.address.value };
  pendingCampaign = confirmationPayload.id;
  $('confirm-subject').textContent = 'Subject: ' + confirmationPayload.subject;
  $('confirm-status').textContent = '';
  dialog.showModal();
};
$('cancel-send').onclick = () => dialog.close();
dialog.addEventListener('cancel', event => { if (sending) event.preventDefault(); });
$('confirm-button').onclick = async () => {
  if (sending || !confirmationPayload) return;
  sending = true;
  $('confirm-button').disabled = $('cancel-send').disabled = true;
  $('confirm-status').textContent = 'Queuing…';
  try {
    await request('POST', confirmationPayload, null, '/campaigns');
    dialog.close(); compose.reset(); pendingCampaign = null; preview();
    status('Campaign queued. Refresh to see delivery progress.');
    await loadCampaigns();
  } catch (e) {
    $('confirm-status').textContent = e.message + ' Retry unchanged to reuse the same campaign ID.';
  } finally {
    sending = false;
    $('confirm-button').disabled = $('cancel-send').disabled = false;
  }
};
