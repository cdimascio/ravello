import { renderNewsletter } from './newsletter-template.js';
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
let page = 0;
function render() {
  const search = $('search').value.trim().toLowerCase(), filter = $('filter').value;
  const size = Number($('page-size').value);
  const filtered = rows.filter(row => row.email.toLowerCase().includes(search) &&
    (filter === 'all' || (filter === 'suppressed' ? !!row.suppressed : !row.suppressed)));
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  page = Math.min(page, pages - 1);
  $('list').replaceChildren();
  for (const row of filtered.slice(page * size, (page + 1) * size)) {
    const tr = document.createElement('tr'), email = document.createElement('td'), date = document.createElement('td');
    email.textContent = row.email; date.textContent = (row.subscribedAt || '').slice(0, 10);
    const state = document.createElement('td'), badge = document.createElement('span');
    badge.className = 'badge' + (row.suppressed ? ' muted' : '');
    badge.textContent = row.suppressed || 'Active'; state.append(badge);
    const actions = document.createElement('td'), edit = document.createElement('button'), remove = document.createElement('button');
    edit.textContent = 'Edit'; remove.textContent = 'Delete'; remove.className = 'danger';
    edit.setAttribute('aria-label', 'Edit ' + row.email); remove.setAttribute('aria-label', 'Delete ' + row.email);
    remove.onclick = async () => {
      if (!confirm('Delete subscriber ' + row.email + '?')) return;
      try { await request('DELETE', { email: row.email }); await load(true); status('Subscriber deleted.'); }
      catch (e) { status(e.message); }
    };
    edit.onclick = () => {
      const form = document.createElement('form'), input = document.createElement('input');
      form.className = 'stack'; input.type = 'email'; input.required = true; input.value = row.email;
      input.setAttribute('aria-label', 'Updated email');
      const save = document.createElement('button'), cancel = document.createElement('button');
      save.textContent = 'Save'; save.className = 'primary'; cancel.textContent = 'Cancel'; cancel.type = 'button';
      form.append(input, save, cancel); email.replaceChildren(form); edit.disabled = true; input.focus();
      cancel.onclick = () => { email.textContent = row.email; edit.disabled = false; edit.focus(); };
      form.onsubmit = async event => {
        event.preventDefault(); save.disabled = true;
        try { await request('PUT', { oldEmail: row.email, email: input.value }); await load(true); status('Subscriber updated.'); }
        catch (e) { status(e.message); save.disabled = false; }
      };
    };
    actions.append(edit, remove); tr.append(email, date, state, actions); $('list').append(tr);
  }
  if (!filtered.length) {
    const tr = document.createElement('tr'), td = document.createElement('td');
    td.colSpan = 4; td.className = 'empty'; td.textContent = rows.length ? 'No matching subscribers.' : 'No subscribers yet.';
    tr.append(td); $('list').append(tr);
  }
  $('subscriber-summary').textContent = rows.length + ' total · ' + rows.filter(row => !row.suppressed).length + ' active';
  $('page-info').textContent = filtered.length ? 'Showing ' + (page * size + 1) + '–' + Math.min((page + 1) * size, filtered.length) + ' of ' + filtered.length : '0 results';
  $('prev').disabled = page === 0; $('next').disabled = page >= pages - 1;
}
async function load() {
  $('subscriber-summary').textContent = 'Loading your audience…';
  const all = []; let next = null;
  do {
    const result = await request('GET', null, next);
    all.push(...result.subscribers); next = result.cursor;
  } while (next);
  rows = all.sort((a, b) => a.email.localeCompare(b.email)); render();
}
for (const id of ['search', 'filter', 'page-size']) $(id).addEventListener(id === 'search' ? 'input' : 'change', () => { page = 0; render(); });
$('prev').onclick = () => { page--; render(); };
$('next').onclick = () => { page++; render(); };
const newsletterPage = new URLSearchParams(location.search).get('view') === 'newsletter';
$('sub-panel').hidden = newsletterPage; $('compose-panel').hidden = !newsletterPage;
$(newsletterPage ? 'tab-compose' : 'tab-subs').setAttribute('aria-current', 'page');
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
  $('login').hidden = !!token; $('login-card').hidden = !!token; $('logout').hidden = !token; $('admin').hidden = !token;
  if (!token) { status('Sign in with your administrator account.'); return; }
  await load(true); await loadCampaigns(); if (newsletterPage) await loadDrafts(); status('Signed in.');
}
$('login').onclick = () => signIn().catch(e => status(e.message));
$('logout').onclick = () => { sessionStorage.removeItem('ravello-id-token'); location.assign(config.authDomain + '/logout?' + new URLSearchParams({ client_id: config.clientId, logout_uri: redirect })); };
$('add').onsubmit = async event => {
  event.preventDefault(); const form = event.currentTarget;
  try { await request('POST', { email: form.email.value, consent: form.consent.checked }); form.reset(); await load(true); status('Subscriber saved.'); } catch (e) { status(e.message); }
};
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
    const details = document.createElement('details'), summary = document.createElement('summary'), recipients = document.createElement('ul');
    summary.textContent = (campaign.mode === 'test' ? 'Test · ' : '') + 'View recipients';
    details.append(summary, recipients);
    let loaded = false;
    details.ontoggle = async () => {
      if (!details.open || loaded) return;
      recipients.textContent = 'Loading…';
      try {
        const all = []; let cursor = null;
        do { const result = await request('GET', null, cursor, '/campaigns/' + campaign.id + '/recipients');
          all.push(...result.recipients); cursor = result.cursor; } while (cursor);
        recipients.replaceChildren();
        for (const recipient of all) { const item = document.createElement('li'); item.textContent = recipient.email + ' · ' + recipient.status; recipients.append(item); }
        if (!all.length) recipients.textContent = 'No recipient records yet.';
        loaded = true;
      } catch (e) { recipients.textContent = e.message; }
    };
    li.append(details); $('campaigns').append(li);
  }
}
const compose = $('compose');
function preview() {
  const html = renderNewsletter({ subject: compose.subject.value || 'A note from Ravello',
    body: compose.body.value || 'Your message will appear here as you write.',
    preview: true, test: $('test-only').checked });
  $('preview').srcdoc = html; $('preview-desktop').srcdoc = html;
}
compose.addEventListener('input', () => { pendingCampaign = null; preview(); });
$('test-only').onchange = () => { $('send').textContent = $('test-only').checked ? 'Send test' : 'Send to subscribers'; pendingCampaign = null; preview(); };
preview();
let draftId = crypto.randomUUID(), draftTimer, saveChain = Promise.resolve();
function draftPayload(archived = false) {
  return { id: draftId, subject: compose.subject.value, body: compose.body.value, archived };
}
function saveDraft(archived = false) {
  const payload = draftPayload(archived);
  if (!payload.subject && !payload.body) return Promise.resolve();
  $('draft-status').textContent = 'Saving…';
  saveChain = saveChain.catch(() => {}).then(() => request('POST', payload, null, '/drafts'));
  return saveChain.then(() => { $('draft-status').textContent = 'Draft saved'; })
    .catch(error => { $('draft-status').textContent = 'Draft not saved: ' + error.message; throw error; });
}
function applyDraft(draft) {
  draftId = draft.id; compose.subject.value = draft.subject; compose.body.value = draft.body;
  preview(); $('draft-status').textContent = 'Draft restored';
}
async function loadDrafts() {
  const data = await request('GET', null, null, '/drafts');
  $('drafts').replaceChildren();
  if (!data.drafts.length) { const li = document.createElement('li'); li.textContent = 'No saved drafts yet.'; $('drafts').append(li); }
  for (const draft of data.drafts) {
    const li = document.createElement('li'), button = document.createElement('button');
    button.type = 'button'; button.textContent = (draft.subject || 'Untitled draft') + ' · ' + draft.updatedAt.slice(0, 10);
    button.onclick = async () => {
      clearTimeout(draftTimer);
      try { await saveDraft(); applyDraft(draft); } catch (e) { status(e.message); }
    };
    li.append(button); $('drafts').append(li);
  }
  if (data.drafts.length) applyDraft(data.drafts[0]);
}
$('save-draft').onclick = () => { clearTimeout(draftTimer); saveDraft().catch(e => status(e.message)); };
compose.addEventListener('input', () => {
  clearTimeout(draftTimer); draftTimer = setTimeout(() => saveDraft().catch(() => {}), 1200);
});
let confirmationPayload = null, sending = false;
const dialog = $('confirm-send');
compose.onsubmit = event => {
  event.preventDefault();
  if (!campaignReady) return;
  confirmationPayload = { test: $('test-only').checked, id: pendingCampaign || crypto.randomUUID(), subject: compose.subject.value,
    body: compose.body.value };
  pendingCampaign = confirmationPayload.id;
  if (confirmationPayload.test) { performSend(); return; }
  $('confirm-title').textContent = confirmationPayload.test ? 'Confirm test email' : 'Confirm send to everyone';
  $('confirm-description').textContent = confirmationPayload.test ? 'Send a test to ravello.rocks@gmail.com only?' : 'This sends the newsletter to all active subscribers and cannot be undone.';
  $('confirm-button').textContent = confirmationPayload.test ? 'Confirm test' : 'Confirm send';
  $('confirm-subject').textContent = 'Subject: ' + confirmationPayload.subject;
  $('confirm-status').textContent = '';
  dialog.showModal();
};
$('cancel-send').onclick = () => dialog.close();
dialog.addEventListener('cancel', event => { if (sending) event.preventDefault(); });
async function performSend() {
  if (sending || !confirmationPayload) return;
  sending = true;
  $('confirm-button').disabled = $('cancel-send').disabled = true;
  $('send').disabled = true;
  $('send-status').textContent = confirmationPayload.test ? 'Sending test…' : '';
  $('confirm-status').textContent = 'Queuing…';
  try {
    await request('POST', confirmationPayload, null, confirmationPayload.test ? '/test-email' : '/campaigns');
    if (dialog.open) dialog.close(); pendingCampaign = null;
    if (confirmationPayload.test) { $('send-status').textContent = 'Test submitted to SES for ravello.rocks@gmail.com.'; }
    else {
      clearTimeout(draftTimer);
      try { await saveDraft(true); } catch (e) { status('Campaign queued, but draft archive failed: ' + e.message); }
      draftId = crypto.randomUUID(); compose.reset(); $('test-only').checked = true; preview(); $('send').textContent = 'Send test';
      status('Campaign queued. Refresh to see delivery progress.');
      try { await loadCampaigns(); await loadDrafts(); } catch (e) { status('Campaign queued. Refresh to update history.'); }
    }
  } catch (e) {
    const message = e.message + ' Check previous sends before retrying if delivery is uncertain.';
    if (confirmationPayload.test) $('send-status').textContent = message;
    else $('confirm-status').textContent = message;
  } finally {
    sending = false;
    $('send').disabled = !campaignReady;
    $('confirm-button').disabled = $('cancel-send').disabled = false;
  }
}
$('confirm-button').onclick = performSend;
