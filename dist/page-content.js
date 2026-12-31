import { ready } from './admin/auth.js';
import { projectUrl, publishableKey } from './admin/config.js';
import { fieldsOf } from './page-fields.js?v=9';

function syncFaq() {
  const script = document.querySelector('script[type="application/ld+json"]');
  if (!script) return;
  const data = JSON.parse(script.textContent);
  const faq = data['@graph'].find(item => item['@type'] === 'FAQPage');
  if (!faq) return;
  // Preserve the original selection of questions in JSON-LD, including the price exclusion.
  const questions = [...document.querySelectorAll('.faq-list details')].filter(item =>
    item.querySelector('h3').dataset.copy !== 'faq.11');
  if (questions.length !== faq.mainEntity.length) return;
  faq.mainEntity.forEach((entry,index) => {
    entry.name = questions[index].querySelector('h3').firstChild.data.trim();
    entry.acceptedAnswer.text = questions[index].querySelector('p').textContent.trim();
  });
  script.textContent = JSON.stringify(data).replaceAll('<', '\\u003c');
}

async function loadContent() {
  if (!ready) return;
  const fields = fieldsOf(document);
  const sections = [...new Set(fields.map(field => field.group))];
  if (!sections.length) return;
  const params = new URLSearchParams({ select:'section,changes', section:'in.(' + sections.join(',') + ')' });
  const response = await fetch(projectUrl + '/rest/v1/page_content?' + params, {
    headers:{apikey:publishableKey}, cache:'no-store', credentials:'omit', signal:AbortSignal.timeout(8000)
  });
  if (!response.ok) return;
  const published = new Map((await response.json()).map(row => [row.section,row.changes]));
  const changed = new Set();
  for (const {node,block,group,key} of fields) {
    const text = published.get(group)?.[key];
    if (typeof text !== 'string' || !text.trim() || text.length > 4000) continue;
    // A fresh text node lets the existing script switch remember the new Latin spelling.
    node.replaceWith(document.createTextNode(node.data.replace(/\S[\s\S]*?(?=\s*$)/, () => text)));
    changed.add(block);
  }
  if (typeof renderScript === 'function') changed.forEach(block => renderScript(block));
  if (published.has('faq')) {
    syncFaq();
    document.querySelector('#script-switch')?.addEventListener('scriptchange',syncFaq);
  }
}

// Static HTML remains readable offline or if staging is unavailable.
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => loadContent().catch(() => {}));
} else loadContent().catch(() => {});
