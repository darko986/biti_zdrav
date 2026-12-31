import { ready, token, remaining, request, signOut } from './auth.js?v=2';
import { showPosts, canLeave, resetEditor } from './editor.js?v=4';
import { openPages, closePages, canLeavePages } from './pages.js?v=4';
import { element } from '../blog/render.js';

const byId = id => document.getElementById(id);
const details = byId('details');
const status = byId('status');
const retry = byId('retry');
const logout = byId('logout');
const moderator = byId('moderator');
const password = byId('password-change');
const profile = byId('profile-form');
const profileStatus = byId('profile-status');
const teamStatus = byId('team-status');
const roles = { admin: 'Administrator', moderator: 'Moderator' };
const team = '/rest/v1/team_members';
let signingOut = false;
let admin = false;
let loading = false;
let memberId;
let savedProfile;
let profileDirty = false;
let savingProfile = false;
let profileVersion = 0;

function fillProfile(member, email) {
  savedProfile = member;
  // Older accounts and new invitations have only a display name until first save.
  const [first, ...rest] = member.display_name.trim().split(/\s+/);
  byId('first-name').value = member.first_name ?? first;
  byId('last-name').value = member.last_name ?? rest.join(' ');
  byId('profile-phone').value = member.phone ?? '';
  byId('profile-address').value = member.address ?? '';
  byId('profile-email').value = email;
  profileDirty = false;
}

function canLeaveProfile() {
  return !savingProfile && (!profileDirty || confirm('Napustiti profil bez čuvanja izmjena?'));
}

profile.addEventListener('input', () => {
  profileDirty = true;
  profileStatus.textContent = '';
});
window.addEventListener('beforeunload', event => {
  if (profileDirty || savingProfile) {
    event.preventDefault();
    event.returnValue = true;
  }
});

profile.addEventListener('submit', async event => {
  event.preventDefault();
  if (savingProfile || !memberId || signingOut) return;
  const data = {
    first_name: byId('first-name').value.trim(),
    last_name: byId('last-name').value.trim(),
    phone: byId('profile-phone').value.trim() || null,
    address: byId('profile-address').value.trim() || null
  };
  if (!data.first_name || !data.last_name) return profileStatus.textContent = 'Unesite ime i prezime.';
  if ((data.first_name + ' ' + data.last_name).length > 80)
    return profileStatus.textContent = 'Ime i prezime zajedno mogu imati do 80 znakova, uključujući razmak.';
  if (data.phone && (!/^\+?[0-9(). /-]{6,31}$/.test(data.phone) || !/^\d{6,15}$/.test(data.phone.replace(/\D/g, ''))))
    return profileStatus.textContent = 'Unesite broj sa 6 do 15 cifara ili ostavite polje prazno.';
  const fields = profile.querySelector('fieldset');
  fields.disabled = savingProfile = true;
  profileStatus.textContent = 'Čuvamo izmjene…';
  try {
    const [saved] = await request(team + '?user_id=eq.' + encodeURIComponent(memberId), { method:'PATCH', data });
    if (signingOut) return;
    if (!saved) return leave('denied');
    profileVersion++;
    fillProfile(saved, byId('email').textContent);
    byId('name').textContent = saved.display_name;
    profileStatus.textContent = 'Profil je sačuvan.';
  } catch (error) {
    if (error.status === 401) return leave('expired');
    profileStatus.textContent = error.status === 400 ? 'Provjerite unesene podatke.' : 'Profil nije sačuvan. Pokušajte ponovo.';
  } finally { fields.disabled = savingProfile = false; }
});

function clearPanel() {
  details.hidden = true;
  byId('list').replaceChildren();
  for (const id of ['name', 'email', 'role']) byId(id).textContent = '';
  moderator.reset();
  password.reset();
  profile.reset();
  savedProfile = null;
  memberId = null;
  profileDirty = false;
  resetEditor();
  closePages();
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
  const row = element('li');
  const title = element('div',member.display_name);
  title.append(element('small', roles[member.role] + (member.active ? ' · Aktivan pristup' : ' · Pristup isključen')));
  if (member.phone || member.address) {
    const contact = element('details');
    contact.append(element('summary', 'Kontakt podaci'));
    if (member.phone) contact.append(element('p', 'Telefon · ' + member.phone));
    if (member.address) contact.append(element('p', 'Adresa · ' + member.address));
    title.append(contact);
  }
  row.append(title);
  if (member.role === 'moderator') {
    const action = element('button',member.active ? 'Isključite pristup' : 'Omogućite pristup');
    action.setAttribute('aria-label', action.textContent + ' za ' + member.display_name);
    action.addEventListener('click', async () => {
      if (!confirm(action.textContent + ' za ' + member.display_name + '?')) return;
      action.disabled = true;
      try {
        const result = await request(team + '?user_id=eq.' + encodeURIComponent(member.user_id)
          + '&active=eq.' + member.active, { method:'PATCH', data:{active:!member.active} });
        teamStatus.textContent = result.length ? 'Pristup je ažuriran.' : 'Pristup se u međuvremenu promijenio.';
        await loadPanel();
      } catch {
        teamStatus.textContent = 'Nismo mogli potvrditi izmjenu pristupa.';
      } finally { action.disabled = false; }
    });
    row.append(action);
  }
  return row;
}

