import { ready, token, remaining, request, signOut } from './auth.js?v=2';
import { showPosts, canLeave, resetEditor } from './editor.js?v=9';
import { openPages, closePages, canLeavePages } from './pages.js?v=9';
import { showReading, closeReading } from './reading.js?v=8';
import { element } from '../blog/render.js';

const byId = id => document.getElementById(id);
const details = byId('details');
const status = byId('status');
const retry = byId('retry');
const logout = byId('logout');
const createMember = byId('create-member');
const password = byId('password-change');
const profile = byId('profile-form');
const profileStatus = byId('profile-status');
const teamStatus = byId('team-status');
const roles = { admin: 'Administrator', moderator: 'Moderator', user: 'Korisnik' };
const team = '/rest/v1/team_members';
let signingOut = false;
let admin = false;
let reader = false;
let loading = false;
let memberId;
let savedProfile;
let profileDirty = false;
let savingProfile = false;
let profileVersion = 0;

function fillProfile(member, email) {
  savedProfile = member;
  // Older accounts and new members have only a display name until first save.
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
  removeDialog.close();
  roleDialog.close('cancel');
  byId('publication').close('later');
  byId('list').replaceChildren();
  for (const id of ['name', 'email', 'role']) byId(id).textContent = '';
  createMember.reset();
  password.reset();
  profile.reset();
  savedProfile = null;
  memberId = null;
  profileDirty = false;
  resetEditor();
  closeReading();
  byId('sample').replaceChildren();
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

const removeDialog = byId('remove-member');
const removeForm = byId('remove-form');
const confirmation = byId('remove-confirm');
const removeSubmit = byId('remove-submit');
const cancel = byId('remove-cancel');
const memberEndpoint = '/functions/v1/create-moderator';
let target;
let removing = false;

function confirmRemoval(member) {
  if (!admin || removing || member.user_id === memberId || member.role === 'admin') return;
  target = member;
  removeForm.reset();
  byId('remove-status').textContent = '';
  byId('remove-name').textContent = member.display_name + ' · ' + roles[member.role];
  byId('remove-code').textContent = member.user_id.slice(-6);
  removeSubmit.disabled = true;
  removeDialog.showModal();
}
confirmation.addEventListener('input', () => {
  removeSubmit.disabled = !target || confirmation.value !== target.user_id.slice(-6);
});
cancel.addEventListener('click', () => removeDialog.close());
removeDialog.addEventListener('cancel', event => { if (removing) event.preventDefault(); });
removeDialog.addEventListener('close', () => {
  target = null;
  removeForm.reset();
  byId('remove-name').textContent = byId('remove-code').textContent = '';
});
removeForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!admin || !target || removing || confirmation.value !== target.user_id.slice(-6)) return;
  const data = { user_id:target.user_id, confirm:confirmation.value };
  removing = removeSubmit.disabled = confirmation.disabled = cancel.disabled = true;
  byId('remove-status').textContent = 'Brišemo nalog…';
  try {
    await request(memberEndpoint, { method:'DELETE', data });
    removeDialog.close();
    byId('login-help').hidden = true;
    teamStatus.textContent = 'Nalog je trajno obrisan. Članci i nacrti su sačuvani.';
    await loadPanel();
  } catch (error) {
    if (error.status === 401) return leave('expired');
    byId('remove-status').textContent = 'Brisanje nije potvrđeno. Zatvorite prozor i osvježite listu članova.';
    confirmation.value = '';
  } finally {
    removing = confirmation.disabled = cancel.disabled = false;
  }
});

const roleDialog = byId('change-role');

function confirmRoleChange(member, name, next) {
  const rights = next === 'moderator'
    ? 'Moderator može uređivati i objavljivati svoje članke i zajedničke tekstove sajta na stagingu bez dodatnog odobrenja.'
    : 'Korisnik može samo čitati objavljene članke i članke spremne za objavu. Nacrti ostaju sačuvani.';
  byId('role-summary').textContent = name + ' · ' + roles[member.role] + ' → ' + roles[next];
  byId('role-rights').textContent = rights + (member.active ? '' : ' Pristup ostaje isključen.');
  roleDialog.returnValue = 'cancel';
  roleDialog.showModal();
  return new Promise(resolve => {
    roleDialog.addEventListener('close', () => {
      byId('role-summary').textContent = byId('role-rights').textContent = '';
      resolve(roleDialog.returnValue === 'change');
    }, { once:true });
  });
}

