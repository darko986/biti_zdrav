# Pristup timu na stagingu

Stranice `dist/login/` i `dist/admin/` rade lokalno i pod
`https://darko986.github.io/biti_zdrav_staging/`. Javni sajt ostaje statički.
GitHub Pages isporučuje javni HTML, a podatke tima štiti PostgreSQL.
Prva faza pokriva prijavu, pregled vlastitog profila, odjavu i upravljanje
pristupom moderatora. Uređivanje tekstova i objava dolaze kasnije.

## Podešavanje zasebnog Supabase projekta

1. Kreirajte `biti-zdrav-staging` na [Supabaseu](https://supabase.com/dashboard).
   Koristite zaseban projekat bez produkcijskih podataka. Lozinku baze sačuvajte privatno.
2. U **Authentication → Sign In / Providers** omogućite Email s lozinkom,
   isključite javnu registraciju (**Allow new users to sign up**) i anonimnu prijavu.
   Pod **URL Configuration** postavite Site URL na
   `https://darko986.github.io/biti_zdrav_staging/login/`.
3. U SQL Editoru staging projekta jednom pokrenite [20261230144938_bz_team.sql](migrations/20261230144938_bz_team.sql).
   Ostavite `public` dostupan preko Data API-ja. Ne izlažite šemu `bz_private`.
4. U **Authentication → Users** napravite zasebne naloge za članove tima.
   Moderator ne treba pristup Supabase konzoli niti GitHub repozitorijumu.
   Provjerite identitet vlasnika email adresa. Koristite jedinstvene lozinke
   i siguran način predaje. Ne upisujte lozinke u SQL, Git ili chat.
5. U SQL Editoru zamijenite oznake za UUID stvarnim korisničkim ID-jevima iz
   Authentication → Users. Prvo provjerite da se ID-jevi poklapaju s adresama.
   Pokrenite samo redove za naloge koje ste napravili.

```sql
insert into public.bz_team (user_id, display_name, role)
values ('UUID_ADMINA', 'Darko', 'admin');

insert into public.bz_team (user_id, display_name, role)
values ('UUID_MODERATORA', 'Nebojša Šajinović', 'moderator');
```

6. U [config.js](../dist/admin/config.js) unesite Project URL u obliku
   `https://REF.supabase.co` bez završne kose crte i javni Publishable key
   (`sb_publishable_…`) iz Connect dijaloga ili Settings → API Keys.
   Vrijednost `connect-src` u `dist/login/index.html` i `dist/admin/index.html`
   mora odgovarati tačno tom projektu.
   Nikada ne koristite tajni ključ, `service_role` ili lozinku baze u stranici.
   Bez tih javnih postavki prijava je isključena.
7. Lokalno pokrenite `python3 -m http.server 4173 --bind 127.0.0.1 --directory dist`
   i otvorite [prijavu](http://127.0.0.1:4173/login/). Nakon objave na stagingu
   provjerite i [staging prijavu](https://darko986.github.io/biti_zdrav_staging/login/).

## Provjera pristupa

- Bez sesije otvaranje `admin/` vodi na `login/`. Nalog bez aktivnog članstva nema pristup panelu.
- Administrator vidi tim i može promijeniti samo status pristupa moderatora.
  Dodjela uloga ostaje u SQL Editoru. Isključenje ne briše Auth nalog.
- U drugom pregledniku provjerite da moderator vidi samo svoj profil. Isključite
  mu pristup, vratite se na karticu moderatora i provjerite da ponovni upit
  više ne vraća profil. Omogućite pristup pa se prijavite ponovo.
- Pristupni token čuva se u sessionStorage do odjave ili isteka.
  Nema automatske obnove. Nakon isteka potrebna je ponovna prijava.
  GitHub Pages projekti istog vlasnika dijele domen. Koristite samo testne
  naloge i ne unosite podatke klijenata. Prije produkcije odvojite okruženja.
- [SQL test](tests/team.sql) pokreće se samo u praznoj, privremenoj lokalnoj
  PostgreSQL bazi. Test pravi lokalne zamjene za Supabase Auth.
  Ne pokrećite ga u Supabase projektu.
