import { ready, token, remaining, request, signOut } from './auth.js';

const details = document.querySelector('#details');
const members = document.querySelector('#members');
const list = document.querySelector('#list');
const status = document.querySelector('#status');
const retry = document.querySelector('#retry');
const logout = document.querySelector('#logout');
const roles = { admin: 'Administrator', moderator: 'Moderator' };
const team = '/rest/v1/bz_team';
let signingOut = false;
let loading = false;

function clearPanel() {
  details.hidden = true;
  members.hidden = true;
  list.replaceChildren();
  for (const id of ['name', 'email', 'role']) document.getElementById(id).textContent = '';
}

function leave(reason) {
  if (signingOut) return;
  signingOut = true;
  clearPanel();
  logout.hidden = retry.hidden = true;
  status.textContent = 'Odjavljujemo vas…';
  return signOut(reason);
}

function memberRow(member) {
  const row = document.createElement('li');
  const title = document.createElement('div');
  const info = document.createElement('small');
  title.textContent = member.display_name;
  info.textContent = roles[member.role] + (member.active ? ' · Aktivan pristup' : ' · Pristup isključen');
  title.append(info);
  row.append(title);
  if (member.role === 'moderator') {
    const action = document.createElement('button');
    action.textContent = member.active ? 'Isključite pristup' : 'Omogućite pristup';
    action.setAttribute('aria-label', action.textContent + ' za ' + member.display_name);
    action.addEventListener('click', () => {
      if (confirm(action.textContent + ' za ' + member.display_name + '?')) loadPanel(member);
    });
    row.append(action);
  }
  return row;
}

async function loadPanel(change) {
  if (loading || signingOut) return;
  if (!ready || !token()) return location.replace('../login/');
  if (!(remaining() > 0)) return leave('expired');
  loading = true;
  retry.hidden = true;
  logout.hidden = false;
  status.textContent = change ? 'Mijenjamo pristup…' : 'Provjeravamo pristup…';
  clearPanel();
  try {
    if (change) {
      const result = await request(team + '?user_id=eq.' + encodeURIComponent(change.user_id)
        + '&active=eq.' + change.active, { method: 'PATCH', data: { active: !change.active } });
      if (result.length !== 1) throw new Error('Pristup nije promijenjen.');
    }
    const [user, people] = await Promise.all([
      request('/auth/v1/user'),
      request(team + '?select=user_id,display_name,role,active&order=display_name')
    ]);
    if (signingOut) return;
    const me = people.find(person => person.user_id === user.id && person.active);
    if (!me || !['admin', 'moderator'].includes(me.role)) return leave('denied');
    document.querySelector('#name').textContent = me.display_name;
    document.querySelector('#email').textContent = user.email;
    document.querySelector('#role').textContent = roles[me.role].toUpperCase();
    if (me.role === 'admin') {
      list.replaceChildren(...people.map(memberRow));
      members.hidden = false;
    }
    details.hidden = false;
    status.textContent = change ? 'Pristup je ažuriran.' : '';
  } catch (error) {
    if (error.status === 401) return leave('expired');
    if (signingOut) return;
    status.textContent = change ? 'Nismo mogli potvrditi izmjenu. Ponovo učitajte podatke.'
      : 'Nismo mogli provjeriti pristup. Provjerite vezu i pokušajte ponovo.';
    retry.hidden = false;
  } finally {
    loading = false;
  }
}

logout.addEventListener('click', () => leave());
retry.addEventListener('click', () => loadPanel());
window.addEventListener('pagehide', clearPanel);
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) loadPanel();
});
if (ready && token() && remaining() > 0) setTimeout(() => leave('expired'), remaining());
loadPanel();
