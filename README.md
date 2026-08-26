# 💣 Ordbombe

**Word Bomb på dansk.** Bomben går rundt i kredsen. Når den lander hos dig, skal du
skrive et rigtigt dansk ord med de viste bogstaver — før lunten brænder ud.

### ▶ [Spil her: ordbombe.onrender.com](https://ordbombe.onrender.com)

2–12 spillere · 642.065 danske ordformer · ingen installation, ingen konto, ingen afhængigheder

---

## Hvad er det?

En browserudgave af Roblox-spillet [**Word Bomb**](https://roblox.fandom.com/wiki/OMG/Word_Bomb)
(som selv er inspireret af [BombParty](https://jklm.fun)) — men på dansk, med en rigtig
dansk ordbog bagved i stedet for en engelsk.

Spillerne sidder i en kreds om en tikkende bombe. En pil peger på den, der har turen, og
midt i bomben står nogle bogstaver, for eksempel `SKO`. Den, der har bomben, skal skrive
et dansk ord, hvor de bogstaver står **i rækkefølge** — `skole`, `bagskod`, `diskotek`.
Går det igennem, ryger bomben videre til næste spiller, og lunten bliver en anelse kortere.
Går det ikke, springer bomben, og man mister et liv.

Sidste spiller med liv tilbage vinder.

---

## Sådan spiller I

1. En af jer åbner [ordbombe.onrender.com](https://ordbombe.onrender.com), skriver sit navn
   og trykker **Opret et spil**.
2. Der kommer en **rumkode** på fire tegn øverst. Tryk **Kopiér invitationslink** og send
   det til de andre — linket ser sådan her ud: `https://ordbombe.onrender.com/?rum=KODE`.
   Åbner man det, er koden allerede skrevet ind.
3. Når I er mindst to, trykker værten **Start runden**. Der er fem sekunders nedtælling.
4. Skriv i feltet nederst og tryk **Enter**.

Kommer man for sent til en runde, hopper man med fra næste. Man står som **venter** i
kredsen imens.

Værten kan sætte antal liv til 2, 3 eller 4 før runden går i gang. Standard er 3.

---

## Reglerne

### Hvad tæller som et gyldigt ord

Ordet bliver holdt op mod seks ting, i den rækkefølge. Første fejl er den, du får at vide:

| # | Krav | Besked hvis det fejler |
|---|------|------------------------|
| 1 | Mindst 2 bogstaver | `For kort` |
| 2 | Kun `a–z`, `æ`, `ø`, `å` (højst 40 tegn) | `Kun danske bogstaver` |
| 3 | Skal indeholde bogstaverne fra bomben, **i rækkefølge og sammenhængende** | `Ordet skal indeholde …` |
| 4 | Ved dødsbomben: skal også indeholde det ekstra bogstav — det må stå hvor som helst | `Mangler bogstavet …` |
| 5 | Ordet må ikke være brugt tidligere i runden | `Ordet er brugt` |
| 6 | Ordet skal stå i den danske ordbog | `Findes ikke i ordbogen` |

Store bogstaver, mellemrum, bindestreger og apostroffer bliver fjernet, før der dømmes —
`  SKO-le ` og `skole` er det samme. **Egennavne tæller ikke** (se [Ordbogen](#ordbogen)).

Der er ingen straf for at gætte forkert ud over den tid, det koster. Skriv løs.

### Lunten

Der er **én lunte for hele rummet**, ikke én per spiller. Den starter på 12 sekunder og
bliver kortere, hver gang nogen svarer rigtigt — så jo bedre I er, jo hårdere bliver det.
Mister nogen et liv, får bomben lidt luft igen.

| | |
|---|---|
| Lunte ved rundens start | **12,0 sek.** |
| Trækkes fra per godkendt ord | −0,35 sek. |
| Lægges til per mistet liv | +2,0 sek. |
| Korteste lunte | **3,5 sek.** |
| Længste lunte | 15,0 sek. |

### De tre bomber

Bomben skifter karakter efter hvor kort lunten er blevet:

| Lunte | Bombe | Hvad sker der |
|-------|-------|---------------|
| over 9 sek. | 🟡 **Normal** | Gule lunte. Almindelige bogstaver, mange ord passer. |
| 6–9 sek. | 🔴 **Rød** | Lunten bliver rød, og bogstaverne bliver sjældnere. |
| under 6 sek. | ☠️ **Dødsbomben** | Ét **ekstra bogstav** skal også være i ordet — hvor som helst. |

Dødsbombens ekstra bogstav bliver altid valgt ud fra ord, der rent faktisk indeholder
bogstavkombinationen, så turen kan altid lade sig gøre. Den er aldrig umulig — kun ond.

### Når bomben springer

Den, der havde bomben, mister et liv, og alle får at se, hvad man **kunne** have skrevet.
Er man nede på nul liv, er man ude — men man bliver siddende i kredsen og kan se resten
brænde. Runden slutter, når der er én tilbage.

---

## Ordbogen

Det er her, det danske ligger. Ordene kommer fra
[**Stavekontrolden**](http://www.stavekontrolden.dk) — den danske hunspell-ordbog, som også
er den, LibreOffice bruger til dansk stavekontrol.

En hunspell-ordbog er ikke en liste af ord. Den er **177.228 stammer** plus et regelsæt for
bøjninger (`SFX`/`PFX`), som en stavekontrol folder ud, mens den arbejder. Det duer ikke til
et spil, hvor der skal slås op på et splitsekund, så
[`scripts/build-dictionary.js`](scripts/build-dictionary.js) folder det hele ud på forhånd:

```mermaid
flowchart LR
  A["da_DK.dic<br/>177.228 stammer"] --> C
  B["da_DK.aff<br/>1.847 suffiks-regler<br/>264 præfiks-regler"] --> C
  C["build-dictionary.js<br/>folder bøjningerne ud"] --> D["words.txt.gz<br/>642.065 ordformer<br/>1,5 MB pakket"]
  C --> E["prompts.json<br/>3.367 bogstavkombinationer<br/>med hver sin sværhedsgrad"]
  D --> F["Spillet<br/>opslag på under 1 ms"]
  E --> F
```

Så `skole` bliver også til `skolen`, `skoler`, `skolerne`, `skoles`, og de uregelmæssige
former kommer med: `er`, `var`, `vær`, `gik`, `har`, `skal`.

**Egennavne er skåret fra.** Dansk har skrevet navneord med lille siden 1948, så alt, der
står med stort i ordbogen, er et navn — `Rio`, `Bakr`, `Sydaaby`. Uden det filter blev
`rios` og `yurub` godkendt som danske ord, hvilket ikke føles rimeligt klokken halv et om
natten. Er et ord også et almindeligt ord, står det i ordbogen med lille i forvejen og
overlever.

### Hvorfor bogstaverne bliver sværere

`prompts.json` er ikke bare en liste. Hver bogstavkombination er talt op efter, hvor mange
**almindelige** ord der indeholder den — kun ord på højst 11 bogstaver tæller med, for
ordbogen er fuld af lange sammensætninger, ingen ville skrive, og de fik sjældne
kombinationer til at se meget nemmere ud, end de er.

| | Nemmest | Sværest |
|---|---|---|
| Kombination | `er` | `hl` |
| Ord der passer | 95.356 | 120 |

Under spillet glider målet geometrisk fra "tusindvis af ord passer" ned mod "et par hundrede
gør", i takt med at lunten bliver kortere, og bogstaverne trækkes fra et bånd omkring det
mål. Derfor starter I med `en` og `st`, og ender med `gv`, `zin` og `icu`.

---

## Admin

Nederst i sidepanelet er der en lille **Admin**-knap. Den beder om en kode. Med den rigtige
kode viser spillet **det længste ord i hele ordbogen**, der ville blive godkendt til de
aktuelle bogstaver — inklusive dødsbombens ekstra bogstav. Klik på ordet, og det bliver sat
ind i feltet, så du kan nå at trykke Enter.

Ordet bliver regnet ud på serveren og sendt **kun** til den socket, der har låst op. Det står
aldrig i den fælles tilstand, så ingen andre kan se det ved at kigge i netværkstrafikken.

Koden sættes med miljøvariablen `ADMIN_CODE`. Er den ikke sat, bruges `admin1234`.

> ⚠️ Standardkoden står i kildekoden, og dette repo er offentligt. Vil du have admin
> rigtigt lukket, så sæt `ADMIN_CODE` på serveren — den vinder over standardværdien.

---

## Sådan er det bygget

**Ingen afhængigheder.** Ikke én. `package.json` har ingen `dependencies`, der er ingen
`node_modules`, og der er intet byggetrin. Det er ren Node og ren browser-JavaScript, og
det er derfor, en deploy tager sekunder i stedet for minutter.

Det betød, at WebSocket-serveren skulle skrives i hånden — det er
[`lib/websocket.js`](lib/websocket.js), omkring 90 linjer RFC 6455: håndtryk, af-maskering,
lange frames, fragmenterede beskeder, og ping hvert 25. sekund, fordi proxyer ellers lukker
stille forbindelser.

**Serveren bestemmer alt.** Klienten tegner kun. Den kender ikke ordbogen, kan ikke afgøre
om et ord er gyldigt, og kan ikke se, hvem der har turen, uden at få det at vide. Al dømning,
al tidtagning og alle liv ligger på serveren.

```mermaid
sequenceDiagram
  participant A as Spiller A (har bomben)
  participant S as Server
  participant B as Spiller B
  A->>S: typing { text: "sko" }
  S-->>B: typing → vises live midt på brættet
  S-->>A: typing
  A->>S: submit { word: "skole" }
  Note over S: 6 tjek + opslag i ordbogen
  S-->>A: accepted { word, prompt }
  S-->>B: accepted { word, prompt }
  Note over S: lunte −0,35 sek.<br/>nye bogstaver<br/>turen går videre
  S-->>A: state { turnId: B, prompt, deadline }
  S-->>B: state { turnId: B, prompt, deadline }
```

Nedtællingen kører på klienten ud fra et `deadline`, serveren sender med — og serveren
sender også sit eget `now`, så uret bliver rettet for forskel mellem maskinerne. Bomben
springer på serveren, ikke i browseren, så en langsom forbindelse ikke koster et liv.

### Beskeder

**Klient → server**

| Besked | Hvornår |
|--------|---------|
| `create` / `join` | opret eller kom ind i et rum |
| `lives` | værten sætter antal liv (kun i lobbyen) |
| `start` | værten starter runden |
| `typing` | hvert tastetryk, kun fra den der har turen |
| `submit` | et ord sendes til dom |
| `admin` | lås admin-hjælpen op med en kode |
| `play-again` | tilbage til lobbyen |

**Server → klient**

| Besked | Betyder |
|--------|---------|
| `state` | hele rummets tilstand — sendes ved enhver ændring |
| `typing` | det ord der er ved at blive skrevet |
| `accepted` | ordet gik igennem |
| `rejected` | ordet blev afvist, med grunden |
| `boom` | bomben sprang, med et ord man kunne have skrevet |
| `cheat` | admin-hjælpen, kun til den der har låst op |
| `reply` | svar på en `create`/`join`/`admin` |

---

## Kør det selv

Node 18 eller nyere. Det er alt.

```bash
git clone https://github.com/Toppahh/ordbombe.git
cd ordbombe
npm start
```

Åbn så http://localhost:3000. Vil I spille på det samme netværk, deler I bare jeres
lokale adresse — serveren lytter på alle interfaces.

### Byg ordbogen om

Skal ordbogen opdateres — for eksempel til en nyere Stavekontrolden — lægger du de nye
`da_DK.aff` og `da_DK.dic` i `data/` og kører:

```bash
npm run build:dict
```

Det tager omkring tre sekunder og skriver `words.txt.gz` og `prompts.json`.

### Indstillinger

| Miljøvariabel | Standard | Hvad den gør |
|---------------|----------|--------------|
| `PORT` | `3000` | porten serveren lytter på |
| `ADMIN_CODE` | `admin1234` | koden til admin-hjælpen |

Vil du skrue på selve spillet, står alle tallene samlet øverst i
[`server.js`](server.js) — luntens længde, hvornår bomben bliver rød, hvor længe
eksplosionen vises.

---

## Hosting

Repoet har en [`render.yaml`](render.yaml), så [Render](https://render.com) sætter det hele
op selv:

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Toppahh/ordbombe)

1. Log ind på Render → **New** → **Blueprint** → vælg dette repo.
2. Giv blueprintet et navn og sæt `ADMIN_CODE`.
3. **Deploy Blueprint**.

Render sætter selv `PORT`. WebSockets virker på gratisplanen — men en gratis instans går i
dvale efter 15 minutter uden trafik, og så tager første besøg derefter omkring 50 sekunder.
Åbn siden et minut før I går i gang.

Det virker lige så godt alle andre steder, der kan køre Node og holde en WebSocket åben.
Der er ingenting at installere.

---

## Filerne

```
server.js                     rum, runder, lunten, dommen over hvert ord
lib/websocket.js              RFC 6455-server, skrevet i hånden, ingen afhængigheder
lib/dictionary.js             opslag, valg af bogstaver, admin-hjælpen
scripts/build-dictionary.js   hunspell → ordliste + bogstavkombinationer
public/index.html             forsiden og spillebrættet
public/style.css              hele udseendet
public/app.js                 kredsen, lunten, lyden, tastaturet
data/da_DK.aff · .dic         Stavekontrolden, uændret
data/words.txt.gz             642.065 udfoldede ordformer
data/prompts.json             3.367 bogstavkombinationer med sværhedsgrad
render.yaml                   opskriften Render deployer efter
```

---

## Tak og licenser

Ordbogen er **Stavekontrolden** af Foreningen for frit tilgængelige sprogværktøjer, tri-licenseret
under GPL 2.0 / LGPL 2.1 / MPL 1.1. `words.txt.gz` og `prompts.json` er afledte værker og er
dækket af samme licens — se [`data/ORDBOG-LICENS.txt`](data/ORDBOG-LICENS.txt).

Spillet er en hyldest til [Word Bomb](https://roblox.fandom.com/wiki/OMG/Word_Bomb) af OMG
på Roblox og til [BombParty](https://jklm.fun) af Sparklin Labs, som startede det hele.
