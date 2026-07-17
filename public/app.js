// Plain vanilla JS, no build step, no framework - matches the rest of the stack.
const $ = (sel) => document.querySelector(sel);

async function api(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body;
}

function showView(name) {
  document.querySelectorAll('main > section').forEach((s) => (s.hidden = true));
  $(`#view-${name}`).hidden = false;
  if (name === 'dashboard') loadProfile();
  if (name === 'loops') loadLoops();
  if (name === 'matches') loadMatches();
  if (name === 'applications') loadApplications();
}

async function refreshAuthUI() {
  const { authenticated } = await api('/auth/me');
  $('#nav').hidden = !authenticated;
  $('#view-auth').hidden = authenticated;
  if (authenticated) showView('dashboard');
}

// --- Auth ---
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  try {
    await api('/auth/login', { method: 'POST', body: JSON.stringify(data) });
    $('#loginError').textContent = '';
    refreshAuthUI();
  } catch (err) {
    $('#loginError').textContent = err.message;
  }
});

$('#signupForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  try {
    await api('/auth/signup', { method: 'POST', body: JSON.stringify(data) });
    $('#signupError').textContent = '';
    refreshAuthUI();
  } catch (err) {
    $('#signupError').textContent = err.message;
  }
});

$('#logoutBtn').addEventListener('click', async () => {
  await api('/auth/logout', { method: 'POST' });
  refreshAuthUI();
});

document.querySelectorAll('nav button[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => showView(btn.dataset.view));
});

// --- Dashboard: profile + CV ---
async function loadProfile() {
  const candidate = await api('/candidates/me');
  $('#profileForm input[name=name]').value = candidate.name || '';
  $('#profileForm input[name=location]').value = candidate.location || '';
}

$('#profileForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  await api('/candidates/me', { method: 'PUT', body: JSON.stringify(data) });
});

$('#cvForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await fetch('/api/candidates/me/cv', { method: 'POST', body: new FormData(e.target) });
  const body = await res.json();
  $('#cvResult').textContent = res.ok
    ? `Parsed "${body.filename}" - found skills: ${body.skills.join(', ') || 'none'}, ~${body.experienceYears} years experience.`
    : body.error;
});

// --- Loops ---
function splitList(value) {
  return (value || '').split(',').map((v) => v.trim()).filter(Boolean);
}

async function loadLoops() {
  const loops = await api('/loops');
  const list = $('#loopList');
  list.innerHTML = loops.map((loop) => `
    <li class="card">
      <h4>${loop.title} ${loop.active ? '' : '(paused)'}</h4>
      <div class="meta">Keywords: ${loop.keywords.join(', ') || 'none'} · Locations: ${loop.locations.join(', ') || 'any'} · Remote: ${loop.remote_ok ? 'yes' : 'no'}</div>
      <div class="actions">
        <button data-action="toggle" data-id="${loop.id}" data-active="${loop.active}">${loop.active ? 'Pause' : 'Activate'}</button>
        <button data-action="delete" data-id="${loop.id}">Delete</button>
      </div>
    </li>
  `).join('') || '<p>No loops yet. Create one above.</p>';
}

$('#loopForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = new FormData(e.target);
  await api('/loops', {
    method: 'POST',
    body: JSON.stringify({
      title: form.get('title'),
      keywords: splitList(form.get('keywords')),
      locations: splitList(form.get('locations')),
      remoteOk: form.get('remoteOk') === 'on',
    }),
  });
  e.target.reset();
  loadLoops();
});

$('#loopList').addEventListener('click', async (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const { action, id, active } = btn.dataset;
  if (action === 'delete') await api(`/loops/${id}`, { method: 'DELETE' });
  if (action === 'toggle') await api(`/loops/${id}`, { method: 'PUT', body: JSON.stringify({ active: active !== 'true' }) });
  loadLoops();
});

// --- Matches ---
async function loadMatches() {
  const matches = await api('/applications/matches');
  const list = $('#matchList');
  list.innerHTML = matches.map((m) => `
    <li class="card">
      <h4>${m.title} - ${m.company || m.loop_title}</h4>
      <div class="meta">${m.location || 'Location unknown'} · Score ${m.score} · via ${m.source} · Status: ${m.match_status}</div>
      <div class="actions">
        <a href="${m.apply_url}" target="_blank" rel="noopener">Open posting &amp; apply</a>
        ${m.match_status === 'new' ? `
          <button data-action="applied" data-id="${m.match_id}">Mark applied</button>
          <button data-action="dismiss" data-id="${m.match_id}">Dismiss</button>
        ` : ''}
      </div>
    </li>
  `).join('') || '<p>No matches yet. Create a loop and check back after the next poll.</p>';
}

$('#matchList').addEventListener('click', async (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const { action, id } = btn.dataset;
  if (action === 'applied') await api(`/applications/matches/${id}/applied`, { method: 'POST', body: JSON.stringify({}) });
  if (action === 'dismiss') await api(`/applications/matches/${id}/dismiss`, { method: 'POST', body: JSON.stringify({}) });
  loadMatches();
});

// --- Applications ---
async function loadApplications() {
  const apps = await api('/applications');
  $('#applicationList').innerHTML = apps.map((a) => `
    <li class="card">
      <h4>${a.title} - ${a.company}</h4>
      <div class="meta">Status: ${a.status} · Applied ${a.applied_at}</div>
    </li>
  `).join('') || '<p>No applications recorded yet.</p>';
}

refreshAuthUI();
