import { request } from './auth.js?v=2';
import { element, cleanBody, safeLink, renderPost } from '../blog/render.js';
import { confirmPublication } from './publication.js?v=8';

const byId = id => document.getElementById(id);
const form = byId('write');
const body = byId('body');
const fields = form.querySelector('fieldset');
const file = byId('cover');
const message = byId('save-status');
const list = byId('articles');
const more = byId('more');
const info = byId('post-status');
const posts = '/rest/v1/blog_drafts';
const blog = '/rest/v1/blog_posts';
const pageSize = 20;
let current, admin, cover, dirty = false, uploading = false, busy = false;
let publishedVersion;
let batch = 0;

export function canLeave() {
  return !busy && !uploading && (!dirty || confirm('Napustiti članak bez čuvanja izmjena?'));
}

export function resetEditor() {
  batch++;
  dirty = false;
  current = null;
  publishedVersion = null;
  form.reset();
  body.replaceChildren();
  setCover(null);
  list.replaceChildren();
  byId('preview-dialog').close();
  byId('sample').replaceChildren();
  byId('editor').hidden = true;
}

function updatePublishButton() {
  const button = byId('publish');
  const live = !dirty && current && current.updated_at === publishedVersion;
  const ready = !dirty && current?.state === 'review' && !live;
  button.disabled = !!live;
  button.textContent = live ? 'Objavljeno na stagingu' : admin || ready ? 'Objavite na stagingu' : 'Sačuvajte';
  byId('post-save-help').hidden = admin || ready || !!live;
}

function markDirty() {
  dirty = true;
  message.textContent = '';
  updatePublishButton();
}
form.addEventListener('input', markDirty);
window.addEventListener('beforeunload', event => {
  if (dirty || busy || uploading) {
    event.preventDefault();
    event.returnValue = true;
  }
});

function action(text, fn, className = 'back') {
  const button = element('button', text, className);
  button.addEventListener('click', async () => {
    button.disabled = true;
    try { await fn(); }
    catch { info.textContent = 'Izmjena nije uspjela. Osvježite listu i provjerite prijavu.'; }
    finally { button.disabled = false; }
  });
  return button;
}

function linkFor(post) {
  const link = element('a', 'Na stagingu ↗', 'back');
  link.href = '../blog/?clanak=' + post.id;
  link.target = '_blank';
  link.rel = 'noopener';
  return link;
}

function versionFilter(post) {
  return '?id=eq.' + post.id + '&updated_at=eq.' + encodeURIComponent(post.updated_at);
}

function postRow(post) {
  const row = element('li');
  const published = post.blog_posts;
  const upToDate = published?.revision === post.updated_at;
  const state = upToDate ? 'Objavljeno' : post.state === 'review' ? 'Spremno za objavu' : 'Nacrt';
  const title = element('div');
  title.append(element('span', state + (published && !upToDate ? ' · Ranija verzija je javna' : ''), 'badge'),
    element('h3', post.title), element('small', post.category + ' · ' + new Date(post.updated_at).toLocaleDateString('bs-BA')));
  const controls = element('div',null,'actions');
  if (published) controls.append(linkFor(post));
  controls.append(action('Uredite', async () => {
    const [article] = await request(posts + versionFilter(post));
    if (!article) return info.textContent = 'Članak je promijenjen. Osvježite listu.';
    if (!byId('posts').hidden) edit(article, published?.revision);
  }, 'secondary'));
  if (admin) controls.append(action(published ? 'Povucite sa staginga' : 'Obrišite', async () => {
    const warning = published ? 'Povući javni članak sa staginga i sačuvati radnu verziju?' : 'Trajno obrisati ovaj članak?';
    if (!confirm(warning)) return;
    const path = published ? blog + '?id=eq.' + post.id + '&revision=eq.' + encodeURIComponent(published.revision)
      : posts + versionFilter(post);
    const removed = await request(path, { method: 'DELETE' });
    await showPosts(admin, removed.length ? (published ? 'Članak je povučen.' : 'Članak je obrisan.') : 'Verzija se promijenila.');
  }));
  row.append(title, controls);
  return row;
}

