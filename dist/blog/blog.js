import { ready } from '../admin/auth.js';
import { projectUrl, publishableKey } from '../admin/config.js';
import { element, renderPost, coverImage, meta } from './render.js';

const feed = document.querySelector('#feed');
const message = document.querySelector('#message');
const more = document.querySelector('#more');
const id = new URLSearchParams(location.search).get('clanak');
const pageSize = 6;

function card(post) {
  const link = element('a', null, 'article-card');
  link.href = '?clanak=' + encodeURIComponent(post.id);
  const photo = coverImage(post);
  if (photo) link.append(photo);
  link.append(meta(post),element('h2', post.title));
  if (post.summary) link.append(element('p', post.summary));
  link.append(element('span','Pročitajte članak →'));
  return link;
}

async function load() {
  more.hidden = true;
  message.textContent = 'Učitavamo članke…';
  if (id) {
    const back = document.querySelector('#return');
    back.href = './';
    back.textContent = '← Svi članci';
  }
  try {
    if (!ready) throw new Error();
    const params = new URLSearchParams({ select: 'id,title,category,summary,cover,alt,published_at' });
    if (id) {
      if (!/^[a-f0-9-]{36}$/i.test(id)) return message.textContent = 'Članak nije dostupan.';
      params.set('id','eq.' + id);
      params.set('select',params.get('select') + ',body');
    } else {
      params.set('order','published_at.desc,id');
      params.set('offset', feed.childElementCount);
      params.set('limit',pageSize + 1);
    }
    const response = await fetch(projectUrl + '/rest/v1/blog_posts?' + params, {
      headers: { apikey: publishableKey }, cache: 'no-store', signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error();
    const posts = await response.json();
    message.textContent = '';
    if (id && posts.length) {
      document.querySelector('#intro').hidden = true;
      document.title = posts[0].title + ' | BITI ZDRAV';
      const article = element('article');
      renderPost(article, posts[0]);
      feed.replaceChildren(article);
    } else if (id) {
      message.textContent = 'Članak više nije dostupan.';
    } else {
      feed.classList.add('cards');
      feed.append(...posts.slice(0,pageSize).map(card));
      if (!feed.childElementCount) message.textContent = 'Još nema objavljenih članaka.';
      more.hidden = posts.length <= pageSize;
      more.textContent = 'Prikažite još članaka ↓';
    }
  } catch {
    message.textContent = 'Nismo mogli učitati blog.';
    more.textContent = 'Pokušajte ponovo';
    more.hidden = false;
  }
}
more.addEventListener('click', load);
load();
