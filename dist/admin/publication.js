const dialog = document.getElementById('publication');
const name = document.getElementById('publication-name');
const preview = document.getElementById('publication-preview');

// Moderators decide after saving. Admins can still publish directly from the editor.
export function confirmPublication({ title, section = false, saved, card, previewOnly = false }) {
  name.textContent = title;
  name.parentElement.hidden = !!card;
  document.getElementById('publication-state').textContent = previewOnly ? 'Usluge na početnoj'
    : saved ? 'Spremno za objavu' : 'Potvrda objave';
  document.getElementById('publication-title').textContent = previewOnly
    ? 'Pregled kartice' : 'Želite li sada objaviti na stagingu?';
  preview.hidden = !card;
  if (card) preview.replaceChildren(card);
  const effect = card ? 'Na stagingu će se promijeniti samo ova kartica.' : section
    ? 'Sve izmjene ovog odjeljka biće javno vidljive na stagingu.'
    : 'Članak će biti javno dostupan na staging blogu.';
  document.getElementById('publication-help').textContent = previewOnly
    ? 'Otvorite detalje da provjerite tekst. Pregled ne čuva izmjene.' : effect +
    (saved ? ' Ako odložite objavu, sačuvana verzija ostaje u panelu.' : '');
  dialog.querySelector('[value="publish"]').hidden = previewOnly;
  dialog.querySelector('[value="later"]').textContent = previewOnly
    ? '← Nazad na uređivanje' : saved ? 'Ostavite za kasnije' : 'Odustanite';
  dialog.returnValue = 'later';
  dialog.showModal();
  dialog.scrollTop = 0;
  return new Promise(resolve => {
    dialog.addEventListener('close', () => {
      name.textContent = '';
      preview.replaceChildren();
      resolve(dialog.returnValue === 'publish');
    }, { once:true });
  });
}