export async function showPosts(isAdmin, notice = '', append = false) {
  admin = isAdmin;
  const ticket = ++batch;
  if (!append) list.replaceChildren();
  info.textContent = 'Učitavamo članke…';
  more.hidden = true;
  try {
    const rows = await request(posts + '?select=id,title,category,updated_at,state,blog_posts(revision)' +
      '&order=updated_at.desc,id&limit=' + (pageSize + 1) + '&offset=' + list.childElementCount);
    if (batch !== ticket) return;
    list.append(...rows.slice(0,pageSize).map(postRow));
    more.textContent = 'Prikažite još članaka ↓';
    more.hidden = rows.length <= pageSize;
    info.textContent = notice || (list.childElementCount ? '' : 'Još nemate članaka. Odaberite „Novi članak“ za početak.');
  } catch {
    if (batch !== ticket) return;
    info.textContent = notice + ' Nismo mogli učitati listu.';
    more.textContent = 'Pokušajte ponovo';
    more.hidden = false;
  }
}
more.addEventListener('click', () => showPosts(admin,'',true));

function edit(article, liveVersion) {
  resetEditor();
  current = article;
  publishedVersion = liveVersion;
  byId('posts').hidden = true;
  byId('editor').hidden = false;
  byId('editor-title').textContent = article ? 'Uređivanje članka' : 'Novi članak';
  updatePublishButton();
  byId('image-status').textContent = message.textContent = '';
  if (article) {
    for (const key of ['title','category','summary','alt']) byId(key).value = article[key];
    setCover(article.cover);
    body.replaceChildren(...cleanBody(article.body).childNodes);
    if (article.state === 'review' && article.updated_at !== publishedVersion)
      message.textContent = 'Spremno za objavu.';
  }
  byId('editor').scrollIntoView();
  byId('title').focus({preventScroll:true});
}
byId('new').addEventListener('click', () => edit(null));
byId('close-editor').addEventListener('click', () => {
  if (!canLeave()) return;
  resetEditor();
  byId('posts').hidden = false;
  showPosts(admin);
  byId('new').focus();
});

function setCover(value) {
  cover = value;
  const img = byId('thumbnail');
  byId('photo').hidden = !value;
  byId('alt').required = !!value;
  if (value) img.src = value;
  else {
    img.removeAttribute('src');
    byId('alt').value = '';
    file.value = '';
  }
}

byId('remove-photo').addEventListener('click', () => {
  setCover(null);
  byId('image-status').textContent = '';
  markDirty();
});

