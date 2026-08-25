# Ordbombe

Word Bomb på dansk — en browserudgave af Roblox-spillet [Word Bomb](https://roblox.fandom.com/wiki/OMG/Word_Bomb).

Spillerne sidder i en kreds om en tikkende bombe. En pil peger på den, der har turen,
og bomben viser nogle bogstaver. Man skal skrive et rigtigt dansk ord, der indeholder
bogstaverne — i rækkefølge — før lunten brænder ud. Hvert ord der går igennem gør
lunten kortere; hvert tabt liv gør den lidt længere igen. Sidste spiller med liv vinder.

* Under 9 sekunders lunte bliver bomben **rød** og bogstaverne sjældnere.
* Under 6 sekunder kommer **dødsbomben**: ét ekstra bogstav skal også være i ordet.
* 2–12 spillere, rumkoder på fire bogstaver, alt kører over WebSockets.

## Ordbogen

Ordene kommer fra [Stavekontrolden](http://www.stavekontrolden.dk) — den danske
hunspell-ordbog, som `scripts/build-dictionary.js` folder ud til **642.065 ordformer**
(alle bøjninger, ingen egennavne). Samme script tæller, hvor mange almindelige ord der
indeholder hver bogstavkombination, så spillet kan starte med nemme bogstaver og stramme
grebet, efterhånden som lunten bliver kort.

Ordbogen er tri-licenseret GPL 2.0 / LGPL 2.1 / MPL 1.1 — se [data/ORDBOG-LICENS.txt](data/ORDBOG-LICENS.txt).

Skal ordbogen bygges om:

```
npm run build:dict
```

## Kør lokalt

Ingen afhængigheder — kun Node 18 eller nyere.

```
npm start
```

Åbn så http://localhost:3000. Del linket `http://localhost:3000/?rum=KODE` med de andre.

## Admin

Knappen **Admin** nederst i sidepanelet beder om en kode. Med den rigtige kode viser
spillet det længste ord i hele ordbogen, der ville blive godkendt til de aktuelle
bogstaver — klik på ordet for at sætte det ind i feltet.

Koden sættes med miljøvariablen `ADMIN_CODE`. Er den ikke sat, bruges `admin1234`.
**Sæt den på serveren**, hvis koden i kildekoden kan læses af andre.

## Hosting på Render

Repoet indeholder en `render.yaml`, så Render sætter tjenesten op selv:

1. Log ind på [render.com](https://render.com) → **New** → **Blueprint**.
2. Vælg dette repo. Render læser `render.yaml` og foreslår en gratis webtjeneste.
3. Sæt `ADMIN_CODE` under **Environment**, og tryk **Apply**.

Render sætter selv `PORT`, og serveren lytter på den. WebSockets virker på gratisplanen.
Bemærk at gratis tjenester går i dvale efter 15 minutter uden trafik — første besøg
derefter tager omkring et halvt minut at vågne.

## Filerne

```
server.js                 rum, runder, bomben, dommen over hvert ord
lib/websocket.js          en lille RFC 6455-server uden afhængigheder
lib/dictionary.js         opslag, valg af bogstaver, admin-hjælpen
scripts/build-dictionary.js   hunspell → ordliste + bogstavkombinationer
public/                   forsiden og selve spillet
data/                     ordbogen, rå og udfoldet
```
