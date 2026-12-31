const dialog = document.getElementById('publication');
const name = document.getElementById('publication-name');

// Moderators decide after saving. Admins can still publish directly from the editor.
export function confirmPublication({ title, section = false, saved }) {
  name.textContent = title;
  document.getElementById('publication-state').textContent = saved ? 'Spremno za objavu' : 'Potvrda objave';
  const effect = section
    ? 'Sve izmjene ovog odjeljka biće javno vidljive na stagingu.'
    : 'Članak će biti javno dostupan na staging blogu.';
  document.getElementById('publication-help').textContent = effect +
    (saved ? ' Ako odložite objavu, sačuvana verzija ostaje u panelu.' : '');
  dialog.querySelector('[value="later"]').textContent = saved ? 'Ostavite za kasnije' : 'Odustanite';
  dialog.returnValue = 'later';
  dialog.showModal();
  return new Promise(resolve => {
    dialog.addEventListener('close', () => {
      name.textContent = '';
      resolve(dialog.returnValue === 'publish');
    }, { once:true });
  });
}
