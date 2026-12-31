# Pristup timu na stagingu

Stranice `dist/login/` i `dist/admin/` rade lokalno i pod
`https://darko986.github.io/biti_zdrav_staging/`. Javni sajt ostaje statički.
GitHub Pages isporučuje javni HTML, a podatke tima štiti PostgreSQL.
Panel podržava prijavu, upravljanje članovima, uređivanje bloga i objavu
na stagingu. Produkcijski sajt i baza se ne koriste.

## Podešavanje zasebnog Supabase projekta

1. Kreirajte `biti-zdrav-staging` na [Supabaseu](https://supabase.com/dashboard).
   Koristite zaseban projekat bez produkcijskih podataka. Lozinku baze sačuvajte privatno.
2. U **Authentication → Sign In / Providers** omogućite Email s lozinkom,
   postavite minimalnu dužinu lozinke na 10 znakova, isključite javnu registraciju (**Allow new users to sign up**) i anonimnu prijavu.
   Pod **URL Configuration** postavite Site URL na
   `https://darko986.github.io/biti_zdrav_staging/login/`.
3. Na novoj bazi primijenite sve [migracije](migrations/) po redoslijedu oznaka
   vremena prije dodavanja tima. [Migracija naziva](migrations/20261231090428_align_content_names.sql)
   radi i kada su tabele već ručno preimenovane. Nakon nje slijedi
   [migracija profila](migrations/20261231093353_team_profiles.sql),
   [uloge i brisanje naloga](migrations/20261231095231_team_roles_and_removal.sql),
   [promjena uloge](migrations/20261231100356_change_member_role.sql),
   [objava za moderatore](migrations/20261231105542_moderator_publishing.sql)
   i [odvojene kartice usluga](migrations/20261231110946_service_card_sections.sql).
   Na postojećoj bazi primijenite
   samo migracije koje nedostaju. Ne pokrećite ponovo prethodne skripte.
   Ostavite `public` dostupan preko Data API-ja. Ne izlažite šemu `bz_private`.
4. U **Authentication → Users** napravite zasebne naloge za članove tima.
   Moderator ne treba pristup Supabase konzoli niti GitHub repozitorijumu.
   Provjerite identitet vlasnika email adresa. Koristite jedinstvene lozinke
   i siguran način predaje. Ne upisujte lozinke u SQL, Git ili chat.
5. U SQL Editoru zamijenite oznake za UUID stvarnim korisničkim ID-jevima iz
   Authentication → Users. Prvo provjerite da se ID-jevi poklapaju s adresama.
   Pokrenite samo redove za naloge koje ste napravili.

```sql
insert into public.team_members (user_id, display_name, role)
values ('UUID_ADMINA', 'Darko', 'admin');

insert into public.team_members (user_id, display_name, role)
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

## Nazivi i objava izmjena

- U šemi `public` nalaze se `team_members`, `blog_drafts`, `blog_posts`,
  `page_drafts` i `page_content`. Admin panel poziva `publish_blog_post` i
  `publish_page_content`. Obje funkcije provjeravaju administratorsku ulogu.
- U šemi `bz_private` su `is_admin`, `register_team_member`, `my_team_role`, `update_blog_timestamp`,
  `update_page_revision` i `check_page_revision`. Okidač `bz_new_moderator` na
  `auth.users` i postojeća polja u Auth metapodacima ostaju nepromijenjeni.
- Nakon migracije ažurirajte funkciju `create-moderator` na istom staging projektu
  i objavite odgovarajući `dist/` s grane `dev_001`. GitHub Pages ne primjenjuje
  SQL migracije niti objavljuje Supabase funkcije.

## Provjera pristupa

- Bez sesije otvaranje `admin/` vodi na `login/`. Nalog bez aktivnog članstva nema pristup panelu.
- Administrator vidi tim i upravlja pristupom moderatora i korisnika.
  Administratora dodaje vlasnik baze. Isključenje ne briše Auth nalog.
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

## Prijava i lični podaci

1. Kao administrator otvorite **Članovi tima → Dodajte člana**. Izaberite
   ulogu **Korisnik** ili **Moderator**. Unesite ime i prezime, jedinstvenu
   email adresu i početnu lozinku od najmanje 10 znakova (do 72 bajta). Provjerite adresu prije nego što izaberete **Kreirajte nalog**.
2. Nalog je odmah aktivan. Pozivnica se ne šalje automatski. Članu
   dostavite [link za prijavu](https://darko986.github.io/biti_zdrav_staging/login/)
   i odvojenim sigurnim putem početnu lozinku. Pri prvoj prijavi preporučite
   promjenu lozinke na kartici **Lozinka**.
3. Na kartici **Moj profil** svaki aktivan član može urediti svoje ime,
   prezime, broj telefona i adresu. Ime i prezime se pri prvom otvaranju
   predlažu na osnovu postojećeg imena. Provjerite ih prije čuvanja.
   Telefon i adresa su neobavezni. Ostavite ih prazne za uklanjanje.
   Na stagingu koristite samo probne podatke.
4. Kontakt vide vlasnik profila i administrator. Administrator može otvoriti
   **Članovi tima → Kontakt podaci** kada je član unio telefon ili adresu.
   Izmjene tuđeg profila su zabranjene čak i administratoru.

U `team_members` se čuvaju `first_name`, `last_name`, `phone` i `address`.
Okidač `prepare_member_profile` provjerava vlasništvo i usklađuje `display_name`.
Email za prijavu ostaje u `auth.users`. Okidač `protect_member_email` za članove
tima odbija promjenu emaila i pokretanje postupka za promjenu adrese.

## Uloge i uklanjanje naloga

- **Korisnik** (`user`) ima kartice **Blog**, **Moj profil** i **Lozinka**.
  Čita objavljene verzije iz `blog_posts` i članke spremne za objavu iz
  `blog_drafts` (stanje `review`, osim već objavljene verzije).
  Nakon vraćanja članka u nacrt izmjene ponovo postaju privatne.
  Pravila baze sprečavaju pristup privatnim nacrtima i uređivanje sadržaja.
- **Moderator** može sam objaviti svoje članke i zajedničke odjeljke sajta.
  Klikom na **Sačuvajte** označava verziju kao **Spremno za objavu**. Nakon
  čuvanja bira **Objavite na stagingu** ili **Ostavite za kasnije**.
  Zatvaranje prozora tasterom Escape takođe odlaže objavu. Za naknadnu objavu
  ponovo otvorite članak ili odjeljak, izaberite **Objavite na stagingu** i
  potvrdite. Za nedovršen tekst koristite **Sačuvajte nacrt**.
- **Administrator** može direktno objaviti bilo koji članak ili odjeljak uz
  potvrdu. Samo administrator može povući članak, brisati nacrte i upravljati
  članovima. Objave iz panela vidljive su samo na javnom stagingu.
- U **Članovi tima** administrator bira **Uloga** uz postojeći nalog i potvrđuje
  prelazak između uloga **Korisnik** i **Moderator**. Administratorski nalozi su
  zaštićeni. Profil, lozinka, stanje pristupa i autorstvo ostaju sačuvani.
  Nakon povratka u ulogu moderatora član ponovo ima pristup svojim nacrtima.
  Funkcija `change_member_role` provjerava da je administrator aktivan i da
  prethodna uloga odgovara onoj u bazi. Prava se provjeravaju pri svakom zahtjevu
  prema `team_members.role`. Polje `bz_team_role` u Auth metapodacima služi
  samo za kreiranje naloga. Ako je panel otvoren, osvježite ga za prikaz novih opcija.
- **Isključite pristup** privremeno blokira člana. **Obrišite nalog** zahtijeva
  unos oznake prikazane uz člana i trajno briše Auth nalog i profil.
  Objavljeni sadržaj i nacrti ostaju sačuvani. Kolone `author_id` i `editor_id`
  postaju NULL bez promjene revizije. Administrator može preuzeti preostale nacrte.
- Lokalno pokrenite `psql -X -v ON_ERROR_STOP=1 -f supabase/tests/roles.sql`
  isključivo u praznoj, privremenoj bazi. Taj test uključuje i prethodne faze.
  Test serverske funkcije `deno test --allow-env supabase/tests/team_api_test.ts`
  koristi simulirane odgovore i ne šalje mrežne zahtjeve.

## Moderatori i blog

Funkcija
[create-moderator](functions/create-moderator/index.ts) radi samo na staging
projektu. Koristi Supabase Auth za provjeru korisničkog tokena i provjerava
aktivnu admin ulogu u bazi prije poziva Admin API-ja. Provjera JWT-a na
gatewayu je isključena jer funkcija provjerava korisnika direktno kod Auth servisa.
Privilegovani ključ dostupan je samo u serverskom okruženju. Kreiranje Auth
naloga i upis člana preko okidača čine jednu transakciju. Zadržana je
postojeća adresa funkcije. POST kreira nalog, a DELETE provjerava ulogu
odabranog člana i oznaku prije brisanja preko Auth Admin API-ja.
Pri objavi uključite i `handler.ts` uz `index.ts`.

- U odjeljku **Blog** autor unosi naslov, kategoriju, opis i tekst.
  Naslovna fotografija se smanjuje u pregledniku i čuva uz članak kao JPEG
  do 480 000 znakova u obliku data URL-a. Nema javnog spremišta za nacrte.
- `blog_drafts` sadrži radne verzije. Moderator vidi i mijenja svoje,
  a admin sve. Oznaka **Spremno za objavu** čini članak dostupnim i ulozi
  **Korisnik** unutar panela.
  Promjene treba ručno sačuvati prije isteka prijave.
- Funkcija `publish_blog_post` provjerava aktivnu ulogu i tačnu verziju. Za
  moderatora provjerava i autorstvo i stanje `review`, zatim kopira odabranu
  verziju u `blog_posts`. Ovu tabelu može
  čitati svako. Izmjena nacrta ne mijenja raniju javnu verziju. Povlačenjem se
  uklanja javna kopija i zadržava radna verzija. Samo admin može obrisati
  radnu verziju, i to tek nakon povlačenja.
- [Test prava pristupa](tests/blog.sql) uključuje i test tima. Pokrenite ga
  samo u praznoj lokalnoj testnoj bazi naredbom
  `psql -X -v ON_ERROR_STOP=1 -f supabase/tests/blog.sql`.

## Tekstovi sajta

[Migracija odjeljaka](migrations/20261230205427_page_content.sql) dodaje dvije tabele.
U panelu izaberite **Tekstovi sajta**, a zatim odjeljak početne stranice, uslugu
ili temu. Uređujte latinicom. Podržan je običan tekst, a oznake ostaju u HTML-u.

- Za sedam kartica na početnoj stranici otvorite **Kartice usluga** ili
  **Usluge na početnoj**. Izaberite karticu, izmijenite tekst i provjerite
  **Pregled kartice**. Pregled prikazuje i nesačuvani tekst. Otvorite detalje
  klikom na njihov naslov. Izmijenjeni detalji otvaraju se automatski.
  Prozor za potvrdu objave takođe prikazuje odabranu karticu.
- Svaka kartica ima odvojen nacrt i reviziju (`support-01` do `support-07`).
  **Naslov i uvod** uređuje samo uvod odjeljka (`support`). Tekst zasebne
  stranice usluge uređuje se kroz **Stranice usluga**. Oznake `data-card`
  u HTML-u povezuju kartice sa zapisima u bazi. Ne mijenjajte ove oznake.
  Ako baza već sadrži starije zajedničke promjene kartica u `support`,
  migracija zaustavlja primjenu dok se ti podaci ne razdvoje.
- Svaki odjeljak ima jedan zajednički nacrt u `page_drafts`. Aktivni administratori
  i moderatori mogu ga čitati i uređivati. Oznaka **Spremno za objavu** vidi se
  u izborniku odjeljaka. Čuvanje je ručno. U slučaju sukoba verzija kopirajte svoje
  izmjene prije ponovnog učitavanja.
- **Samo izmjene** prikazuje polja koja se razlikuju od staginga. Objavljuje se
  cijeli odjeljak, uključujući izmjene drugih članova. Funkcija `publish_page_content`
  provjerava aktivnu ulogu, reviziju i za moderatora stanje `review`. U istoj
  transakciji prenosi tekst u `page_content` i uklanja radnu kopiju.
- Objavljena promjena je vidljiva nakon osvježavanja staginga. Izvorni HTML
  ostaje rezerva bez JavaScripta ili u slučaju greške API-ja. Za povratak na
  početni sadržaj izaberite **Vratite izvorni tekst** i ponovo objavite.
- Atributi `data-copy` u HTML-u imaju stalne oznake. Ne mijenjajte oznake
  postojećih polja niti redoslijed tekstualnih dijelova unutar iste oznake.
  Pri dodavanju novog elementa dajte mu novu oznaku u odgovarajućoj grupi.
  Kod promjene strukture FAQ-a uskladite `syncFaq` u `dist/page-content.js`.
- [SQL testovi](tests/pages.sql) uključuju prethodne dvije faze. Pokrenite ih
  samo u praznoj lokalnoj bazi pomoću `psql -X -v ON_ERROR_STOP=1 -f supabase/tests/pages.sql`.
