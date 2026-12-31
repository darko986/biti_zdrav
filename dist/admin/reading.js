import { request } from './auth.js?v=2';
import { element, renderPost } from '../blog/render.js';

const byId = id => document.getElementById(id);
const list = byId('reading-list');
const status = byId('reading-status');
const more = byId('reading-more');
const filters = document.querySelectorAll('[data-feed]');
const pageSize = 15;
let generation = 0;
let feed = 'review';

export function closeReading() {
  generation++;
  list.replaceChildren();
  status.textContent = '';
  more.hidden = true;
}

function readingRow(post, endpoint, version, ticket) {
  const row = element('li');
  const title = element('div');
  title.append(element('span', post.category, 'badge'), element('h3', post.title));
  if (post.summary) title.append(element('p', post.summary));
  const open = element('button', 'Pročitajte', 'secondary');
  open.setAttribute('aria-label', 'Pročitajte članak ' + post.title);
  open.addEventListener('click', async () => {
    open.disabled = true;
    status.textContent = 'Otvaramo članak…';
    try {
      const query = new URLSearchParams({
        select:'title,category,summary,body,cover,alt' + (feed === 'published' ? ',published_at' : ''),
        id:'eq.' + post.id, [version]:'eq.' + post[version]
      });
      if (feed === 'review') query.set('state','eq.review');
      const [article] = await request(endpoint + '?' + query);
      if (ticket !== generation) return;
      if (!article) return status.textContent = 'Članak je izmijenjen ili povučen. Osvježite listu.';
      status.textContent = '';
      renderPost(byId('sample'), article, true);
      byId('preview-dialog').showModal();
    } catch {
      if (ticket === generation) status.textContent = 'Članak nije dostupan. Provjerite prijavu i vezu.';
    } finally { open.disabled = false; }
  });
  row.append(title, open);
  return row;
}

export async function showReading(next = feed, append = false) {
  if (!append) closeReading();
  const ticket = generation;
  feed = next;
  const review = feed === 'review';
  const endpoint = review ? '/rest/v1/blog_drafts' : '/rest/v1/blog_posts';
  const version = review ? 'updated_at' : 'revision';
  const query = new URLSearchParams({
    select:'id,title,category,summary,' + version,
    order:(review ? 'updated_at' : 'published_at') + '.desc,id',
    limit:String(pageSize + 1), offset:String(list.childElementCount)
  });
  if (review) query.set('state','eq.review');
  for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.feed === feed));
  more.hidden = true;
  status.textContent = 'Učitavamo članke…';
  try {
    const rows = await request(endpoint + '?' + query);
    if (ticket !== generation) return;
    list.append(...rows.slice(0,pageSize).map(post => readingRow(post, endpoint, version, ticket)));
    more.textContent = 'Prikažite još članaka ↓';
    more.hidden = rows.length <= pageSize;
    status.textContent = list.childElementCount ? '' : review
      ? 'Trenutno nema članaka poslanih na pregled.' : 'Još nema objavljenih članaka.';
  } catch {
    if (ticket !== generation) return;
    status.textContent = 'Nismo mogli učitati članke.';
    more.textContent = 'Pokušajte ponovo';
    more.hidden = false;
  }
}
for (const button of filters) button.addEventListener('click', () => showReading(button.dataset.feed));
more.addEventListener('click', () => showReading(feed, true));