file.addEventListener('change', async () => {
  const image = file.files[0];
  if (!image) return;
  const status = byId('image-status');
  uploading = file.disabled = true;
  status.textContent = 'Pripremamo fotografiju…';
  try {
    if (!['image/jpeg','image/png','image/webp'].includes(image.type) || image.size > 8 * 1024 ** 2) throw new Error();
    const bitmap = await createImageBitmap(image);
    const canvas = document.createElement('canvas');
    const scale = Math.min(1,1280 / Math.max(bitmap.width,bitmap.height));
    canvas.width = Math.max(1,Math.round(bitmap.width * scale));
    canvas.height = Math.max(1,Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    bitmap.close();
    for (const quality of [.84,.7,.55,.4]) {
      const data = canvas.toDataURL('image/jpeg',quality);
      if (data.length > 480000) continue;
      setCover(data);
      byId('alt').value = '';
      status.textContent = '';
      markDirty();
      return;
    }
    throw new Error();
  } catch {
    file.value = '';
    status.textContent = 'Fotografija nije dodana. Izaberite manji JPG, PNG ili WebP do 8 MB.';
  } finally { uploading = file.disabled = false; }
});

// Keep the browser's selection and undo history. Only whitelisted markup is saved.
body.addEventListener('paste', event => {
  event.preventDefault();
  document.execCommand('insertText',false,event.clipboardData.getData('text/plain'));
});
body.addEventListener('drop', event => event.preventDefault());
for (const button of document.querySelectorAll('[data-cmd]')) {
  button.addEventListener('mousedown', event => event.preventDefault());
  button.addEventListener('click', () => {
    const {cmd,value} = button.dataset;
    body.focus();
    if (!body.contains(getSelection().anchorNode)) return;
    let argument = value;
    if (cmd === 'createLink') {
      if (getSelection().isCollapsed) return message.textContent = 'Označite tekst koji želite pretvoriti u link.';
      const address = prompt('Adresa linka', 'https://');
      if (!address) return;
      argument = safeLink(address);
      if (!argument) return message.textContent = 'Unesite potpunu http ili https adresu.';
    }
    document.execCommand(cmd,false,argument);
    markDirty();
  });
}

function readForm() {
  const data = {cover, body:cleanBody(body.innerHTML).innerHTML};
  for (const key of ['title','summary','category','alt']) data[key] = byId(key).value.trim();
  return data;
}
byId('preview').addEventListener('click', () => {
  renderPost(byId('sample'),readForm(),true);
  byId('preview-dialog').showModal();
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || uploading) return;
  const publish = event.submitter?.value === 'publish';
  const data = readForm();
  data.state = publish && !admin ? 'review' : 'draft';
  if (!data.title || !data.category || (cover && !data.alt)) return message.textContent = 'Popunite obavezna polja.';
  if (publish && !body.textContent.trim()) return message.textContent = 'Unesite tekst članka.';
  if (data.body.length > 100000) return message.textContent = 'Tekst je predugačak. Skratite članak.';
  const ticket = batch;
  let publishing = false;
  busy = fields.disabled = true;
  body.contentEditable = 'false';
  try {
    if (publish && admin && !await confirmPublication({title:data.title, saved:false})) return;
    // Reopening a ready article must not rewrite the version being confirmed.
    if (!publish || dirty || !current || (!admin && current.state !== 'review')) {
      message.textContent = 'Čuvamo članak…';
      const [saved] = await request(posts + (current ? versionFilter(current) : ''), {method:current ? 'PATCH' : 'POST',data});
      if (ticket !== batch) return;
      if (!saved) return message.textContent = 'Članak je u međuvremenu izmijenjen. Kopirajte tekst prije ponovnog otvaranja.';
      current = saved;
      dirty = false;
      byId('editor-title').textContent = 'Uređivanje članka';
      updatePublishButton();
    }
    if (!publish) return message.textContent = 'Nacrt je sačuvan.';
    if (!admin) {
      message.textContent = 'Spremno za objavu.';
      if (!await confirmPublication({title:current.title, saved:true})) return;
    }
    if (ticket !== batch) return;
    publishing = true;
    message.textContent = 'Objavljujemo članak…';
    const published = await request('/rest/v1/rpc/publish_blog_post', { method:'POST',
      data:{post_id:current.id,expected_version:current.updated_at} });
    if (ticket !== batch) return;
    if (!published) return message.textContent = 'Verzija je promijenjena. Ponovo otvorite članak prije objave.';
    publishedVersion = current.updated_at;
    updatePublishButton();
    message.replaceChildren('Članak je objavljen. ', linkFor(current));
  } catch {
    if (ticket !== batch) return;
    message.textContent = publishing
      ? 'Nismo mogli potvrditi objavu. Provjerite listu članaka.'
      : 'Nismo mogli potvrditi čuvanje. Kopirajte tekst i provjerite vezu i prijavu.';
  } finally {
    busy = fields.disabled = false;
    body.contentEditable = 'true';
  }
});
