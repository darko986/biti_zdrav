// Stable HTML markers are the allowlist. A field is a single text node, never markup.
export const groups = {
  'Početna stranica': {
    home: 'Uvod i slogan', support: 'Usluge na početnoj', practice: 'Područja rada',
    bio: 'Biografija i obrazovanje', approach: 'Naš pristup', first: 'Prvi razgovor',
    faq: 'Česta pitanja', booking: 'Dogovor i kontakt'
  },
  'Stranice usluga': {
    'individualna-psihoterapija': 'Individualna psihoterapija', parovi: 'Parovi',
    porodica: 'Porodica', adolescenti: 'Adolescenti',
    'profesionalna-orijentacija': 'Profesionalna orijentacija',
    savjetovanje: 'Savjetovanje', kompanije: 'Kompanije'
  },
  'Teme': { anksioznost: 'Anksioznost', depresija: 'Depresija' }
};

export function fieldsOf(root, section) {
  const fields = [];
  for (const block of root.querySelectorAll('[data-copy]')) {
    const [sectionName, id] = block.dataset.copy.split('.');
    // A card has its own revision, while text keys stay stable within its markup.
    const group = block.closest('[data-card]')?.dataset.card || sectionName;
    if (section && group !== section) continue;
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    let part = 0;
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.parentElement.closest('[aria-hidden="true"]') || !/\p{L}/u.test(node.data)) continue;
      fields.push({node, group, key: id + '.' + (++part), block, part});
    }
  }
  return fields;
}
