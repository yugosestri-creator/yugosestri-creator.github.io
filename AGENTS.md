# Yugo Sestri Levante – guida per chi lavora sul progetto

Questo file spiega **dove si trova tutto** e **come si lavora** sul sito, sul server e sul Gestore di Yugo (ristorante sushi All You Can Eat a Sestri Levante). Leggilo tutto prima di modificare qualcosa.

Il proprietario scrive in italiano e non è un programmatore: rispondigli in italiano semplice, fai tu il lavoro tecnico, poi digli in poche righe cosa è cambiato.

---

## 1. Dove vive ogni pezzo

| Pezzo | Dove | Note |
|---|---|---|
| Codice di tutto (sito + server) | GitHub: `yugosestri-creator/yugosestri-creator.github.io`, ramo `main` | Un solo repository. |
| Sito pubblico / app (PWA) | GitHub Pages: https://yugosestri-creator.github.io | Si aggiorna da solo a ogni commit su `main` (1–2 minuti). |
| Server ("worker") | Cloudflare Workers, nome `yugo-bot`: https://yugo-bot.yugosestri.workers.dev | File `telegram-worker.js`. Cloudflare lo ripubblica **da solo** a ogni commit su GitHub (config in `wrangler.jsonc`). |
| Database | Cloudflare D1, nome `yugo`, collegato al worker come `env.DB` | Le tabelle si creano da sole (vedi `SCHEMA` e `NUOVE_COLONNE` in `telegram-worker.js`). |
| Account clienti (email, Google) | Firebase progetto `yugo-sestri` (Authentication) | Chiavi pubbliche in `config.js`. Domini autorizzati: `yugosestri-creator.github.io`. |
| Avvisi al ristorante | Gruppo Telegram tramite il bot | Ordini, prenotazioni, codice del Gestore ogni 12 ore. |
| Email (codici OTP) | Brevo | Chiave nel segreto `BREVO_KEY`. |
| Pianificazione | Cron del worker: `0 11,23 * * *` (UTC) | Nuovo codice Gestore, pulizia dati vecchi, riassunti. |

Dominio `yugosestri.com`: **non ancora comprato**. Se viene comprato, bisogna:
- aggiornare `ORIGINE` (CORS) in `telegram-worker.js`;
- aggiungere il dominio nei "Domini autorizzati" di Firebase;
- impostare il dominio personalizzato in GitHub Pages.

### Segreti (MAI scriverli nel codice, nei commit o in chat)
Sono impostati a mano dal proprietario nel pannello Cloudflare del worker (Settings → Variables and Secrets):
- `TELEGRAM_TOKEN`: bot Telegram. Serve anche come "sale" per le password cifrate delle collaborazioni.
- `ADMIN_PASSWORD`
- `BREVO_KEY`
- `MITTENTE`
- `GOOGLE_SA`
- `NATAN_MAC_CODICE`
- `NATAN_PC_KEY`

Non chiedere mai al proprietario di incollarli in chat: se serve cambiarli, li cambia lui su Cloudflare.

---

## 2. File del repository