function navigate(view) {
  if (view === 'profile' && !byId('profile').hidden) return;
  if ((view === 'members' && !admin) || !canLeave() || !canLeavePages() || !canLeaveProfile()) return;
  profileDirty = false;
  profileStatus.textContent = '';
  byId('login-help').hidden = true;
  resetEditor();
  closePages();
  moderator.reset();
  password.reset();
  byId('pw-status').textContent = teamStatus.textContent = '';
  for (const tab of document.querySelectorAll('[data-view]')) {
    const active = tab.dataset.view === view;
    byId(tab.dataset.view).hidden = !active;
    if (active) tab.setAttribute('aria-current','page');
    else tab.removeAttribute('aria-current');
  }
  if (view === 'posts') showPosts(admin);
  if (view === 'profile' && savedProfile) fillProfile(savedProfile, byId('email').textContent);
  if (view === 'members' || view === 'profile') loadPanel();
  if (view === 'pages') openPages(admin);
}
for (const tab of document.querySelectorAll('[data-view]')) {
  tab.addEventListener('click', () => navigate(tab.dataset.view));
}

async function loadPanel() {
  if (loading || signingOut) return;
  if (!ready || !token()) return location.replace('../login/');
  if (!(remaining() > 0)) return leave('expired');
  loading = true;
  retry.hidden = true;
  logout.hidden = false;
  const initial = details.hidden;
  const version = profileVersion;
  if (initial) status.textContent = 'Provjeravamo pristup…';
  try {
    const [user, people] = await Promise.all([
      request('/auth/v1/user'),
      request(team + '?select=user_id,display_name,first_name,last_name,phone,address,role,active&order=display_name')
    ]);
    if (signingOut || version !== profileVersion) return;
    const me = people.find(person => person.user_id === user.id && person.active);
    if (!me || !Object.hasOwn(roles,me.role)) return leave('denied');
    memberId = me.user_id;
    if (!profileDirty && !savingProfile) fillProfile(me, user.email);
    admin = me.role === 'admin';
    byId('name').textContent = me.display_name;
    byId('email').textContent = user.email;
    byId('role').textContent = roles[me.role].toUpperCase();
    byId('team-tab').hidden = !admin;
    byId('list').replaceChildren(...(admin ? people.map(memberRow) : []));
    if (initial || (!admin && !byId('members').hidden)) navigate('posts');
    details.hidden = false;
    status.textContent = '';
  } catch (error) {
    if (error.status === 401) return leave('expired');
    if (signingOut) return;
    status.textContent = 'Nismo mogli provjeriti pristup. Provjerite vezu i pokušajte ponovo.';
    retry.hidden = false;
  } finally { loading = false; }
}

byId('add').addEventListener('click', () => {
  moderator.hidden = false;
  byId('login-help').hidden = true;
  teamStatus.textContent = '';
  byId('display-name').focus();
});
moderator.addEventListener('reset', () => { moderator.hidden = true; });
function validPassword(value) {
  return value.trim().length >= 12 && new TextEncoder().encode(value).length <= 72;
}
const passwordHint = 'Koristite najmanje 12 znakova i najviše 72 bajta.';
moderator.addEventListener('submit', async event => {
  event.preventDefault();
  if (!admin) return;
  const data = { name:byId('display-name').value.trim(), email:byId('member-email').value.trim(),
    password:byId('initial').value };
  if (!data.name) return teamStatus.textContent = 'Unesite ime i prezime.';
  if (!validPassword(data.password)) return teamStatus.textContent = passwordHint;
  if (!confirm('Omogućiti moderatorski pristup za ' + data.email + '?')) return;
  const fields = moderator.querySelector('fieldset');
  fields.disabled = true;
  teamStatus.textContent = 'Dodajemo moderatora…';
  try {
    await request('/functions/v1/create-moderator', { method:'POST',data });
    moderator.reset();
    teamStatus.textContent = 'Moderator je dodan. Email nije poslan.';
    byId('login-help').hidden = false;
    await loadPanel();
  } catch (error) {
    teamStatus.textContent = error.status === 409 ? 'Nalog s tom adresom već postoji.'
      : error.status === 400 ? 'Provjerite email adresu i lozinku.'
      : 'Nismo mogli potvrditi dodavanje. Provjerite listu članova i prijavu.';
  } finally { fields.disabled = false; }
});
password.addEventListener('submit', async event => {
  event.preventDefault();
  const info = byId('pw-status');
  const value = byId('new-password').value;
  if (!validPassword(value)) return info.textContent = passwordHint;
  if (value !== byId('repeat').value) return info.textContent = 'Lozinke se ne podudaraju.';
  const fields = password.querySelector('fieldset');
  fields.disabled = true;
  try {
    await request('/auth/v1/user',{method:'PUT',data:{password:value}});
    password.reset();
    info.textContent = 'Lozinka je promijenjena.';
  } catch {
    info.textContent = 'Promjena nije uspjela. Prijavite se ponovo i pokušajte s drugom lozinkom.';
  } finally { fields.disabled = false; }
});

logout.addEventListener('click', () => { if (canLeave() && canLeavePages() && canLeaveProfile()) leave(); });
window.addEventListener('pagehide', clearPanel);
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) loadPanel(); });
if (ready && token() && remaining() > 0) {
  const expiry = remaining();
  if (expiry > 120000) setTimeout(() => {
    status.textContent = 'Prijava ističe za dvije minute. Sačuvajte izmjene.';
    byId('save-status').textContent = status.textContent;
    byId('page-result').textContent = status.textContent;
  },expiry - 120000);
  setTimeout(() => leave('expired'), expiry);
}
loadPanel();
