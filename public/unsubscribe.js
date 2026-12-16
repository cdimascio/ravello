const params = new URLSearchParams(location.hash.slice(1));
const email = params.get('email'), token = params.get('token');
history.replaceState({}, '', location.pathname);
const button = document.getElementById('confirm'), status = document.getElementById('status');
if (!email || !token) { button.hidden = true; status.textContent = 'This unsubscribe link is invalid.'; }
button.onclick = async () => {
  button.disabled = true;
  try {
    const config = await fetch('/mailing-config.json', { cache: 'no-store' }).then(r => r.json());
    const response = await fetch(config.apiUrl + '/unsubscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, token }) });
    if (!response.ok) throw Error();
    status.textContent = 'Your unsubscribe request has been processed.'; button.hidden = true;
  } catch { status.textContent = 'Unable to process your request. Please try again.'; button.disabled = false; }
};