| File | A cosa serve |
|---|---|
| `index.html` | Pagina unica del sito (Home, Menu, Prenota, Ordina, Account). Carica i file JS/CSS con `?v=NN`. |
| `app.js` | Tutta la logica del sito (modulo ES). Menu, carrello, ordini (ritiro/consegna), prenotazioni, account Firebase, coupon, follower/social, codice creatore, avviso rosso, ecc. |
| `config.js` | **Dati del ristorante** in `window.YUGO_CONFIG`: orari, giorni chiusi, eccezioni, prezzi All You Can Eat, menu completo (numeri piatti), `nonAPranzo`, zone consegna, Firebase, avvisi. Quasi tutte le modifiche "di contenuto" si fanno qui. |
| `style.css` | Grafica (blu notte + oro). |
| `i18n.js` + `lang/*.json` | Traduzioni (vedi §4). |
| `anim.js` | Animazioni della home. |
| `sw.js` | Service worker (cache offline). La costante `CACHE = "yugo-vNN"` va aumentata a ogni rilascio. |
| `manifest.json`, icone `*.png`, `logo-word.webp` | PWA e loghi. |
| `nigiri.webp`, `piatto.jpg` | Foto usate in home / "La cucina". |
| `pranzo.pdf` | Menu All You Can Eat del pranzo (PDF). **Il QR stampato sui tavoli punta a `https://yugosestri-creator.github.io/pranzo.pdf`: non rinominarlo.** Per aggiornarlo, caricare un nuovo PDF con lo stesso nome. Collegato in `config.js` → `menuPdfPranzo`, visibile solo in modalità "Al ristorante". |
| `vie.json` | Elenco vie e numeri civici (registro ufficiale ANNCSU + vie OSM marcate `'o'`) per controllare gli indirizzi di consegna. Formato `civ`: `"35:dy,dx\|35A\|..."`. |
| `dati/anncsu_raw.json` | Dati grezzi ANNCSU da cui è stato costruito `vie.json`. |
| `gestore.html` | **Pannello del Gestore** (pagina a sé). Schede: Oggi, Ordini, Coupon, 🤝 Collaborazioni, Follower, Eventi, Visite (con 📈 Andamento/storico, grafici, CSV), Calendario, Natan. Si entra con il codice che il bot manda su Telegram ogni 12 ore (la password non va mai inserita da un'IA). |
| `collabora.html` | Pagina per i **collaboratori/creator**: entrano con la loro password e vedono solo visite, persone e guadagno (non i conti dei clienti). |
| `avvia.html`, `404.html`, `privacy.html` | Pagine di servizio. |
| `telegram-worker.js` | **Server** (Cloudflare Worker + D1): API del sito, del Gestore, bot Telegram, cron. |
| `wrangler.jsonc` | Configurazione del worker (nome, D1, cron). |
| `LEGGIMI.md` | Vecchia guida di installazione iniziale (Firebase, Cloudflare, Telegram). |

---

## 3. Server (`telegram-worker.js`)

### Indirizzi (tutti POST JSON, salvo dove indicato)
- **Sito:** `/` (prenotazione), `/prenotazione`, `/prenotazioni/annullate`, `/ordine`, `/ordine/stato`, `/ordine/nascondi`, `/miei`, `/sconti/me`, `/recensione`, `/visita`, `/eventi` (GET).
- **OTP email:** `/otp/invia`, `/otp/stato`, `/otp/verifica`.
- **Notifiche push:** `/push/chiave`, `/push/iscrivi`, `/push/ordine`.
- **Promozioni, follower e social:** `/promo/follow`, `/promo/invito`, `/promo/iscrivi`, `/promo/me`, `/promo/premio`, `/promo/social`, `/segui`.
- **Collaborazioni:** `/collab/verifica` (il cliente scrive il codice creatore nel carrello), `/collab/dati` (pagina `collabora.html`, con password; 8 errori = blocco di 15 minuti).
- **Gestore:** `/gestore/login`, `/gestore/nuovo-codice`, `/gestore/dati` (tutti i dati), `/gestore/azione` ({token, azione, ...} → funzione `gestAzione`).
- **Natan (assistente IA del gestore):** `/gestore/natan/chiedi`, `/gestore/natan/job`, `/gestore/natan/stato`, `/natan-pc`, `/natan-grande`, `/natan-diagnosi`.
- **Telegram e servizio:** `/telegram` (webhook), `/setup`, `/diagnosi`.

### Tabelle D1
`prenot`, `ordini`, `coupon`, `fedelta`, `primo_ordine`, `promoter`, `follow`, `eventi`, `push_sub`, `chiavi`, `log_avvisi`, `storico`, `visite`, `recensioni`, `ospiti_log`, `otp`, `gestore_codice`, `gestore_sess`, `gestore_tent`, `collab`, `collab_uso`, `collab_tent`.

Le colonne nuove si aggiungono in `NUOVE_COLONNE` con `ALTER TABLE ... ADD COLUMN`. Gli errori "colonna già esistente" vengono ignorati.

### Cose importanti
- **D1 non accetta `undefined` in `.bind()`**: un solo valore `undefined` fa fallire tutto il batch. È già successo in `aggiornaStorico` (la parte "soldi" del Gestore era ferma dal 26/11 al 10/12).
- **Storico:** `aggiornaStorico` riassume ogni giorno ordini, incasso, prenotazioni e persone (pranzo prima delle 17:00, cena dopo) nella tabella `storico`. Il Gestore stima pranzo €20 e cena €30 a persona.
  - Viene chiamato da `gestDati` e dalla pulizia (cron).
  - La pulizia cancella le visite più vecchie di 30 giorni (`GIORNI_VISITE`) e gli ordini più vecchi di 14 (`GIORNI_ORDINI`), ma **solo dopo** aver salvato lo storico.
- **Giorni chiusi:** si chiude il martedì (`GIORNI_CHIUSI = [2]`). Le eccezioni di una volta sola vanno messe **in due posti**: `APERTI_EXTRA` / `CHIUSI_EXTRA` nel worker e `apertiExtra` / `chiusiExtra` in `config.js`. L'avviso rosso in home si configura in `config.js` → `avvisoRosso: { fino, titolo, testo }`.
- **Prenotazioni** fino a 3 mesi in anticipo.
- **Collaborazioni:**
  - ogni creator ha un codice (es. `GIULIA27`), una percentuale sul conto (di base 5,5%), date di inizio e fine, uno sconto in € per il cliente sugli ordini dal sito e "clienti che contano su 10" (`conta`, es. 6 = su ogni 10 clienti ne contano solo 6);
  - il creator vede solo i clienti contati;
  - la password del creator è salvata solo cifrata, quindi si vede una volta sola al momento della creazione;
  - funzioni: `collabValido`, `collabRegistra`, `collabRiepilogo`, `collabDati`, `collabVerifica`; azioni del Gestore `collab-*`.
- **CORS:** solo da `ORIGINE` (il sito). Da github.com le chiamate al worker sono bloccate.

---

## 4. Traduzioni

Il sito è scritto in italiano. `i18n.js` traduce i testi della pagina in en, fr, de, es, zh e ja.
- `lang/chiavi.json` è un array di frasi italiane. `lang/xx.json` è un array **parallelo**, con le traduzioni nello stesso ordine.
- I numeri dentro le frasi diventano `{0}`, `{1}`… (es. `"Martedì {0} dicembre siamo APERTI."`).
- Per aggiungere un testo nuovo: aggiungere la frase in fondo a `chiavi.json` e la traduzione in fondo a **tutti e 6** i file lingua (stessa lunghezza!).
- Salvare con `json.dumps(x, ensure_ascii=False, separators=(',',':')) + '\n'`, cioè una sola riga.
- Gli elementi con classe `notranslate` non vengono tradotti (codici, nomi).

---

## 5. Come rilasciare una modifica

1. Modificare i file.
2. Se hai cambiato `app.js`, `style.css`, `config.js`, `i18n.js` o `anim.js`, aumentare il numero `?v=NN` in **tutti** i link di `index.html` e `CACHE = "yugo-vNN"` in `sw.js`. Altrimenti i clienti con l'app installata vedono la versione vecchia.
3. Controllare la sintassi:
   - `node --check telegram-worker.js`
   - `node --input-type=module --check < app.js`
   - `node --check config.js`
4. Commit su `main`: il sito si aggiorna in 1–2 minuti e il worker viene ripubblicato da Cloudflare.
5. Verifica online:
   - aprire https://yugosestri-creator.github.io;
   - provare le chiamate al worker (es. POST `/collab/verifica` con un codice falso deve dare 400 «Codice creatore non valido.»; POST `/gestore/dati` con un token falso deve dare 401).

Test in locale senza toccare i dati veri: si può caricare `telegram-worker.js` in Node con un finto D1 basato su `node:sqlite` e un finto `fetch` per Telegram, poi chiamare `default.fetch(new Request(...), env)` e `default.scheduled(...)`. Il sito si prova servendo la cartella in locale con Playwright e intercettando le chiamate al worker.

---

## 6. Regole che il proprietario ha chiesto (da rispettare sempre)

- **Mai** scrivere, salvare o chiedere password, token, chiavi o codici di verifica. Password del Gestore, dati di pagamento e impostazioni di sicurezza di Google li gestisce solo lui. I segreti di Cloudflare li inserisce solo lui.
- **Natan** (assistente IA del gestore):
  - la cartella è sul Mac del proprietario: `/Users/kevinalfredocastroreyes/Natan`;
  - **non toccare** le cartelle `data` e `models`;
  - **non copiare** `data/natan.db`: contiene il token di Hugging Face;
  - non dare mai a nessuno i token di GitHub o di Hugging Face.
- Il codice creatore nel carrello **non deve suggerire** nessun codice.
- I collaboratori **non devono vedere** quanto hanno speso i clienti, ma solo persone, visite e guadagno.
- Non cambiare il nome di `pranzo.pdf` (c'è un QR stampato).

---

## 7. Storia recente (dicembre 2026)

- **Collaborazioni / codice creatore:** scheda nel Gestore, `collabora.html`, sconto nel carrello, "conta su 10".
- **Eccezione di apertura:** martedì 8/12 aperti e mercoledì 9/12 chiusi, con avviso rosso fino all'8/12 (ormai scaduto).
- **Bug dello storico** (pers_pranzo / pers_cena `undefined`) corretto il 10/12.
- **Menu pranzo:** `pranzo.pdf` con QR; i piatti 165, 166 e 170 sono disponibili anche a pranzo.
- **Indirizzi di consegna:** controllati con ANNCSU (`vie.json`), compresi i numeri civici.
- **Gestore:** grafici Andamento (giorni/mesi/anni, CSV) e programma follower/social con approvazione del gestore.
