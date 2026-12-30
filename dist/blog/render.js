export function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (className) el.className = className;
  return el;
}

export function safeLink(value) {
  try {
    const url = new URL(value);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch { /* Ignore invalid links. */ }
}

// Parse in an inert template and rebuild only permitted elements. Never attach stored HTML.
const allowed = new Set(['p','div','br','b','strong','i','em','h2','ul','ol','li','a']);
export function cleanBody(html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const result = element('div');
  function copy(from, into, depth) {
    if (depth > 48) return;
    for (const node of from.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        into.append(node.data);
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const tag = node.localName;
        if (['script','style','svg','math','iframe','object'].includes(tag)) continue;
        const link = tag === 'a' && safeLink(node.getAttribute('href'));
        if (!allowed.has(tag) || (tag === 'a' && !link)) {
          copy(node, into, depth + 1);
          continue;
        }
        const child = element(tag);
        if (link) {
          child.href = link;
          child.rel = 'noopener noreferrer';
        }
        copy(node, child, depth + 1);
        into.append(child);
      }
    }
  }
  copy(template.content, result, 0);
  return result;
}

export function coverImage(post) {
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(post.cover)) return null;
  const img = element('img');
  img.alt = post.alt;
  img.src = post.cover;
  img.loading = 'lazy';
  return img;
}

export function meta(post) {
  const date = post.published_at && new Date(post.published_at).toLocaleDateString('bs-BA');
  return element('p', [post.category,date].filter(Boolean).join(' · '), 'article-meta');
}

export function renderPost(article, post, preview = false) {
  const title = element(preview ? 'h2' : 'h1', post.title || 'Bez naslova');
  if (preview) title.id = 'preview-heading';
  article.className = 'story';
  article.replaceChildren(meta(post), title);
  if (post.summary) article.append(element('p', post.summary, 'lead'));
  const img = coverImage(post);
  if (img) article.append(img);
  const body = cleanBody(post.body);
  body.className = 'prose';
  article.append(body);
}
