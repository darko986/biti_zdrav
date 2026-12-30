import { ready, token, signIn } from './auth.js';

const form = document.querySelector('#login');
const fields = form.querySelector('fieldset');
const password = form.querySelector('#password');
const reveal = form.querySelector('#reveal');
const status = document.querySelector('#status');

if (!ready) {
  status.textContent = 'Prijava još nije aktivna. Čekamo povezivanje sa staging bazom.';
} else if (token()) {
  location.replace('../admin/');
} else {
  fields.disabled = false;
  if (location.search === '?denied') status.textContent = 'Nalog nema pristup. Obratite se administratoru.';
  if (location.search === '?expired') status.textContent = 'Prijava je istekla. Prijavite se ponovo.';
}

function showPassword(visible) {
  password.type = visible ? 'text' : 'password';
  reveal.textContent = visible ? 'Sakrij' : 'Prikaži';
  reveal.setAttribute('aria-label', reveal.textContent + ' lozinku');
}
reveal.addEventListener('click', () => showPassword(password.type === 'password'));

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (fields.disabled) return;
  fields.disabled = true;
  showPassword(false);
  status.textContent = 'Provjeravamo podatke…';
  try {
    await signIn(form.querySelector('#email').value.trim(), password.value);
    location.replace('../admin/');
  } catch (error) {
    fields.disabled = false;
    status.textContent = error.status === 400 ? 'Provjerite email adresu i lozinku pa pokušajte ponovo.'
      : error.status === 429 ? 'Previše pokušaja. Pokušajte ponovo kasnije.'
      : 'Prijava trenutno nije dostupna. Provjerite vezu i pokušajte ponovo.';
    password.focus();
  } finally {
    password.value = '';
  }
});