function rolePicker(member, actions) {
  const label = element('label', 'Uloga');
  const select = element('select');
  const name = member.display_name + ' (' + member.user_id.slice(-6) + ')';
  select.id = 'role-' + member.user_id;
  select.setAttribute('aria-label', 'Uloga za ' + name);
  for (const role of ['user', 'moderator']) select.add(new Option(roles[role], role));
  select.value = member.role;
  label.append(select);
  select.addEventListener('change', async () => {
    const next = select.value;
    select.value = member.role;
    if (!admin || member.user_id === memberId || next === member.role) return;
    if (!await confirmRoleChange(member, name, next) || signingOut) return;

    actions.disabled = true;
    teamStatus.textContent = 'Mijenjamo ulogu…';
    try {
      const changed = await request('/rest/v1/rpc/change_member_role', {
        method:'POST', data:{ target_user_id:member.user_id, expected_role:member.role, new_role:next }
      });
      teamStatus.textContent = changed
        ? 'Uloga je promijenjena. ' + name + ' · ' + roles[next]
        : 'Nalog se u međuvremenu promijenio. Provjerite listu članova.';
      if (changed && actions.isConnected) {
        actions.closest('li').replaceWith(memberRow({ ...member, role:next }));
        byId(select.id)?.focus();
        return;
      }
    } catch (error) {
      if (error.status === 401) return leave('expired');
      teamStatus.textContent = 'Nismo mogli potvrditi promjenu uloge. Provjerite listu članova.';
    }
    await loadPanel();
    actions.disabled = false;
    if (!byId('members').hidden && document.activeElement === document.body) byId(select.id)?.focus();
  });
  return label;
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
  if (admin && member.user_id !== memberId && (member.role === 'moderator' || member.role === 'user')) {
    title.append(element('small', 'Oznaka naloga · ' + member.user_id.slice(-6)));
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
    const remove = element('button','Obrišite nalog','remove');
    remove.setAttribute('aria-label', 'Obrišite nalog za ' + member.display_name);
    remove.addEventListener('click', () => confirmRemoval(member));
    const actions = element('fieldset',null,'actions');
    actions.setAttribute('aria-label', 'Upravljanje nalogom za ' + member.display_name);
    actions.append(rolePicker(member, actions), action, remove);
    row.append(actions);
  }
  return row;
}

function navigate(view) {
  if ((reader && view === 'pages') || (view === 'profile' && !byId('profile').hidden)) return;
  if ((view === 'members' && !admin) || !canLeave() || !canLeavePages() || !canLeaveProfile()) return;
  profileDirty = false;
  profileStatus.textContent = '';
  byId('login-help').hidden = true;
  resetEditor();
  closeReading();
  byId('sample').replaceChildren();
  closePages();
  createMember.reset();
  password.reset();
  byId('pw-status').textContent = teamStatus.textContent = '';
  for (const tab of document.querySelectorAll('[data-view]')) {
    const active = tab.dataset.view === view;
    byId(tab.dataset.view).hidden = !active;
    if (active) tab.setAttribute('aria-current','page');
    else tab.removeAttribute('aria-current');
  }
  byId('reading').hidden = view !== 'posts' || !reader;
  if (view === 'posts' && reader) {
    byId('posts').hidden = true;
    showReading();
  } else if (view === 'posts') showPosts(admin);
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
    if (!initial && (reader !== (me.role === 'user') || admin !== (me.role === 'admin'))) {
      clearPanel();
      return location.reload();
    }
    memberId = me.user_id;
    if (!profileDirty && !savingProfile) fillProfile(me, user.email);
    admin = me.role === 'admin';
    reader = me.role === 'user';
    byId('pages-tab').hidden = reader;
    byId('new').hidden = reader;
    byId('preview-close').textContent = reader ? '← Nazad na članke' : '← Nazad na uređivanje';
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
  createMember.hidden = false;
  byId('login-help').hidden = true;
  teamStatus.textContent = '';
  byId('member-role').focus();
});
createMember.addEventListener('reset', () => { createMember.hidden = true; });
function validPassword(value) {
  return Array.from(value.trim()).length >= 10 && new TextEncoder().encode(value).length <= 72;
}
const passwordHint = 'Koristite najmanje 10 znakova i najviše 72 bajta.';
createMember.addEventListener('submit', async event => {
  event.preventDefault();
  if (!admin) return;
  const data = { name:byId('display-name').value.trim(), email:byId('member-email').value.trim(),
    password:byId('initial').value, role:byId('member-role').value };
  if (!data.name) return teamStatus.textContent = 'Unesite ime i prezime.';
  if (!validPassword(data.password)) return teamStatus.textContent = passwordHint;
  if (!['moderator','user'].includes(data.role)) return teamStatus.textContent = 'Izaberite ulogu.';
  if (!confirm('Kreirati nalog za ' + data.email + ' s ulogom „' + roles[data.role] + '“?')) return;
  const fields = createMember.querySelector('fieldset');
  fields.disabled = true;
  teamStatus.textContent = 'Dodajemo člana…';
  try {
    await request(memberEndpoint, { method:'POST',data });
    createMember.reset();
    teamStatus.textContent = roles[data.role] + ' je dodan. Email nije poslan.';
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
