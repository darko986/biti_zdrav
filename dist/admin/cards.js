import { element } from '../blog/render.js';
import { fieldsOf } from '../page-fields.js?v=9';

const statusLabel = state => state === 'review' ? 'Spremno za objavu' : state === 'draft' ? 'Nacrt' : 'Na stagingu';

export function showCards(source, published, drafts, open) {
  const intro = drafts.find(row => row.section === 'support');
  document.getElementById('edit-intro').textContent = 'Naslov i uvod' + (intro ? ' · ' + statusLabel(intro.state) : '') + ' →';
  const buttons = [];
  const cards = source.querySelectorAll('.support-card[data-card]');
  for (const card of cards) {
    const key = card.dataset.card;
    const draft = drafts.find(row => row.section === key);
    const saved = draft || published.find(row => row.section === key);
    const [name, summary] = fieldsOf(card).map(field => saved?.changes[field.key] ?? field.node.data.trim());
    const number = card.querySelector('.card-number').textContent.split('/')[0].trim();
    const button = element('button',null,'service-choice');
    button.type = 'button';
    button.dataset.state = draft?.state || 'live';
    button.setAttribute('aria-label', 'Uredite karticu ' + number + ' · ' + name + ' · ' + statusLabel(draft?.state));
    const top = element('span',null,'choice-top');
    top.append(card.querySelector('svg').cloneNode(true), element('span',statusLabel(draft?.state),'choice-state'));
    const footer = element('span',null,'choice-footer');
    footer.append(element('span',number + ' / ' + String(cards.length).padStart(2,'0')),element('span','Uredite →'));
    button.append(top,element('span',name,'choice-title'),element('span',summary,'choice-copy'),footer);
    button.addEventListener('click', () => open(key));
    buttons.push(button);
  }
  if (!buttons.length) throw new Error('Nedostaju kartice usluga.');
  document.getElementById('service-list').replaceChildren(...buttons);
  document.getElementById('card-library').hidden = false;
}

export function cardLabel({block,part}, index) {
  if (index < 4) return ['Naslov kartice','Kratak opis','Naslov detalja','Tekst detalja'][index];
  if (block.matches('summary')) return 'Naslov detalja';
  if (block.matches('h4')) return 'Naslov programa';
  if (block.matches('li')) {
    const n = Array.from(block.parentElement.children).indexOf(block) + 1;
    return 'Stavka ' + n + (part === 1 ? ' · istaknuti tekst' : ' · nastavak');
  }
  return 'Opis programa';
}

// Mirror the company's nested programme headings instead of one long form.
export function groupPrograms(fields, rows) {
  const groups = new Map();
  fields.forEach(({block},index) => {
    if (!block.closest('.company-programs')) return;
    const topic = block.closest('details');
    if (!groups.has(topic)) {
      const group = element('details',null,'program-fields');
      const label = topic.querySelector('summary').firstChild.data.trim();
      const heading = element('summary',label);
      heading.append(element('span','+'));
      group.append(heading);
      rows[index].container.before(group);
      groups.set(topic,group);
    }
    groups.get(topic).append(rows[index].container);
  });
}

export function previewCard(source, rows) {
  // Clone only bundled card markup. Replace text nodes, never parse editor input.
  const card = source.cloneNode(true);
  card.removeAttribute('id');
  const values = new Map(rows.map(row => [row.key,row]));
  for (const {node,key,block} of fieldsOf(card)) {
    const row = values.get(key);
    const text = row.input.value.trim();
    node.data = node.data.replace(/\S[\s\S]*?(?=\s*$)/, () => text);
    if (text !== row.live) {
      for (let group = block.closest('details'); group; group = group.parentElement.closest('details')) {
        group.open = true;
      }
    }
  }
  for (const link of card.querySelectorAll('a')) link.removeAttribute('href');
  for (const item of card.querySelectorAll('[id]')) item.removeAttribute('id');
  return card;
}
