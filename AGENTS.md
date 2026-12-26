# Yugo Sestri Levante – guida per chi lavora sul progetto

Questo file spiega **dove si trova tutto** e **come si lavora** sul sito, sul server e sul Gestore di Yugo (ristorante sushi All You Can Eat a Sestri Levante). Leggilo tutto prima di modificare qualcosa.

Il proprietario scrive in italiano e non è un programmatore: rispondigli in italiano semplice, fai tu il lavoro tecnico, poi digli in poche righe cosa è cambiato.

---

## 1. Dove vive ogni pezzo

| Pezzo | Dove | Note |
|---|---|---|
| Codice di tutto (sito + server) | GitHub: `yugosestri-creator/yugosestri-creator.github.io`, ramo `main` | Un solo repository. |
| Sito pubblico / app (PWA) | **https://yugosestri.com** (dal 23/12/2026), servito da Cloudflare insieme al server | Si aggiorna da solo a ogni commit su `main` (1–2 minuti). |
| Vecchio indirizzo | GitHub Pages: https://yugosestri-creator.github.io | `dominio.js` porta tutti su yugosestri.com. **Non spegnerlo**: il QR sui tavoli punta a `/pranzo.pdf` lì. |
| Server ("worker") | Cloudflare Workers, nome `yugo-bot`: https://yugo-bot.yugosestri.workers.dev | File `telegram-worker.js`. Cloudflare lo ripubblica **da solo** a ogni commit su GitHub (config in `wrangler.jsonc`). |
| Database | Cloudflare D1, nome `yugo`, collegato al worker come `env.DB` | Le tabelle si creano da sole (vedi `SCHEMA` e `NUOVE_COLONNE` in `telegram-worker.js`). |
| Account clienti (email, Google) | Firebase progetto `yugo-sestri` (Authentication) | Chiavi pubbliche in `config.js`. Domini autorizzati: `yugosestri-creator.github.io` (da aggiungere anche `yugosestri.com`: serve solo per il pulsante «Continua» nelle email). |
| Avvisi al ristorante | Gruppo Telegram tramite il bot | Ordini, prenotazioni, codice del Gestore ogni 12 ore. |
| Email (codici OTP) | Brevo | Chiave nel segreto `BREVO_KEY`. |
| Pianificazione | Cron del worker: `0 11,23 * * *` (UTC) e `* * * * *` | Nuovo codice Gestore, pulizia dati vecchi, riassunti; ogni minuto il controllo dei pagamenti online. |

Dominio `yugosestri.com`: comprato il 23/12/2026 su Cloudflare (account yugosestri@gmail.com, intestato a Sun, rinnovo automatico). È collegato al worker `yugo-bot` dal pannello (Domini), con e senza `www`. Accesi: Usa sempre HTTPS, TLS minimo 1.2.

### Come arriva una pagina
- I file della cartella (tranne quelli in `.assetsignore`) li serve Cloudflare da solo; `_headers` aggiunge le intestazioni di base.
- Le pagine `.html` e `/` passano prima dal worker (`run_worker_first` in `wrangler.jsonc` → funzione `pagina`), che aggiunge la CSP e le altre protezioni. `gestore.html`, `collabora.html`, `avvia.html` e `404.html` hanno il programma scritto dentro: ricevono un *nonce* nuovo ogni volta.
- **Se il sito deve parlare con un servizio nuovo** (script, font, immagini, API), bisogna aggiungerlo nella funzione `csp`, altrimenti il browser lo blocca.
- Indirizzi corti per locandine e QR: `/casa` e `/ordina` → Ordina, `/prenota`, `/menu`, `/pranzo` → PDF, `/gestore`, `/termini`, `/qui` → Home (locandine per hotel e locali; `/qui/7` = locandina numero 7, `/qui/vetrina` = quella nella vetrina del ristorante), `/voto` → apre subito il voto al sito, `/google` → recensione su Google Maps (`googleRecensioni` in `config.js`). **Sono stampati: non toglierli e non rinominarli.** Le scansioni e gli ordini o i tavoli che portano si contano nella tabella `locandine` (funzioni `contaLocandina`, `locandinaSegna`, `locandinaTogli`, `statLocandine`) e si vedono nel Gestore → Visite.
- Il server accetta richieste solo dai siti in `ORIGINI`.

