import { request } from './auth.js?v=2';
import { element } from '../blog/render.js';
import { fieldsOf, groups } from '../page-fields.js';
import { confirmPublication } from './publication.js?v=8';

const $ = id => document.getElementById(id);
const select = $('page-select');
const form = $('page-form');
const fields = $('page-fields');
const status = $('page-status');
const result = $('page-result');
const filter = $('changed-only');
const retry = $('reload-page');
const drafts = '/rest/v1/page_drafts';
const content = '/rest/v1/page_content';
const options = new Map();
let section = 'home', admin = false, ticket = 0;
let draft, published, rows = [], busy = false;

for (const [title, sections] of Object.entries(groups)) {
  const group = element('optgroup');
  group.label = title;
  for (const [key,label] of Object.entries(sections)) {
    const option = new Option(label,key);
    group.append(option);
    options.set(key,{option,label});
  }
  select.append(group);
}

const dirty = () => rows.some(row => row.input.value.trim() !== row.saved);
export function canLeavePages() {
  return !busy && (!dirty() || confirm('Napustiti odjeljak bez čuvanja izmjena?'));
}
window.addEventListener('beforeunload', event => {
  if (busy || dirty()) {
    event.preventDefault();
    event.returnValue = true;
  }
});

export function closePages() {
  ticket++;
  rows = [];
  draft = published = null;
  fields.replaceChildren();
  form.hidden = true;
  result.textContent = '';
  filter.checked = false;
  retry.hidden = true;
}

function tagOption(key, state) {
  const item = options.get(key);
  if (item) item.option.textContent = item.label + (state === 'review' ? ' · Spremno za objavu' : state === 'draft' ? ' · Nacrt' : '');
}

function updateState() {
  const count = rows.filter(row => row.input.value.trim() !== row.live).length;
  const ready = draft?.state === 'review' && !dirty();
  const state = dirty() ? 'Nesačuvano' : ready ? 'Spremno za objavu' : draft ? 'Nacrt' : 'Trenutni tekst';
  $('page-state').textContent = state + ' · Izmjene: ' + count;
  $('approve-page').textContent = admin || ready ? 'Objavite na stagingu' : 'Sačuvajte';
  $('discard-page').hidden = !admin || !draft;
  $('no-changes').hidden = !filter.checked || count > 0;
}

function fit(input) {
  input.rows = Math.max(2,Math.min(16, Math.ceil(input.value.length / 65) + 1));
}

function fieldLabel({block,part},index) {
  const kind = block.closest('.faq-list') ? (block.matches('h3') ? 'Pitanje' : 'Odgovor')
    : block.matches('h1,h2,h3,h4,a') ? 'Naslov'
    : block.matches('li') ? 'Stavka' : block.matches('summary') ? 'Naslov detalja'
    : block.matches('dt,dd') ? 'Kvalifikacije' : 'Tekst';
  return (index+1) + '. ' + kind + (part > 1 ? ' · nastavak' : '');
}

function makeRow(field,index) {
  const source = field.node.data.trim();
  const key = field.key;
  const live = published?.changes[key] ?? source;
  const saved = draft ? draft.changes[key] ?? source : live;
  const container = element('div',null,'copy-field');
  const heading = element('div',null,'heading-row');
  const label = element('label',fieldLabel(field,index));
  const input = element('textarea');
  label.htmlFor = input.id = 'copy-' + index;
  input.required = true;
  input.maxLength = 4000;
  input.value = saved;
  const previous = element('p','Na stagingu: ' + live,'previous');
  const reset = element('button','Vratite izvorni tekst','back');
  reset.type = 'button';
  heading.append(label, reset);
  container.append(heading, previous, input);
  fields.append(container);
  const row = {key,container,input,source,live,saved,refresh};
  function refresh() {
    previous.textContent = 'Na stagingu: ' + row.live;
    const changed = input.value.trim() !== row.live;
    previous.hidden = !changed;
    container.classList.toggle('modified',changed);
    reset.hidden = input.value.trim() === source && !changed;
    reset.textContent = changed ? 'Vratite tekst sa staginga' : 'Vratite izvorni tekst';
    fit(input);
  }
  input.addEventListener('input', () => {
    result.textContent = '';
    refresh();
    updateState();
  });
  reset.addEventListener('click', () => {
    input.value = input.value.trim() !== row.live ? row.live : source;
    input.dispatchEvent(new Event('input'));
    input.focus();
  });
  refresh();
  return row;
}

function applyFilter() {
  for (const row of rows) row.container.hidden = filter.checked && row.input.value.trim() === row.live;
  updateState();
}
filter.addEventListener('change',applyFilter);

