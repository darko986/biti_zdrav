# BITI ZDRAV — sajt savjetovališta

GitHub projekat: [darko986/biti_zdrav — Savjetovalište Šajinović](https://github.com/darko986/biti_zdrav).

Premium minimalistički sajt na B/H/S ijekavici za odrasle, parove, djecu i adolescente. Naziv je BITI ZDRAV, Nebojša Šajinović, Doboj. Korisnik je potvrdio grad, telefon +387 65 419 801 i dostupnost online terapije uz susrete uživo.

## Pokretanje

```sh
python3 -m http.server 4173 --directory dist
```

Otvorite http://localhost:4173. Nije potrebna instalacija zavisnosti ni build. Provjera JavaScripta: `node --check dist/app.js`.

U IntelliJ-u otvorite folder `prostor` kao korijen projekta. Za lokalni pregled potreban je Python 3, a za provjeru JavaScripta Node.js. Uputstvo za pregled izmjena, commitove i povezivanje s udaljenim repozitorijumom je u [GIT.md](GIT.md). Folder `dist/` sadrži izvorne fajlove i prati se u Gitu.

## Vizuelni identitet

Primijenjen je korisnikov originalni znak iz `dist/assets/biti-zdrav-brand.jpg`: zaglavlje, sekcija pristupa, podnožje, favicon i Open Graph slika. Paleta koristi zlato #b6974c, antracit #24231f i krem #f7f3ea; tamnije zlato #87652d služi za čitljive tekstualne akcente. Originalna JPG slika nije mijenjana.

## Izbor stacka

Sajt koristi statički HTML, CSS i JavaScript bez dodatnih zavisnosti. Početna stranica sadrži mobilnu navigaciju, FAQ, dijalog i obrazac. Svaka od sedam usluga ima svoju stranicu, kao i teme anksioznosti i depresije. Naslovi kartica vode na stranice usluga.

## Održavanje stranica

Pri izmjeni sadržaja ažurirajte `lastmod` za odgovarajući URL u `dist/sitemap.xml`. Pri dodavanju stranice provjerite kanonski URL, Open Graph i Twitter podatke te poveznice s početne stranice. Pitanja i odgovori u `FAQPage` dijelu JSON-LD zapisa u `dist/index.html` moraju odgovarati vidljivom tekstu. Pitanje o cijeni i trajanju izostavljeno je iz tog zapisa do potvrde podataka.

## Datoteke

- `dist/index.html`: sadržaj, SEO i struktura.
- `dist/style.css`: responsive dizajn i pristupačni fokus.
- `dist/app.js`: meni, odabir oblasti podrške i dijalozi.
- `dist/pismo.js`: izbor latinice i ćirilice na početnoj stranici i stranicama usluga i tema.
- `dist/assets/space.jpg`: ilustrativni enterijer s Unsplash izvora https://images.unsplash.com/photo-1600210492486-724fe5c67fb0; nije fotografija savjetovališta.
- `agent-package/`: tražene četiri datoteke za Codex agenta i vještinu.
- `AGENTS.md`: pravila za održavanje ovog projekta.
- `.openai/hosting.json`: identitet i statička konfiguracija privatnog Sites sajta.

## Podaci s Facebook stranice

Dodana je sekcija predstavljanja savjetovališta i oznaka „Psiholog”, prema javnoj kategoriji njegove Facebook stranice. Kratak opis pogleda na dobrobit parafrazira objavu od 29. novembra 2022. Izvori, datum provjere i ograničenja su u `SOURCES.md`. Online susreti ostaju podatak koji je prethodno potvrdio korisnik.

## Šta još treba potvrditi

Kvalifikacije terapeuta, terapijske metode, cijene, trajanje, dostupnost termina, aktuelni izbor platforme za online susrete, saglasnosti za maloljetnike i pravila privatnosti. Fotografiju zamijeniti autentičnom kada bude dostupna. Telefon je aktivan tel link, a Facebook vodi na korisnikov potvrđeni profil. Nema izmišljenih biografija, recenzija ili automatskog zakazivanja. Obrazac priprema prijedlog za naknadni dogovor.

Produkcijska početna stranica je `dist/index.html`. U GitHub Settings → Pages odaberite GitHub Actions. Ručni postupak Publish BITI ZDRAV objavljuje sadržaj direktorijuma `dist/`. Kanonski domen je https://bitizdrav.org/. U istom direktorijumu su politika privatnosti, robots.txt i sitemap.xml.

### Potvrde vlasnika prije objave

- Potvrditi pravni identitet i kontakt kontrolora podataka, svrhe i pravni osnov za obradu primljenih poruka, primaoce, mjesto obrade, rokove čuvanja, prava i postupak za zahtjeve korisnika. Dopuniti politiku privatnosti prema stvarnoj praksi.
- Provjeriti primaoca emaila i aktuelne društvene profile, cijene, trajanje, ponuđene platforme i dostupnost. Potvrditi saglasnosti za maloljetnike i granice povjerljivosti.
- Potvrditi aktuelnost vremenski promjenljivih biografskih podataka, dozvole za objavu fotografija, citata i porodičnih podataka te odobrenje za javno indeksiranje.


Instalacija i prvi prompt nalaze se u `agent-package/README.md`. Paket ne zahtijeva da vaš klijent ima UI birač agenata. Format prilagođenog agenta: https://learn.chatgpt.com/docs/agent-configuration/subagents.

## Prijedlog termina i kontakt

Sekcija „S kim razgovarate” dopunjena je iz dostavljenog snimka objave iz 2023; status supervizije je naveden uz datum izvora. Instagram je povezan u predstavljanju, kontaktu i podnožju.

Obrazac lokalno priprema poruku s načinom susreta, željenim datumom i vremenom u zoni `Europe/Sarajevo`. Za online razgovor moguće je navesti željenu platformu (Viber, Zoom, WhatsApp ili prema dogovoru); ona se uključuje u pripremljenu poruku. Prošli datumi i proteklo vrijeme za današnji dan nisu prihvaćeni. Obrazac ne prikazuje raspoloživost, ne rezerviše termin, ne stvara video sastanak i ne šalje podatke serveru. Posjetilac kopira poruku i šalje je sam.

Za aktiviranje email linka unesite potvrđenu javnu adresu savjetovališta u `practiceEmail` u `dist/app.js`. Tada se prikazuju kontakt email i dugme za otvaranje email aplikacije s pripremljenim predmetom i tekstom. Dok adresa nije potvrđena, email akcije su skrivene. Za automatsko zakazivanje potreban je stvarni kalendar savjetovališta i potvrđena pravila raspoloživosti.

Dopuna 20. novembra 2026: pregled oblasti rada proširen je prema dostavljenoj slici, dodan je direktan pristup dogovoru iz menija i objašnjenje potvrde termina u FAQ-u. Korisnik je izričito odložio unos email adrese za kasnije.