### Segreti (MAI scriverli nel codice, nei commit o in chat)
Sono impostati a mano dal proprietario nel pannello Cloudflare del worker (Settings → Variables and Secrets):
- `TELEGRAM_TOKEN`: bot Telegram. Serve anche come "sale" per le password cifrate delle collaborazioni.
- `ADMIN_PASSWORD`
- `BREVO_KEY`
- `MITTENTE`
- `GOOGLE_SA`
- `NATAN_PC_KEY`: chiave del PC fisso per Natan; da questa si ricava anche quella del Mac (`NATAN_MAC_CODICE` non serve più: si può cancellare)
- `STRIPE_KEY` (non ancora messo): chiave **limitata** di Stripe, accende i pagamenti online. Permessi: Checkout Sessions = scrittura, Charges and Refunds = scrittura.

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
| `gestore.html` | **Pannello del Gestore** (pagina a sé). Schede: Oggi, Ordini, 💶 Soldi, Coupon, 🤝 Collaborazioni, Follower, Eventi, Visite (con 📈 Andamento/storico, grafici, CSV), Calendario, Natan. Si entra con il codice che il bot manda su Telegram ogni 12 ore (la password non va mai inserita da un'IA). |
| `collabora.html` | Pagina per i **collaboratori/creator**: entrano con la loro password e vedono solo visite, persone e guadagno (non i conti dei clienti). |
| `termini.html`, `privacy.html` | Condizioni di vendita e privacy, con i dati della ditta. |
| `avvia.html`, `404.html` | Pagine di servizio. |
| `dominio.js` | Porta dal vecchio indirizzo a yugosestri.com. |
| `finestra.js` | Permette al server di leggere `config.js` (che usa `window`). |
| `.assetsignore`, `_headers`, `robots.txt`, `sitemap.xml` | File da non pubblicare, intestazioni, Google. |
| `telegram-worker.js` | **Server** (Cloudflare Worker + D1): API del sito, del Gestore, bot Telegram, cron. |
| `wrangler.jsonc` | Configurazione del worker (nome, D1, file del sito, freni alle richieste, cron). |
| `LEGGIMI.md` | Vecchia guida di installazione iniziale (Firebase, Cloudflare, Telegram). |

---

## 3. Server (`telegram-worker.js`)

### Indirizzi (tutti POST JSON, salvo dove indicato)
- **Sito:** `/` (prenotazione), `/prenotazione`, `/prenotazioni/annullate`, `/ordine`, `/ordine/stato`, `/ordine/nascondi`, `/miei`, `/sconti/me`, `/recensione`, `/visita`, `/eventi` (GET).
- **OTP email:** `/otp/invia`, `/otp/stato`, `/otp/verifica`.
- **Notifiche push:** `/push/chiave`, `/push/iscrivi`, `/push/ordine`.
- **Promozioni, follower e social:** `/promo/follow`, `/promo/invito`, `/promo/iscrivi`, `/promo/me`, `/promo/premio`, `/promo/social`, `/segui`.
- **Collaborazioni:** `/collab/verifica` (il cliente scrive il codice creatore nel carrello), `/collab/dati` (pagina `collabora.html`, con password; 8 errori = blocco di 15 minuti).
- **Gestore:** `/gestore/login`, `/gestore/sblocca` (dopo 5 errori: manda nel gruppo un codice 🔓 valido 10 minuti, solo per quella connessione, e ridà 5 tentativi; tabella `gestore_sblocco`), `/gestore/nuovo-codice`, `/gestore/dati` (tutti i dati), `/gestore/soldi` (incassi del sito e bonifici di Stripe), `/gestore/azione` ({token, azione, ...} → funzione `gestAzione`).
- **Natan (AI del Gestore, sul Mac e sul PC fisso):** `/gestore/natan/stato` (chi è acceso e percentuale di scaricamento), `/gestore/natan/chiedi`, `/gestore/natan/job`, `/gestore/natan/approva` (il «Sì» per collegare il Mac), `/natan-pc` e `/natan-mac` (i computer dicono il loro indirizzo; il Mac chiede di collegarsi con `chiedi` e ritira la sua chiave con `ritira`).
- **Telegram e servizio:** `/telegram` (webhook), `/setup`, `/diagnosi`.
- **Carattere:** `/carattere.woff2` (Inter, scaricato e controllato dal nostro server: i clienti non contattano Google Fonts).

### Tabelle D1
`prenot`, `ordini`, `coupon`, `fedelta`, `primo_ordine`, `promoter`, `follow`, `eventi`, `push_sub`, `chiavi`, `log_avvisi`, `storico`, `visite`, `recensioni`, `ospiti_log`, `otp`, `gestore_codice`, `gestore_sess`, `gestore_tent`, `ordini_attesa`, `collab`, `collab_uso`, `collab_tent`.

Le colonne nuove si aggiungono in `NUOVE_COLONNE` con `ALTER TABLE ... ADD COLUMN`. Gli errori "colonna già esistente" vengono ignorati.

### Cose importanti
- **D1 non accetta `undefined` in `.bind()`**: un solo valore `undefined` fa fallire tutto il batch. È già successo in `aggiornaStorico` (la parte "soldi" del Gestore era ferma dal 26/11 al 10/12).
- **Storico:** `aggiornaStorico` riassume ogni giorno ordini, incasso, prenotazioni e persone (pranzo prima delle 17:00, cena dopo) nella tabella `storico`. Il Gestore stima pranzo €20 e cena €30 a persona.
  - Viene chiamato da `gestDati` e dalla pulizia (cron).
  - La pulizia cancella le visite più vecchie di 30 giorni (`GIORNI_VISITE`) e gli ordini più vecchi di 14 (`GIORNI_ORDINI`), ma **solo dopo** aver salvato lo storico.
- **Giorni chiusi, eccezioni e prezzi:** si scrivono **solo in `config.js`** (`giorniChiusi`, `apertiExtra`, `chiusiExtra`, `ordini.consegnaSospesaGiorni`, `menu`, `formule`): il server legge lo stesso file. Per le consegne **solo a pranzo** in certi giorni (la sera ritiro e tavoli) c'è `ordini.consegnaSoloPranzo`. Gli avvisi rossi in home si configurano in `avvisoRosso`: uno solo `{ fino, titolo, testo }` oppure un elenco (con `dal` partono da quel giorno).
- **Prezzi degli ordini:** li calcola il server da `config.js` (`prezzaRighe`); quelli mandati dal telefono vengono ignorati.
- **Allergeni:** `config.js` → `allergeni` (numero del piatto → numeri 1–14) e `allergeniNomi`. Compaiono accanto ai piatti e nel riepilogo.
- **Pagamento online SPENTO dal 23/12/2026** (scelta del ristorante): costante `PAGAMENTO_ONLINE` in `telegram-worker.js`. Per riaccenderlo si mette `true` e si rimette la riga «Online» nelle condizioni (`termini.html`, punto 4 e riassunto inglese). Da spento il sito mostra solo «paghi al ritiro o alla consegna»; rimborsi e pagamenti già aperti funzionano ancora.
- **Pagamenti online (Stripe):** il commento «pagamenti online» nel worker spiega tutto il giro. Con una chiave di prova si vedono solo aprendo `yugosestri.com/?provapagamenti=1`. Gli ordini in attesa stanno in `ordini_attesa` e diventano ordini veri (e arrivano su Telegram) solo quando Stripe conferma il pagamento. Se il ristorante annulla un ordine pagato, il rimborso parte da solo.
- **Modi di pagare:** elenco `METODI` nel worker (carta con Apple Pay e Google Pay, PayPal, Satispay, Revolut, Amazon Pay). Si accendono e si spengono su Stripe → Impostazioni → Pagamenti → Metodi di pagamento: quelli spenti il sito li toglie da solo. PayPal è spento finché Sun non apre un conto PayPal Business.
- **Mai un supplemento per chi paga con carta** (o con un altro metodo): è vietato dall'art. 62 del Codice del consumo. Un costo di servizio è possibile solo se è uguale per tutti gli ordini.
- **Sicurezza:** `/setup` e `/gestore/nuovo-codice` vogliono la password; dopo 5 errori l'IP aspetta 10 minuti oppure si sblocca con un codice mandato su Telegram; nel database delle sessioni del Gestore c'è solo l'impronta; i dati personali vecchi si cancellano in `pulizia`.
- **Prenotazioni** fino a 3 mesi in anticipo.
- **Collaborazioni:**
  - ogni creator ha un codice (es. `GIULIA27`), una percentuale sul conto (di base 5,5%), date di inizio e fine, uno sconto in € per il cliente sugli ordini dal sito e "clienti che contano su 10" (`conta`, es. 6 = su ogni 10 clienti ne contano solo 6);
  - il creator vede solo i clienti contati;
  - la password del creator è salvata solo cifrata, quindi si vede una volta sola al momento della creazione;
  - funzioni: `collabValido`, `collabRegistra`, `collabRiepilogo`, `collabDati`, `collabVerifica`; azioni del Gestore `collab-*`.
- **CORS:** solo dai siti in `ORIGINI`. Da github.com e da altri siti le chiamate al worker sono bloccate.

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
   - aprire https://yugosestri.com;
   - provare le chiamate al worker (es. POST `/collab/verifica` con un codice falso deve dare 400 «Codice creatore non valido.»; POST `/gestore/dati` con un token falso deve dare 401).

Test in locale come su Cloudflare: `npx wrangler dev` in una **copia** della cartella (con `.dev.vars` finti e gli indirizzi di Telegram, Google e Stripe sostituiti da un finto server).

In alternativa, senza toccare i dati veri: si può caricare `telegram-worker.js` in Node con un finto D1 basato su `node:sqlite` e un finto `fetch` per Telegram, poi chiamare `default.fetch(new Request(...), env)` e `default.scheduled(...)`. Il sito si prova servendo la cartella in locale con Playwright e intercettando le chiamate al worker.

---

## 6. Regole che il proprietario ha chiesto (da rispettare sempre)

- **Mai** scrivere, salvare o chiedere password, token, chiavi o codici di verifica. Password del Gestore, dati di pagamento e impostazioni di sicurezza di Google li gestisce solo lui. I segreti di Cloudflare li inserisce solo lui.
- **Natan** (AI del Gestore): gira solo sul Mac e sul PC fisso del proprietario, con Ollama e il programma `natan_pc.py` (PC: `C:\NatanPC`; Mac: `~/NatanYugo`), mai su servizi a pagamento. Tre modi nel Gestore: insieme, solo Mac, solo PC. Riceve solo numeri e informazioni del sito, mai nomi, telefoni o indirizzi. Le chiavi stanno in `config.txt` sui due computer e su Cloudflare: non copiarle.
- **Vecchio Natan** (l'app che c'era prima sul Mac):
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
- **23/12, sito nuovo:** dominio yugosestri.com, parte legale (termini, privacy, dati ditta, allergeni), prezzi calcolati dal server, protezioni, pagamenti online pronti ma spenti finché non c'è `STRIPE_KEY`.
- **Prenota:** il tavolo visto dall'alto (`#b-tavolo`, `drawTavolo` in `app.js`, stile "ANIMAZIONI" in fondo a `style.css`): una sedia e un piatto per persona, il tavolo si allunga.
- **Foto del locale:** `locale-1, 6, 3, 4, 5.webp` (720×900). Niente foto con i bicchieri: le ha tolte Kevin. Se si cambia una foto va cambiato anche il nome del file (restano in memoria 7 giorni).
- **Barra in basso:** si può anche scorrere col dito (`barraDito` in `anim.js`): la bolla segue `--pos`, le icone si ingrandiscono con `--z`, al rilascio chiama `window.yugoVai`. Il tocco normale passa da `vaiScheda` (`app.js`): accende subito la scheda e disegna la pagina un attimo dopo, solo l'ultima se si cambia in fretta.
- **Velocità sui telefoni:** il menu si disegna a pezzi (`pezzo` in `renderMenu`); niente `filter: blur` animati, niente `content-visibility` (sposta i pulsanti mentre si toccano). Prova: `lento.js` con processore rallentato 6 volte.
- **Viaggio dell'ordine:** `viaggio.js` (si scarica solo con un ordine): ristorante, motorino sul lungomare, casa; per il ritiro il sacchetto davanti al ristorante. Si monta con `montaViaggi`, `data-viaggio` = fase 0–3.
- **💶 Soldi (Gestore):** `gestSoldi` + `soldiStripe` nel server, `viewSoldi` in `gestore.html`. Gli incassi vengono da `storico` (colonne nuove `online`, `rimb`, `rimb_n`; conta il giorno in cui arriva l'ordine, senza quelli annullati). Da Stripe si legge soltanto: `/balance`, `/balance_transactions` (ultimi 40 giorni, massimo 5 pagine) e `/payouts`, con memoria di 60 secondi. Alla chiave servono `rak_balance_read` (Balance → Lettura) e `rak_payout_read` (Payouts → Lettura): se mancano la scheda dice quali. Le date di Stripe sono mezzanotte UTC (`giornoUTC`). Dai messaggi di errore di Stripe si prendono solo i nomi `rak_…`, mai il testo (contiene un pezzo della chiave). «Totale in arrivo» = saldo disponibile + in attesa + bonifici partiti.
- **Promemoria «voglia di sushi»:** tabella `voglia` legata al telefono (`endpoint` di `push_sub`), spento di base. `/push/voglia` ({endpoint} = stato, {endpoint, si, lang} = cambia). `promemoria()` gira nel cron di ogni minuto ma lavora solo 18:00–18:10 ora italiana: 7 giorni dall'ultimo ordine, massimo uno a settimana, mai se chiusi (`chiusoIl`), mai con un ordine o un tavolo entro 2 giorni, stop dopo 4 senza ordini (un ordine nuovo azzera). Testi nelle 7 lingue in `VOGLIA_TESTI`. Nel sito: `vogliaRiquadro` dopo l'ordine, `disegnaVoglia` in Account, pulsante «Non ricordarmelo più» nella notifica (`sw.js`). Prova dell'orario: `https://127.0.0.1:8787/cdn-cgi/handler/scheduled?cron=*+*+*+*+*&time=<millisecondi>`.
- **🍣 Carta fedeltà (dal 23/12/2026):** numeri in `config.js` → `carta` (minimo 20 €, 6 timbri, bibita a 3, 10 € di sconto da 30 €). Server: tabella `carta` (`chiave` = account o `tel:numero`, `codice` = segreto salvato nel telefono in `yugo-carta`), funzioni `cartaDi`, `cartaTimbra`, `cartaUsa`, `cartaDisfa` (ordine annullato), `cartaLibera` (chiude le pagine di pagamento aperte con lo stesso premio), indirizzo `/carta/stato`. In `ordini.carta` c'è cosa ha usato e preso ogni ordine. Sito: `REG`, `cartaHTML`, `disegnaCarta`, `cartaFatto`. Stato e conti nel Gestore → Coupon.
- **Regali per i follow e «Invita amici»: CHIUSI il 23/12/2026** (legge 34/2026: niente premi in cambio di like e follow). `/segui`, `/promo/follow`, `/promo/invito`, `/promo/social`, `/promo/iscrivi` rispondono 410. Restano validi i coupon già dati e chi aveva la barra piena può ancora ritirare il premio (`/promo/me`, `/promo/premio`).