export async function openPages(isAdmin) {
  closePages();
  admin = isAdmin;
  const id = ticket;
  select.value = section;
  status.textContent = 'Učitavamo tekstove…';
  const home = Object.hasOwn(groups['Početna stranica'], section);
  const page = home ? '../index.html' : '../' + section + '.html';
  const anchors = {support:'podrska', practice:'podrucja-rada', bio:'o-savjetovalistu',
    approach:'pristup', first:'prvi-razgovor', faq:'pitanja', booking:'dogovor'};
  $('open-page').href = page + (anchors[section] ? '#' + anchors[section] : '');
  try {
    const [source, live, versions, pending] = await Promise.all([
      fetch(page,{cache:'no-store'}).then(response => {
        if (!response.ok) throw new Error();
        return response.text();
      }),
      request(content + '?section=eq.' + section),
      request(drafts + '?section=eq.' + section),
      request(drafts + '?select=section,state')
    ]);
    if (id !== ticket) return;
    // Read bundled HTML in an inert template. Editor values are always plain text.
    const template = document.createElement('template');
    template.innerHTML = source;
    const definitions = fieldsOf(template.content,section);
    if (!definitions.length) throw new Error();
    for (const key of options.keys()) tagOption(key);
    for (const row of pending) tagOption(row.section,row.state);
    [published] = live;
    [draft] = versions;
    rows = definitions.map(makeRow);
    form.hidden = false;
    status.textContent = draft ? 'Sačuvano · ' + new Date(draft.updated_at).toLocaleString('bs-BA') : '';
    applyFilter();
  } catch {
    if (id !== ticket) return;
    status.textContent = 'Tekstovi nisu učitani. Provjerite vezu i prijavu.';
    retry.hidden = false;
  }
}

select.addEventListener('change', () => {
  if (!canLeavePages()) return select.value = section;
  section = select.value;
  openPages(admin);
});
retry.addEventListener('click', () => { if (canLeavePages()) openPages(admin); });

const versionFilter = () => '?section=eq.' + section + '&revision=eq.' + draft.revision;
function conflicts() {
  result.textContent = 'Verzija se promijenila. Kopirajte svoje izmjene i ponovo učitajte odjeljak.';
  retry.hidden = false;
  retry.scrollIntoView({block:'center'});
  status.textContent = result.textContent;
}
function setBusy(value) {
  busy = select.disabled = form.querySelector('fieldset').disabled = value;
}

$('discard-page').addEventListener('click',async () => {
  if (!admin || !draft || busy || !confirm('Odbaciti zajednički nacrt? Objavljeni tekst ostaje isti.')) return;
  setBusy(true);
  try {
    const removed = await request(drafts + versionFilter(),{method:'DELETE'});
    if (!removed.length) return conflicts();
    await openPages(admin);
  } catch { result.textContent = 'Nismo mogli potvrditi odbacivanje nacrta.'; }
  finally { setBusy(false); }
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  const publish = event.submitter?.value === 'publish';
  if (busy || !rows.length) return;
  const invalid = rows.find(row => !row.input.value.trim() || row.input.value.length > 4000);
  if (invalid) {
    filter.checked = false;
    applyFilter();
    result.textContent = 'Unesite tekst dužine do 4.000 znakova.';
    invalid.input.focus();
    return;
  }
  const count = rows.filter(row => row.input.value.trim() !== row.live).length;
  if (!count) return result.textContent = 'Nema izmjena u odnosu na staging.';
  const title = options.get(section).label;
  const changes = Object.fromEntries(rows.filter(row => row.input.value.trim() !== row.source)
    .map(row => [row.key,row.input.value.trim()]));
  setBusy(true);
  const id = ticket;
  let publishing = false;
  try {
    if (publish && admin && !await confirmPublication({title,section:true,saved:false})) return;
    if (!publish || dirty() || !draft || (!admin && draft.state !== 'review')) {
      result.textContent = 'Čuvamo izmjene…';
      const data = {changes,state:publish && !admin ? 'review' : 'draft'};
      if (!draft) Object.assign(data,{section,base_revision:published?.revision ?? null});
      const [saved] = await request(drafts + (draft ? versionFilter() : ''),{method:draft ? 'PATCH' : 'POST',data});
      if (id !== ticket) return;
      if (!saved) return conflicts();
      draft = saved;
      for (const row of rows) row.saved = row.input.value.trim();
      status.textContent = 'Sačuvano · ' + new Date(saved.updated_at).toLocaleString('bs-BA');
      tagOption(section,draft.state);
      updateState();
    }
    if (!publish) return result.textContent = 'Nacrt je sačuvan.';
    if (!admin) {
      result.textContent = 'Spremno za objavu.';
      if (!await confirmPublication({title,section:true,saved:true})) return;
    }
    if (id !== ticket) return;
    publishing = true;
    result.textContent = 'Objavljujemo izmjene…';
    const ok = await request('/rest/v1/rpc/publish_page_content',{method:'POST',
      data:{section_key:section,expected_revision:draft.revision}});
    if (id !== ticket) return;
    if (!ok) return conflicts();
    published = draft;
    draft = null;
    for (const row of rows) {
      row.live = row.saved;
      row.refresh();
    }
    tagOption(section);
    status.textContent = '';
    filter.checked = false;
    applyFilter();
    result.textContent = 'Izmjene su objavljene na stagingu.';
  } catch (error) {
    if (id !== ticket) return;
    if (['23505','40001'].includes(error.code)) return conflicts();
    result.textContent = publishing ? 'Nismo mogli potvrditi objavu. Provjerite staging i ponovo učitajte odjeljak.'
      : 'Nismo mogli potvrditi izmjene. Provjerite vezu i prijavu prije ponovnog pokušaja.';
    if (publishing) retry.hidden = false;
  } finally { setBusy(false); }
});
