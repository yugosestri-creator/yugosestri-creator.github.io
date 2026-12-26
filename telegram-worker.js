/* =====================================================================
   YUGO – "Cervello" del bot su Cloudflare Workers
   Gira 24 ore su 24 sui server di Cloudflare: il Mac può stare spento.

   Fa tre cose:
   1. Manda nel gruppo Telegram prenotazioni, annullamenti e ordini da casa (italiano + cinese).
   2. Tiene la carta fedeltà (timbri e premi) e i vecchi coupon di "Invita amici", chiuso il 23/12/2026.
   3. Riceve i comandi del bot: /ok /no /usato /coupon /classifica

   Su Cloudflare servono solo due cose:
     - un database D1 collegato con il nome DB   (Settings → Bindings)
     - il segreto TELEGRAM_TOKEN = token del bot  (Settings → Variables and Secrets)
     - (facoltativo) il segreto STRIPE_KEY: accende i pagamenti online
   ===================================================================== */
import "./finestra.js";
import "./config.js"; // menu, prezzi, orari ed eccezioni: gli stessi identici del sito

const RIST = (globalThis.YUGO_CONFIG && globalThis.YUGO_CONFIG.ristorante) || {};
const DOMINIO = "yugosestri.com";
const ORIGINI = ["https://" + DOMINIO, "https://www." + DOMINIO, "https://yugosestri-creator.github.io"]; // i siti che possono parlare con questo server

const CONFIG = {
  CHAT_ID: "-1004497012689",                                   // gruppo "Prenotazioni Yugo"
  CHAT_ORDINI: "",                                          // gruppo per gli ordini da casa (vuoto = stesso gruppo)
  FIREBASE_API_KEY: "AIzaSyAEnC8afPxW6XJhdZnfiTTHxZ1qun_MFwc", // pubblica, è la stessa del sito
  PREMI: ["una bibita piccola in omaggio", "un dolce in omaggio", "−10% per una persona", "un antipasto in omaggio", "−15% per una persona", "un roll speciale in omaggio", "−20% per una persona", "una cena gratis per una persona", "una cena gratis per una persona + un buono −15% per una persona"]
};
/* Buoni che si ricevono a ogni livello. Ogni buono vale per UNA sola persona.
   tipo: "omaggio" (bibita, dolce, antipasto), "sconto" (percentuale sul conto di una persona), "cena" (cena gratis) */
const BUONI = [
  [{ tipo: "omaggio", premio: "Una bibita piccola in omaggio" }],
  [{ tipo: "omaggio", premio: "Un dolce in omaggio" }],
  [{ tipo: "sconto", premio: "−10% sul conto di una persona" }],
  [{ tipo: "omaggio", premio: "Un antipasto in omaggio" }],
  [{ tipo: "sconto", premio: "−15% sul conto di una persona" }],
  [{ tipo: "omaggio", premio: "Un roll speciale in omaggio" }],
  [{ tipo: "sconto", premio: "−20% sul conto di una persona" }],
  [{ tipo: "cena", premio: "Una cena gratis per una persona" }],
  [{ tipo: "cena", premio: "Una cena gratis per una persona" }, { tipo: "sconto", premio: "−15% sul conto di una persona (alla prossima visita)" }]
];
// Gli stessi premi in cinese, per il messaggio nel gruppo
const BUONI_ZH = [["小饮料一杯（赠送）"], ["甜点一份（赠送）"], ["一人九折"], ["前菜一份（赠送）"], ["一人八五折"],
  ["特色卷一份（赠送）"], ["一人八折"], ["一人免费晚餐"], ["一人免费晚餐", "一人八五折（下次来店使用）"]];
/* Condizioni dei coupon (spesa minima, tetto della cena gratis) e giorni in cui si possono usare */
const COND = { min35: "Spesa minima 35 €", cena: "Massimo 35 € di consumazione · al tavolo almeno 2 persone paganti a prezzo pieno" };
const COND_ZH = { min35: "最低消费35欧元", cena: "最多抵扣35欧元 · 同桌至少2位全价付费客人" };
const condDi = (livello, tipo) => livello >= 9 ? (tipo === "cena" ? "cena" : "min35") : ({ 3: "min35", 5: "min35", 7: "min35", 8: "cena" }[livello] || "");
const GIORNI_COUPON = "Valido solo dal lunedì al giovedì, festivi esclusi";
function pasqua(anno) { // domenica di Pasqua (calendario gregoriano)
  const a = anno % 19, b = Math.floor(anno / 100), c = anno % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return new Date(Date.UTC(anno, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1));
}
function festivo(giorno) { // festività nazionali italiane + Pasquetta
  if (["01-01", "01-06", "04-25", "05-01", "06-02", "08-15", "11-01", "12-08", "12-25", "12-26"].includes(giorno.slice(5))) return true;
  const p = pasqua(+giorno.slice(0, 4)); p.setUTCDate(p.getUTCDate() + 1);
  return p.toISOString().slice(0, 10) === giorno;
}
function couponOggi() {
  const g = giornoOraRoma().giorno, dow = new Date(g + "T12:00:00Z").getUTCDay();
  if (festivo(g)) return { ok: false, motivo: "Oggi è festivo: i coupon valgono solo dal lunedì al giovedì, festivi esclusi." };
  if (![1, 2, 3, 4].includes(dow)) return { ok: false, motivo: "Oggi non si può: i coupon valgono solo dal lunedì al giovedì." };
  return { ok: true };
}
const buoniDi = (livello) => BUONI[Math.min(livello, BUONI.length) - 1] || [{ tipo: "omaggio", premio: `Premio livello ${livello}` }];
/* Cosa arriva nel gruppo Telegram.
   Sempre: prenotazioni e ordini (nuovi, annullati, orario cambiato) e il codice del Gestore.
   Metti true per riattivare anche questi avvisi: */
const AVVISI_SOCIAL = false;   // nuovi iscritti a "Invita amici" e follower segnalati
const AVVISO_COUPON = true;    // coupon sbloccati: chi l'ha preso e cosa ha vinto
const AVVISO_VISITE = false;   // ogni notte: quante persone sono entrate nel sito (si vedono comunque nel Gestore → 📊 Visite)
const LIVELLI = [2, 10, 25, 30, 40, 55, 70, 90, 110];
const target = (livello) => LIVELLI[Math.min(livello, LIVELLI.length - 1)];

const GIORNI = ["Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"];
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const ZH_GIORNI = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];

const SCHEMA = [
  // Collaborazioni: chi porta clienti con il suo codice guadagna una percentuale sul conto (password solo cifrata)
  `CREATE TABLE IF NOT EXISTS collab (id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, codice TEXT NOT NULL UNIQUE, pass TEXT NOT NULL, perc REAL NOT NULL, dal TEXT NOT NULL, al TEXT NOT NULL, creato TEXT NOT NULL, note TEXT)`,
  `CREATE TABLE IF NOT EXISTS collab_uso (id INTEGER PRIMARY KEY AUTOINCREMENT, collab_id INTEGER NOT NULL, giorno TEXT NOT NULL, importo REAL NOT NULL, persone INTEGER NOT NULL DEFAULT 1, guad REAL NOT NULL, nota TEXT, creato TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS collab_tent (ip TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0, blocco INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS promoter (
     id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT UNIQUE NOT NULL, email TEXT,
     nome TEXT NOT NULL, telefono TEXT NOT NULL, codice TEXT UNIQUE NOT NULL,
     livello INTEGER NOT NULL DEFAULT 0, consumati INTEGER NOT NULL DEFAULT 0, creato TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS follow (
     id INTEGER PRIMARY KEY AUTOINCREMENT, codice TEXT NOT NULL, username TEXT NOT NULL UNIQUE,
     piattaforma TEXT, stato TEXT NOT NULL DEFAULT 'attesa', ip TEXT, creato TEXT NOT NULL, deciso TEXT)`,
  `CREATE INDEX IF NOT EXISTS follow_codice ON follow (codice, stato)`,
  `CREATE TABLE IF NOT EXISTS ordini (
     id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, email TEXT, totale REAL, creato TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS coupon (
     codice TEXT PRIMARY KEY, promoter_id INTEGER NOT NULL, livello INTEGER NOT NULL,
     stato TEXT NOT NULL DEFAULT 'valido', creato TEXT NOT NULL, usato TEXT)`,
  `CREATE TABLE IF NOT EXISTS prenot (
     id INTEGER PRIMARY KEY AUTOINCREMENT, doc TEXT, uid TEXT NOT NULL, email TEXT, nome TEXT, telefono TEXT,
     data TEXT, ora TEXT, persone INTEGER, stato TEXT NOT NULL DEFAULT 'confermata', creato TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS prenot_uid ON prenot (uid, stato)`,
  `CREATE TABLE IF NOT EXISTS gestore_codice (id INTEGER PRIMARY KEY CHECK (id = 1), codice TEXT NOT NULL, msgId INTEGER, scade INTEGER NOT NULL, creato INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS gestore_sess (token TEXT PRIMARY KEY, scade INTEGER NOT NULL, creato INTEGER NOT NULL, ip TEXT)`,
  `CREATE TABLE IF NOT EXISTS gestore_tent (ip TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0, blocco INTEGER NOT NULL DEFAULT 0, ultimo INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS gestore_sblocco (ip TEXT PRIMARY KEY, codice TEXT NOT NULL, scade INTEGER NOT NULL, tent INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS eventi (id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, descrizione TEXT, sconto TEXT,
     etichetta TEXT, dal TEXT, al TEXT, eliminato INTEGER NOT NULL DEFAULT 0, creato TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS push_sub (endpoint TEXT PRIMARY KEY, uid TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, creato TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS push_uid ON push_sub (uid)`,
  // Promemoria «voglia di sushi»: consenso a parte, legato al telefono. consenso/tolto = quando ha detto sì o no; ordine = ultimo ordine online; mandati = promemoria di fila senza ordini
  `CREATE TABLE IF NOT EXISTS voglia (endpoint TEXT PRIMARY KEY, si INTEGER NOT NULL DEFAULT 0, lang TEXT NOT NULL DEFAULT 'it', consenso TEXT, tolto TEXT,
     ordine TEXT, ultimo TEXT, mandati INTEGER NOT NULL DEFAULT 0, testo INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS chiavi (nome TEXT PRIMARY KEY, valore TEXT NOT NULL)`,
  // Registro tecnico degli avvisi (senza dati dei clienti): serve a capire se Telegram riceve i messaggi
  `CREATE TABLE IF NOT EXISTS log_avvisi (id INTEGER PRIMARY KEY AUTOINCREMENT, quando TEXT NOT NULL, tipo TEXT, ok INTEGER, errore TEXT)`,
  // Visite: solo conteggi per giorno, ora e lingua. Nessun nome, nessun IP. Si cancellano dopo 30 giorni.
  // Storico: un riassunto per giorno (pochi numeri, niente dati dei clienti) che NON si cancella mai: serve per i grafici di mesi e anni
  `CREATE TABLE IF NOT EXISTS storico (giorno TEXT PRIMARY KEY, visite INTEGER DEFAULT 0, ritorni INTEGER DEFAULT 0, ordini INTEGER DEFAULT 0, incasso REAL DEFAULT 0, consegne INTEGER DEFAULT 0, ritiri INTEGER DEFAULT 0, annullati INTEGER DEFAULT 0, prenot INTEGER DEFAULT 0, persone INTEGER DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS visite (giorno TEXT NOT NULL, ora INTEGER NOT NULL, lingua TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (giorno, ora, lingua))`,
  // recensioni del sito (mini quiz + commento): anonime, una al giorno per persona (chi = IP cifrato, mai in chiaro)
  `CREATE TABLE IF NOT EXISTS recensioni (id INTEGER PRIMARY KEY AUTOINCREMENT, creato TEXT NOT NULL, giorno TEXT NOT NULL, chi TEXT NOT NULL, risposte TEXT, testo TEXT, lingua TEXT)`,
  // primo evento: la promo di Halloween che prima stava nel sito (solo se la tabella è vuota)
  `INSERT INTO eventi (nome, descrizione, sconto, etichetta, dal, al, creato)
     SELECT 'Halloween da Yugo: fino al 20% di sconto', 'Per tutti il 10% di sconto. Se ci segui su Instagram o TikTok lo sconto sale al 20%. Mostra alla cassa che ci segui per avere il 20%.',
            '10% · 20% se ci segui', 'Halloween', '2026-10-21', '2026-11-02', datetime('now')
     WHERE NOT EXISTS (SELECT 1 FROM eventi)`,
  // chi ha già fatto il primo ordine da casa (resta per sempre: serve per lo sconto "primo ordine")
  `CREATE TABLE IF NOT EXISTS primo_ordine (uid TEXT PRIMARY KEY, ordine INTEGER, creato TEXT NOT NULL)`,
  // la prima versione della promo di novembre (sconti social/registrazione) per ora è spenta
  `UPDATE eventi SET eliminato = 1 WHERE nome = 'Novembre da Yugo: sconti fino al 20%' AND eliminato = 0`,
  // promo attive (si possono modificare o eliminare dal Gestore → Eventi)
  `INSERT INTO eventi (nome, descrizione, sconto, etichetta, dal, al, creato)
     SELECT 'Bibita offerta da Yugo', 'Prezzi invariati e da bere ci pensiamo noi: in 2 persone una bottiglietta d''acqua o una bibita in omaggio; in 3 o più persone una bibita grande, oppure una birra o del vino solo per i maggiorenni (18+).', '', 'Omaggio', '2026-11-06', '2026-11-12', datetime('now')
     WHERE NOT EXISTS (SELECT 1 FROM eventi WHERE nome = 'Bibita offerta da Yugo')`,
  `UPDATE eventi SET descrizione = 'Prezzi invariati e da bere ci pensiamo noi: in 2 persone una bottiglietta d''acqua o una bibita in omaggio; in 3 o più persone una bibita grande, oppure una birra o del vino solo per i maggiorenni (18+).' WHERE nome = 'Bibita offerta da Yugo' AND descrizione NOT LIKE '%maggiorenni%'`,
  `INSERT INTO eventi (nome, descrizione, sconto, etichetta, dal, al, creato)
     SELECT 'Ordina dal sito: 10% di sconto', 'Su ogni ordine fatto dal sito, con consegna a casa o ritiro al ristorante, hai il 10% di sconto. Lo sconto è già calcolato nel totale.', '10%', 'Online', '2026-11-06', '2026-11-30', datetime('now')
     WHERE NOT EXISTS (SELECT 1 FROM eventi WHERE nome = 'Ordina dal sito: 10% di sconto')`,
  // 6/11: la bibita è solo per chi ci segue sui social; il 10% vale solo sul primo ordine dal sito
  `UPDATE eventi SET eliminato = 1 WHERE nome IN ('Bibita offerta da Yugo', 'Ordina dal sito: 10% di sconto') AND eliminato = 0`,
  `INSERT INTO eventi (nome, descrizione, sconto, etichetta, dal, al, creato)
     SELECT 'Bibita offerta a chi ci segue', 'Seguici su Instagram (@yugosushisestri) o TikTok (@yugo.sestri) e mostralo alla cassa: in 2 persone una bottiglietta d''acqua o una bibita in omaggio; in 3 o più persone una bibita grande, oppure una birra o del vino solo per i maggiorenni (18+). Prezzi invariati.', '', 'Omaggio', '2026-11-06', '2026-11-12', datetime('now')
     WHERE NOT EXISTS (SELECT 1 FROM eventi WHERE nome = 'Bibita offerta a chi ci segue')`,
  `INSERT INTO eventi (nome, descrizione, sconto, etichetta, dal, al, creato)
     SELECT 'Primo ordine dal sito: 10% di sconto', 'Il tuo primo ordine fatto dal sito, con consegna a casa o ritiro al ristorante, ha il 10% di sconto. Lo sconto è già calcolato nel totale.', '10%', 'Online', '2026-11-06', '2026-11-30', datetime('now')
     WHERE NOT EXISTS (SELECT 1 FROM eventi WHERE nome = 'Primo ordine dal sito: 10% di sconto')`,
  `INSERT INTO eventi (nome, descrizione, sconto, etichetta, dal, al, creato)
     SELECT 'Carta fedeltà: 20% dopo 5 ordini', 'Ogni ordine fatto dal sito conta: dopo 5 ordini ricevi un buono del 20% che si applica da solo al tuo ordine successivo.', '20%', 'Fedeltà', '2026-11-06', NULL, datetime('now')
     WHERE NOT EXISTS (SELECT 1 FROM eventi WHERE nome = 'Carta fedeltà: 20% dopo 5 ordini')`,
  // 8/11: il 10% sul primo ordine e la carta fedeltà valgono dall'11 al 22 novembre (si contano solo gli ordini di quei giorni)
  `UPDATE eventi SET dal = '2026-11-11', al = '2026-11-22' WHERE nome IN ('Primo ordine dal sito: 10% di sconto', 'Carta fedeltà: 20% dopo 5 ordini') AND dal = '2026-11-06'`,
  // 8/11: bibita dall'11 al 22 novembre, in 2 una bibita, in 5 o più bibita/birra/vino
  `UPDATE eventi SET descrizione = 'Seguici su Instagram (@yugosushisestri) o TikTok (@yugo.sestri) e mostralo alla cassa: in 2 persone una bibita in omaggio; in 5 o più persone una bibita, una birra o un vino (birra e vino solo ai maggiorenni, 18+). Prezzi invariati.' WHERE nome = 'Bibita offerta a chi ci segue' AND descrizione LIKE '%in 3 o più%'`,
  // Carta fedeltà (dal 23/12/2026). chiave = account oppure "tel:numero"; codice = segreto che sta nel telefono del cliente; timbri = quelli del giro in corso; bibite e sconti = premi da usare
  `CREATE TABLE IF NOT EXISTS carta (chiave TEXT PRIMARY KEY, codice TEXT NOT NULL, nome TEXT, timbri INTEGER NOT NULL DEFAULT 0, bibite INTEGER NOT NULL DEFAULT 0, sconti INTEGER NOT NULL DEFAULT 0,
     totale INTEGER NOT NULL DEFAULT 0, creato TEXT NOT NULL, aggiornato TEXT NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS carta_codice ON carta (codice)`,
  // vecchia carta di novembre: quanti ordini ha fatto dal sito e se ha il buono (no / valido / usato)
  `CREATE TABLE IF NOT EXISTS fedelta (uid TEXT PRIMARY KEY, ordini INTEGER NOT NULL DEFAULT 0, buono TEXT NOT NULL DEFAULT 'no', aggiornato TEXT)`,
  `DELETE FROM fedelta WHERE aggiornato < '2026-11-10T23:00:00Z'`,
  // ordini e prenotazioni senza account: per evitare abusi contiamo le richieste di ogni connessione
  `CREATE TABLE IF NOT EXISTS ospiti_log (ip TEXT NOT NULL, quando INTEGER NOT NULL)`,
  // chi fa scherzi: numero di telefono o account che non può più ordinare né prenotare dal sito (comando /blocca nel gruppo)
  `CREATE TABLE IF NOT EXISTS bloccati (chi TEXT PRIMARY KEY, quando TEXT NOT NULL)`,
  // ordini in attesa del pagamento online: diventano ordini veri (e arrivano su Telegram) solo quando Stripe conferma i soldi
  `CREATE TABLE IF NOT EXISTS ordini_attesa (id TEXT PRIMARY KEY, dati TEXT, cent INTEGER NOT NULL, stato TEXT NOT NULL DEFAULT 'attesa',
     sessione TEXT, pi TEXT, ordine INTEGER, risposta TEXT, lavora INTEGER, creato INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS attesa_stato ON ordini_attesa (stato, creato)`,
  // locandine con il QR: quante volte si inquadrano e cosa portano, per giorno e per numero di locandina (vedi «Locandine con il QR»)
  `CREATE TABLE IF NOT EXISTS locandine (giorno TEXT NOT NULL, posto TEXT NOT NULL, tipo TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, euro REAL NOT NULL DEFAULT 0, PRIMARY KEY (giorno, posto, tipo))`,
  `CREATE TABLE IF NOT EXISTS locandine_posti (posto TEXT PRIMARY KEY, nome TEXT NOT NULL, creato TEXT)`
];
const NUOVE_COLONNE = ["ALTER TABLE storico ADD COLUMN pers_pranzo INTEGER DEFAULT 0", "ALTER TABLE storico ADD COLUMN pers_cena INTEGER DEFAULT 0", "ALTER TABLE visite ADD COLUMN anonimi INTEGER NOT NULL DEFAULT 0", "ALTER TABLE visite ADD COLUMN ritorni INTEGER NOT NULL DEFAULT 0", "ALTER TABLE coupon ADD COLUMN tipo TEXT", "ALTER TABLE coupon ADD COLUMN premio TEXT", "ALTER TABLE ordini ADD COLUMN stato TEXT DEFAULT 'inviato'", "ALTER TABLE ordini ADD COLUMN nome TEXT",
  "ALTER TABLE ordini ADD COLUMN telefono TEXT", "ALTER TABLE ordini ADD COLUMN ora TEXT", "ALTER TABLE ordini ADD COLUMN lang TEXT",
  "ALTER TABLE ordini ADD COLUMN oraPrima TEXT", "ALTER TABLE ordini ADD COLUMN nascosto INTEGER",
  "ALTER TABLE prenot ADD COLUMN oraPrima TEXT", "ALTER TABLE ordini ADD COLUMN data TEXT",
  "ALTER TABLE coupon ADD COLUMN uid TEXT", "ALTER TABLE ordini ADD COLUMN sconto TEXT",
  "ALTER TABLE ordini ADD COLUMN righe TEXT", "ALTER TABLE ordini ADD COLUMN modo TEXT", "ALTER TABLE ordini ADD COLUMN indirizzo TEXT",
  "ALTER TABLE ordini ADD COLUMN zona TEXT", "ALTER TABLE ordini ADD COLUMN note TEXT", "ALTER TABLE prenot ADD COLUMN note TEXT",
  "ALTER TABLE ordini ADD COLUMN consegna REAL",
  "ALTER TABLE collab ADD COLUMN sconto REAL NOT NULL DEFAULT 0", "ALTER TABLE collab ADD COLUMN conta INTEGER NOT NULL DEFAULT 10",
  "ALTER TABLE collab_uso ADD COLUMN ordine INTEGER", "ALTER TABLE collab_uso ADD COLUMN contato INTEGER NOT NULL DEFAULT 1",
  "ALTER TABLE ordini ADD COLUMN creatore TEXT",
  "ALTER TABLE ordini ADD COLUMN pagato REAL", "ALTER TABLE ordini ADD COLUMN pi TEXT", "ALTER TABLE ordini ADD COLUMN rimborso TEXT",
  "ALTER TABLE ordini ADD COLUMN carta TEXT", "ALTER TABLE ordini ADD COLUMN da TEXT", "ALTER TABLE prenot ADD COLUMN da TEXT",
  "ALTER TABLE storico ADD COLUMN online REAL DEFAULT 0", "ALTER TABLE storico ADD COLUMN rimb REAL DEFAULT 0", "ALTER TABLE storico ADD COLUMN rimb_n INTEGER DEFAULT 0"];
let schemaPronto = false;
async function init(env) {
  if (schemaPronto) return;
  await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)));
  for (const q of NUOVE_COLONNE) await env.DB.prepare(q).run().catch(() => {}); // già presenti: ok
  await env.DB.prepare(`UPDATE follow SET stato = 'attesa', deciso = NULL WHERE stato = 'ok' AND deciso = creato AND (username LIKE 'instagram:%' OR username LIKE 'tiktok:%')`).run().catch(() => {});
  schemaPronto = true;
}

/* ---------------- utilità ---------------- */
const adessoISO = () => new Date().toISOString();
function oraRoma(iso) {
  const d = iso ? new Date(iso) : new Date();
  const p = Object.fromEntries(new Intl.DateTimeFormat("it-IT", {
    timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return { it: `${p.day}/${p.month}/${p.year} alle ${p.hour}:${p.minute}`, zh: `${p.year}年${+p.month}月${+p.day}日 ${p.hour}:${p.minute}` };
}
const pulisci = (s, max) => String(s ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
/* Confronto di password e codici sempre con lo stesso tempo: chi prova a indovinare non impara niente */
function uguali(a, b) {
  const x = new TextEncoder().encode(String(a ?? "")), y = new TextEncoder().encode(String(b ?? ""));
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] || 0) ^ (y[i] || 0);
  return d === 0;
}
/* Freno alle richieste a raffica (contatori di Cloudflare, vedi wrangler.jsonc → ratelimits) */
/* Con IPv6 ogni connessione ha miliardi di indirizzi e basterebbe cambiarne uno a ogni tentativo: contiamo la rete intera (i primi 4 gruppi) */
function reteDi(ip) {
  if (!ip.includes(":")) return ip;
  const [a, b = ""] = ip.toLowerCase().split("::"), x = a ? a.split(":") : [], y = b ? b.split(":") : [];
  const g = ip.includes("::") ? [...x, ...Array(Math.max(0, 8 - x.length - y.length)).fill("0"), ...y] : x;
  return g.slice(0, 4).map((z) => z.replace(/^0+(?=.)/, "")).join(":") + "::";
}
async function troppe(freno, chiave) {
  try { return !!freno && !(await freno.limit({ key: chiave })).success; } catch { return false; }
}

async function tg(env, text, chatId) {
  let d = {};
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId || CONFIG.CHAT_ID, text, disable_web_page_preview: true })
    });
    d = await r.json().catch(() => ({}));
  } catch (e) { d = { ok: false, description: "rete: " + e.message }; }
  // nel registro solo la prima riga (es. "🍣 NUOVA PRENOTAZIONE – Yugo"), mai i dati del cliente
  await registra(env, String(text).split("\n")[0].slice(0, 60), d.ok === true, d.ok ? "" : (d.description || "risposta vuota"));
  return d.ok === true;
}
async function registra(env, tipo, ok, errore) {
  try {
    await init(env);
    await env.DB.prepare("INSERT INTO log_avvisi (quando, tipo, ok, errore) VALUES (?, ?, ?, ?)").bind(adessoISO(), tipo, ok ? 1 : 0, String(errore || "").slice(0, 200)).run();
    await env.DB.prepare("DELETE FROM log_avvisi WHERE id <= (SELECT MAX(id) - 200 FROM log_avvisi)").run();
  } catch { /* il registro non deve mai bloccare un avviso */ }
}
/* Controllo tecnico: il bot vede il gruppo? Ultimi avvisi riusciti o falliti (nessun dato personale) */
async function diagnosi(env, body) {
  await init(env);
  const dentro = body && body.token ? !!(await gestVerifica(env, body)) : false;
  const chiama = (m, p) => fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/${m}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p || {}) }).then((r) => r.json()).catch((e) => ({ ok: false, description: e.message }));
  const [me, chat] = await Promise.all([chiama("getMe"), chiama("getChat", { chat_id: CONFIG.CHAT_ID })]);
  if (!dentro) return { ok: true, bot: me.ok ? "ok" : "errore", gruppo: chat.ok ? "ok" : "errore" };
  const log = await env.DB.prepare("SELECT quando, tipo, ok, errore FROM log_avvisi ORDER BY id DESC LIMIT 20").all();
  return {
    ok: true, tokenPresente: !!env.TELEGRAM_TOKEN,
    bot: me.ok ? "ok" : me.description, gruppo: chat.ok ? `ok (${chat.result.type})` : chat.description,
    ultimi: (log.results || []).map((r) => ({ quando: oraRoma(r.quando).it, tipo: r.tipo, ok: !!r.ok, errore: r.errore || undefined }))
  };
}

async function utente(env, idToken) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${CONFIG.FIREBASE_API_KEY}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken: String(idToken || "") })
  });
  const d = await r.json().catch(() => ({}));
  const u = d.users && d.users[0];
  return u ? { uid: u.localId, email: u.email, verificato: !!u.emailVerified } : null;
}

/* Parola segreta del webhook: ricavata dal token, così non serve inserirla a mano */
async function segreto(env) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("yugo:" + env.TELEGRAM_TOKEN));
  return [...new Uint8Array(h)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}

class Errore extends Error { constructor(msg, status = 400, altro) { super(msg); this.status = status; this.altro = altro; } }

/* ---------------- difese contro scherzi e raffiche ---------------- */
const RAFFICA = 20;   // richieste di ospiti in 10 minuti, tutti insieme: molte più di una serata piena
const cifreTel = (t) => String(t || "").replace(/\D/g, "").replace(/^0039|^39(?=3\d{8,9}$)/, "");
const segnaRichiesta = (env, chiave) => env.DB.prepare("INSERT INTO ospiti_log (ip, quando) VALUES (?, ?)").bind(chiave || "?", Date.now()).run();
/* Quante volte la stessa persona ha già chiesto la stessa cosa: oltre il limite si ferma */
async function limite(env, chiave, max, ore) {
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM ospiti_log WHERE ip = ? AND quando > ?").bind(chiave, Date.now() - ore * 3600e3).first();
  if (n && n.n >= max) throw new Errore("Hai già inviato diverse richieste: per altre chiama il ristorante.", 429);
}
/* Numeri e account che il ristorante ha bloccato con /blocca */
async function controllaBlocco(env, u, telefono) {
  const r = await env.DB.prepare("SELECT 1 AS si FROM bloccati WHERE chi IN (?1, ?2)").bind(u.uid, "tel:" + cifreTel(telefono)).first();
  if (r) throw new Errore("Non possiamo accettare questa richiesta dal sito: chiama il ristorante.", 403);
}
/* Avviso nel gruppo quando succede qualcosa di strano: al massimo uno all'ora per tipo */
async function allarme(env, nome, testo) {
  const ora = Date.now();
  const r = await env.DB.prepare("INSERT INTO chiavi (nome, valore) VALUES (?3, ?1) ON CONFLICT(nome) DO UPDATE SET valore = ?1 WHERE CAST(valore AS INTEGER) < ?2").bind(String(ora), ora - 3600e3, "allarme_" + nome).run().catch(() => null);
  if (r && r.meta && r.meta.changes === 1) await tg(env, testo).catch(() => {});
}

/* Chi ordina o prenota: con l'account se c'è, altrimenti come ospite riconosciuto dal numero di telefono
   (così anche gli sconti "primo ordine" e la carta fedeltà funzionano senza registrarsi) */
async function utenteOOspite(env, body, ip) {
  if (body.idToken) {
    const u = await utente(env, body.idToken);
    if (u && u.verificato) return u;
  }
  const cifre = cifreTel(body.telefono);
  if (cifre.length < 8 || cifre.length > 13) throw new Errore("Serve un numero di telefono valido: ti chiamiamo se c'è un problema.");
  await init(env);
  const ora = Date.now();
  await env.DB.prepare("DELETE FROM ospiti_log WHERE quando < ?").bind(ora - 24 * 3600e3).run();
  const n = await env.DB.prepare("SELECT SUM(ip = ?1 AND quando > ?2) AS n, SUM(quando > ?3 AND ip NOT LIKE '%|%') AS tutti FROM ospiti_log").bind(ip || "?", ora - 6 * 3600e3, ora - 10 * 60e3).first();
  if (n && n.n >= 6) throw new Errore("Hai già inviato diverse richieste: per altre chiama il ristorante.", 429);
  if (n && n.tutti >= RAFFICA) {   // tante richieste da tanti posti insieme: per qualche minuto passa solo chi ha un account
    await allarme(env, "raffica", `🚨 Troppe richieste insieme dal sito (più di ${RAFFICA} in 10 minuti): potrebbero essere finte.\nPer qualche minuto può ordinare e prenotare solo chi ha un account. Controllate gli ultimi messaggi prima di preparare.\n\n🚨 网站在 10 分钟内收到超过 ${RAFFICA} 个请求，可能是假的。\n接下来几分钟只有注册用户可以下单和预订。准备之前请先核对最近的消息。`);
    throw new Errore("In questo momento riceviamo troppe richieste: accedi con il tuo account oppure chiama il ristorante.", 429);
  }
  return { uid: "tel:" + cifre, email: "", verificato: true, ospite: true };
}

/* ---------------- prenotazioni ---------------- */
function testoPrenotazione(b, email, tipo) {
  const no = tipo === "annullata";
  const [y, m, d] = b.data.split("-").map(Number);
  const g = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const ora = oraRoma();
  const it = [
    no ? "❌ PRENOTAZIONE ANNULLATA – Yugo" : "🍣 NUOVA PRENOTAZIONE – Yugo", "",
    `👤 ${b.nome}`, `👥 ${b.persone} ${b.persone === 1 ? "persona" : "persone"}`,
    `📅 ${GIORNI[g]} ${d} ${MESI[m - 1]}`, `🕗 Arrivo previsto: ${b.ora}`,
    b.telefono ? `📞 ${b.telefono}` : null, email ? `✉️ ${email}` : "👤 Prenotazione senza account", b.note ? `📝 ${b.note}` : null, "",
    no ? `⏱ Annullata il ${ora.it}` : `⏱ Richiesta fatta il ${ora.it}`
  ];
  const zh = [
    no ? "❌ 预订已取消 – Yugo" : "🍣 新预订 – Yugo", "",
    `👤 姓名：${b.nome}`, `👥 人数：${b.persone}人`,
    `📅 日期：${m}月${d}日 ${ZH_GIORNI[g]}`, `🕗 预计到达：${b.ora}`,
    b.telefono ? `📞 电话：${b.telefono}` : null, email ? `✉️ 邮箱：${email}` : "👤 未注册账号", b.note ? `📝 备注：${b.note}` : null, "",
    no ? `⏱ 取消时间：${ora.zh}` : `⏱ 提交时间：${ora.zh}`
  ];
  return [...it, "", "— — — — — — —", "", ...zh].filter((r) => r !== null).join("\n");
}

/* Avviso nel gruppo quando dal Gestore si annulla o si cambia l'orario */
function testoModifica(r, ordine, nuovaOra) {
  const n = ordine ? `ORDINE n. ${r.id}` : "PRENOTAZIONE";
  const giorno = r.data ? (() => { const [y, m, d] = r.data.split("-").map(Number); const g = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); return { it: `${GIORNI[g]} ${d} ${MESI[m - 1]}`, zh: `${m}月${d}日 ${ZH_GIORNI[g]}` }; })() : null;
  const ora = oraRoma();
  const it = [
    nuovaOra ? `🔁 ${n}: ORARIO CAMBIATO – Yugo` : `❌ ${n} ${ordine ? "ANNULLATO" : "ANNULLATA"} DAL RISTORANTE – Yugo`, "",
    r.nome ? `👤 ${r.nome}${r.persone ? ` · 👥 ${r.persone} ${r.persone === 1 ? "persona" : "persone"}` : ""}` : null,
    giorno ? `📅 ${giorno.it}` : null,
    nuovaOra ? `🕗 ${r.ora} → ${nuovaOra}` : r.ora ? `🕗 ${r.ora}` : null,
    r.telefono ? `📞 ${r.telefono}` : null, "",
    `⏱ Dal Gestore il ${ora.it} · il cliente riceve la notifica`
  ];
  const zh = [
    nuovaOra ? `🔁 ${ordine ? `外卖订单 ${r.id}` : "预订"}：时间已更改` : `❌ ${ordine ? `外卖订单 ${r.id} ` : "预订"}已被餐厅取消`, "",
    r.nome ? `👤 ${r.nome}${r.persone ? ` · 👥 ${r.persone}人` : ""}` : null,
    giorno ? `📅 ${giorno.zh}` : null,
    nuovaOra ? `🕗 ${r.ora} → ${nuovaOra}` : r.ora ? `🕗 ${r.ora}` : null,
    r.telefono ? `📞 ${r.telefono}` : null, "",
    `⏱ ${ora.zh}（管理页面操作，已通知客人）`
  ];
  return [...it, "", "— — — — — — —", "", ...zh].filter((x) => x !== null).join("\n");
}

async function prenotazione(env, body, ip) {
  let u;
  if (body.tipo === "annullata") {
    u = await utente(env, body.idToken);
    if (!u || !u.verificato) throw new Errore("Utente non autorizzato", 401);
  } else u = await utenteOOspite(env, body, ip);
  const b = {
    nome: pulisci(body.nome, 80), persone: Math.max(1, Math.min(60, parseInt(body.persone, 10) || 0)),
    data: /^\d{4}-\d{2}-\d{2}$/.test(body.data) ? body.data : null, ora: /^\d{2}:\d{2}$/.test(body.ora) ? body.ora : null,
    telefono: pulisci(body.telefono, 30), note: pulisci(body.note, 300)
  };
  if (!b.nome || !b.data || !b.ora) throw new Errore("Mancano nome, giorno o ora");
  const annulla = body.tipo === "annullata", doc = pulisci(body.id, 60);
  await init(env);
  let numero = null;
  if (annulla) {
    const r = doc ? await env.DB.prepare("SELECT * FROM prenot WHERE doc = ? AND uid = ?").bind(doc, u.uid).first() : null;
    if (r) {
      const x = await env.DB.prepare("UPDATE prenot SET stato = 'annullata' WHERE id = ? AND stato NOT LIKE 'annullata%'").bind(r.id).run();
      if (!(x.meta && x.meta.changes)) return { ok: true, numero: r.id };   // era già annullata: niente secondo messaggio
      await locandinaTogli(env, "prenot", r.id).catch(() => {});
      Object.assign(b, { nome: r.nome, persone: r.persone, data: r.data, ora: r.ora, telefono: r.telefono || "", note: r.note || "" });   // al ristorante arrivano i dati veri
    } else { await limite(env, "ann|" + u.uid, 3, 24); await segnaRichiesta(env, "ann|" + u.uid); }
  } else {
    const [y, m, d] = b.data.split("-").map(Number), tra = giorniDaOggi(b.data), min = minuti(b.ora);
    if (new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10) !== b.data || !(tra >= 0 && tra <= (RIST.giorniPrenotabili || 92) + 1)) throw new Errore("Scegli un giorno da oggi fino a 3 mesi dopo.");
    if (chiusoIl(b.data)) throw new Errore(CHIUSI_EXTRA.includes(b.data) ? "Quel giorno siamo chiusi. Scegli un altro giorno." : "Il martedì siamo chiusi. Scegli un altro giorno.");
    if (!(RIST.servizi || []).some((x) => min >= minuti(x.da) && min <= minuti(x.a)) || (!tra && min < minutiRoma())) throw new Errore("Orario non disponibile: scegli un altro orario.");
    if (b.persone > (RIST.maxPersone || 12)) throw new Errore("Per gruppi così grandi chiama il ristorante.");
    await controllaBlocco(env, u, b.telefono);
    // stessa prenotazione mandata due volte (doppio tocco, connessione che salta): vale la prima
    const doppia = await env.DB.prepare("SELECT id FROM prenot WHERE uid = ? AND data = ? AND ora = ? AND persone = ? AND stato = 'confermata' AND creato > ?")
      .bind(u.uid, b.data, b.ora, b.persone, new Date(Date.now() - 10 * 60e3).toISOString()).first();
    if (doppia) { if (doc) await env.DB.prepare("UPDATE prenot SET doc = ? WHERE id = ?").bind(doc, doppia.id).run(); return { ok: true, numero: doppia.id }; }
    await limite(env, "pren|" + u.uid, 6, 12); await segnaRichiesta(env, "pren|" + u.uid);
    if (u.ospite) await segnaRichiesta(env, ip);
    const ins = await env.DB.prepare("INSERT INTO prenot (doc, uid, email, nome, telefono, data, ora, persone, creato, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(doc || null, u.uid, u.email, b.nome, b.telefono, b.data, b.ora, b.persone, adessoISO(), b.note).run();
    numero = ins.meta && ins.meta.last_row_id;
  }
  let testo = testoPrenotazione(b, u.email, annulla ? "annullata" : "nuova");
  if (numero) testo += `\n\n🔁 Per annullarla / 取消：/annulla P${numero}`;
  if (!(await tg(env, testo))) {
    if (numero) await env.DB.prepare("DELETE FROM prenot WHERE id = ?").bind(numero).run();   // se il cliente riprova deve partire di nuovo, non sembrare un doppione
    throw new Errore("Telegram non ha accettato il messaggio", 502);
  }
  if (!annulla) await locandinaSegna(env, "prenot", numero, postoDi(body.da), b.persone).catch(() => {});
  return { ok: true, numero };
}


/* ---------------- ordini da casa ---------------- */
const MAX_KM = 12.5; // oltre 12,5 km in auto non consegniamo
const COSTI_CONSEGNA = [[2.5, 1], [4, 2.5], [8, 3.5], [12.5, 5]]; // fino a … km → € (il ristorante sceglie guardando Google Maps)
// Oltre 6 km niente consegne dalle 19 alle 21 (ora più piena: andata e ritorno = 1 ora). Uguale in config.js → ordini.lontano
const LONTANO_KM = 6, LONTANO_NO_ORE = [["19:00", "21:00"]];
const GIORNI_CHIUSI = RIST.giorniChiusi || [2]; // martedì chiuso
const APERTI_EXTRA = RIST.apertiExtra || [], CHIUSI_EXTRA = RIST.chiusiExtra || [];   // eccezioni di una sola volta: si scrivono solo in config.js
const chiusoIl = (g) => CHIUSI_EXTRA.includes(g) ? true : APERTI_EXTRA.includes(g) ? false : GIORNI_CHIUSI.includes(new Date(g + "T12:00:00Z").getUTCDay());
const FASCE = [["12:00", "14:30"], ["19:00", "22:00"]]; // orari di consegna/ritiro; dopo le 14:30 e le 22:00 niente ordini
const FASCE_CONSEGNA = [["12:30", "15:00"], ["19:30", "22:45"]]; // ora italiana, estremi inclusi
const MINIMO = 20;
const CONSEGNA_SOSPESA = false; // metti true per sospendere le consegne a domicilio
const CONSEGNA_SOSPESA_GIORNI = (RIST.ordini && RIST.ordini.consegnaSospesaGiorni) || []; // giorni singoli senza consegne: si scrivono solo in config.js
const CONSEGNA_SOLO_PRANZO = (RIST.ordini && RIST.ordini.consegnaSoloPranzo) || []; // giorni con le consegne solo a pranzo (la sera ritiro e tavoli): solo in config.js
const GIORNI_AVANTI = 5; // ordini da oggi fino a 5 giorni dopo
/* Promo di novembre: buono di benvenuto 20% a chi si registra (una volta, SOLO al ristorante),
   10% sul primo ordine da casa, consegna o ritiro (una volta). Il 10% social si mostra alla cassa. */
const PROMO_SCONTI = { dal: "2026-11-11", al: "2026-11-22", benvenuto: 20, primoOrdine: 10, online: 10 };
/* Decisione del capo (5/11, aggiornata 6/11): bibita offerta a chi ci segue sui social, 10% solo sul PRIMO ordine dal sito.
   Il buono di benvenuto 20% (solo al ristorante) è pronto ma spento: metti true per attivarlo più avanti. */
const BENVENUTO_ATTIVO = false;
/* ---------------- Carta fedeltà (dal 23/12/2026) ----------------
   Prende il posto dei regali a chi ci segue: la legge 34/2026 non permette premi in cambio di like e follow, premiare chi ordina sì.
   I numeri stanno in config.js → carta. Ogni ordine dal sito con almeno 20 € di piatti = 1 timbro; 3 timbri = una bibita nell'ordine dopo;
   6 timbri = 10 € in meno su un ordine da almeno 30 €, poi si ricomincia. I premi si applicano da soli.
   Di chi è la carta: del telefono (codice segreto salvato nel sito), dell'account oppure del numero scritto nell'ordine.
   Chi scrive il numero di un altro fa prendere il timbro a lui, ma non vede e non usa i suoi premi. */
const CARTA = RIST.carta || null;
const primoNome = (s) => String(s || "").trim().split(/\s+/)[0].normalize("NFD").replace(/[^A-Za-z]/g, "").toLowerCase();
const cartaChiave = (codice) => (/^[a-f0-9]{48}$/.test(String(codice || "")) ? String(codice) : "");
async function cartaDi(env, u, codice, nome) {   // → { chiave, …, mia } oppure { chiave, nuova } se non c'è ancora
  const cod = cartaChiave(codice), leggi = (dove, x) => env.DB.prepare(`SELECT * FROM carta WHERE ${dove} = ?`).bind(x).first();
  const delTelefono = cod ? await leggi("codice", cod) : null;
  if (!u) return delTelefono ? { ...delTelefono, mia: true } : null;
  if (u.ospite) {
    if (delTelefono) return { ...delTelefono, mia: true };
    const c = await leggi("chiave", u.uid);
    return c ? { ...c, mia: false, nomeOk: !!c.nome && c.nome === primoNome(nome) } : { chiave: u.uid, nuova: true, mia: true, timbri: 0, bibite: 0, sconti: 0 };
  }
  // con l'account: i timbri presi prima da ospite su questo telefono passano nella carta dell'account
  let c = await leggi("chiave", u.uid);
  if (delTelefono && delTelefono.chiave !== u.uid && delTelefono.chiave.startsWith("tel:")) {
    const via = await env.DB.prepare("DELETE FROM carta WHERE chiave = ? AND codice = ?").bind(delTelefono.chiave, cod).run();
    if (via.meta && via.meta.changes === 1) {
      if (!c) await env.DB.prepare("INSERT INTO carta (chiave, codice, nome, timbri, bibite, sconti, totale, creato, aggiornato) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(u.uid, cod, delTelefono.nome, delTelefono.timbri, delTelefono.bibite, delTelefono.sconti, delTelefono.totale, delTelefono.creato, adessoISO()).run();
      else { const t = c.timbri + delTelefono.timbri, giri = Math.floor(t / CARTA.timbri);
        await env.DB.prepare("UPDATE carta SET timbri = ?, bibite = bibite + ?, sconti = sconti + ?, totale = totale + ?, aggiornato = ? WHERE chiave = ?")
          .bind(t % CARTA.timbri, delTelefono.bibite, delTelefono.sconti + giri, delTelefono.totale, adessoISO(), u.uid).run(); }
      c = await leggi("chiave", u.uid);
    }
  }
  return c ? { ...c, mia: true } : { chiave: u.uid, nuova: true, mia: true, timbri: 0, bibite: 0, sconti: 0 };
}
/* Quello che può vedere il cliente. Il codice segreto si dà solo a chi ha già dimostrato che la carta è sua */
const cartaVista = (c) => (c && !c.nuova && c.mia ? { codice: c.codice, timbri: c.timbri, bibite: c.bibite, sconti: c.sconti } : null);
/* Pagine di pagamento lasciate aperte con dentro un premio di questa carta: si chiudono, così lo stesso premio non vale due volte */
async function cartaLibera(env, chiave) {
  const l = (await env.DB.prepare("SELECT id FROM ordini_attesa WHERE stato IN ('attesa', 'pagato') AND creato > ? AND json_extract(dati, '$.carta.chiave') = ? AND (json_extract(dati, '$.carta.usaSconto') = 1 OR json_extract(dati, '$.carta.usaBibita') = 1)")
    .bind(Date.now() - 864e5, chiave).all()).results || [];
  let ok = true;
  for (const r of l) { const e = await lasciaPagamento(env, { id: r.id }).catch(() => null); if (!e || !["scaduto", "pagato"].includes(e.stato)) ok = false; }
  return { ok, aperte: l.length };
}
async function cartaStato(env, body) {
  await init(env);
  if (!CARTA) return { ok: true, carta: null };
  const u = body.idToken ? await utente(env, body.idToken) : null;
  if (!u && !cartaChiave(body.carta)) return { ok: true, carta: null };
  return { ok: true, carta: cartaVista(await cartaDi(env, u && u.verificato ? u : null, body.carta)) };
}
/* Un ordine è diventato vero: usa i premi e mette il timbro. Restituisce cosa è cambiato, che si salva nell'ordine per poterlo disfare */
async function cartaTimbra(env, k, numero) {
  const ora = adessoISO(), fatto = { k: k.chiave };
  if (k.usaBibita) fatto.ub = 1;
  if (k.usaSconto) fatto.us = 1;
  if (k.timbro) {
    await env.DB.prepare("INSERT INTO carta (chiave, codice, nome, timbri, bibite, sconti, totale, creato, aggiornato) VALUES (?1, ?2, ?3, 0, 0, 0, 0, ?4, ?4) ON CONFLICT(chiave) DO NOTHING").bind(k.chiave, randomToken(), primoNome(k.nome) || null, ora).run();
    const r = await env.DB.prepare(`UPDATE carta SET bibite = bibite + (timbri + 1 = ${CARTA.bibitaA}), sconti = sconti + (timbri + 1 = ${CARTA.timbri}), timbri = (timbri + 1) % ${CARTA.timbri}, totale = totale + 1, aggiornato = ?2 WHERE chiave = ?1 RETURNING *`).bind(k.chiave, ora).first();
    fatto.t = 1; if (r.timbri === CARTA.bibitaA) fatto.gb = 1; if (r.timbri === 0) fatto.gs = 1;
    await env.DB.prepare("UPDATE ordini SET carta = ? WHERE id = ?").bind(JSON.stringify(fatto), numero).run();
    return { timbro: true, nuovaBibita: !!fatto.gb, nuovoSconto: !!fatto.gs, carta: cartaVista({ ...r, mia: k.mia }) };
  }
  if (fatto.ub || fatto.us) await env.DB.prepare("UPDATE ordini SET carta = ? WHERE id = ?").bind(JSON.stringify(fatto), numero).run();
  const c = await env.DB.prepare("SELECT * FROM carta WHERE chiave = ?").bind(k.chiave).first();
  return { timbro: false, carta: c ? cartaVista({ ...c, mia: k.mia }) : null };
}
/* Si toglie il premio dalla carta prima di salvare l'ordine: se due ordini arrivano insieme, il premio vale una volta sola */
async function cartaUsa(env, k) {
  if (!k || (!k.usaBibita && !k.usaSconto)) return true;
  const r = await env.DB.prepare("UPDATE carta SET bibite = bibite - ?2, sconti = sconti - ?3 WHERE chiave = ?1 AND bibite >= ?2 AND sconti >= ?3").bind(k.chiave, k.usaBibita ? 1 : 0, k.usaSconto ? 1 : 0).run();
  return !!(r.meta && r.meta.changes === 1);
}
const cartaRidai = (env, k) => env.DB.prepare("UPDATE carta SET bibite = bibite + ?2, sconti = sconti + ?3 WHERE chiave = ?1").bind(k.chiave, k.usaBibita ? 1 : 0, k.usaSconto ? 1 : 0).run();
/* Ordine annullato: i premi usati tornano, il timbro (e il premio che aveva sbloccato, se non è già stato speso) si toglie */
async function cartaDisfa(env, testo) {
  let f; try { f = JSON.parse(testo || ""); } catch { return; }
  if (!f || !f.k || !CARTA) return;
  const c = await env.DB.prepare("SELECT * FROM carta WHERE chiave = ?").bind(f.k).first(); if (!c) return;
  let { timbri, bibite, sconti } = c; bibite += f.ub || 0; sconti += f.us || 0;
  if (f.t) {
    if (timbri === CARTA.bibitaA && bibite > 0) bibite--;
    if (timbri > 0) timbri--; else if (sconti > 0) { sconti--; timbri = CARTA.timbri - 1; }
  }
  await env.DB.prepare("UPDATE carta SET timbri = ?, bibite = ?, sconti = ?, totale = MAX(0, totale - ?), aggiornato = ? WHERE chiave = ?").bind(timbri, bibite, sconti, f.t || 0, adessoISO(), f.k).run();
}
const scontoTxt = (s) => (s.perc ? ` ${s.perc}%` : "");
const oggiRomaISO = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date());
const promoScontiAttiva = () => { const g = oggiRomaISO(); return g >= PROMO_SCONTI.dal && g <= PROMO_SCONTI.al; };
/* "Seguici e ricevi un regalo": un profilo = 1 bibita, Instagram + TikTok = 2 bibite. Ogni nome utente vale una volta sola.
   uid: "segui|instagram:nome|tiktok:nome|" (vecchio formato "segui:pf:nome" ancora letto). */
const PREMI_SEGUI = ["Una bibita piccola in omaggio", "2 bibite piccole in omaggio"];
const profiliSegui = (uid) => { const u = String(uid || "");
  if (u.startsWith("segui|")) return u.split("|").filter((x) => x.includes(":")).map((x) => { const [pf, us] = x.split(":"); return { pf, us }; });
  const [, pf, us] = u.split(":"); return us ? [{ pf, us }] : []; };
const testoProfili = (pr) => pr.map((x) => `@${x.us} su ${x.pf === "tiktok" ? "TikTok" : "Instagram"}`).join(" e ");
const PROMO_CHIUSA = "Questa promozione è finita: adesso ogni ordine dal sito vale un timbro della carta fedeltà.";
async function segui(env, body) {
  if (CARTA) throw new Errore(PROMO_CHIUSA, 410);   // i regali già presi restano validi: si controllano dal Gestore → Coupon
  await init(env);
  const pulisci = (x) => String(x || "").trim().replace(/^@+/, "").toLowerCase();
  const pr = [];
  for (const pf of ["instagram", "tiktok"]) {
    const us = pulisci(body[pf]); if (!us) continue;
    if (!/^[a-z0-9._]{2,30}$/.test(us)) throw new Errore(`Nome utente ${pf === "tiktok" ? "TikTok" : "Instagram"} non valido`, 400);
    const gia = await env.DB.prepare("SELECT codice FROM coupon WHERE tipo = 'segui' AND (instr(uid, ?) > 0 OR uid = ?)").bind(`|${pf}:${us}|`, `segui:${pf}:${us}`).first();
    if (gia) throw new Errore(`@${us} ha già ricevuto il regalo: non valido.`, 409);
    pr.push({ pf, us });
  }
  if (!pr.length) throw new Errore("Scrivi almeno un nome utente, per esempio @mario.rossi", 400);
  const premio = PREMI_SEGUI[pr.length - 1];
  const chi = "segui|" + pr.map((x) => `${x.pf}:${x.us}`).join("|") + "|";
  const codice = await codiceCouponNuovo(env);
  await env.DB.prepare("INSERT INTO coupon (codice, promoter_id, livello, creato, tipo, premio, uid) VALUES (?, 0, 0, ?, 'segui', ?, ?)")
    .bind(codice, adessoISO(), premio, chi).run();
  return { ok: true, codice, premio, bibite: pr.length, stato: "valido" };
}
async function codiceCouponNuovo(env) {
  for (let i = 0; i < 30; i++) {
    const c = String(100000 + Math.floor(Math.random() * 900000));
    if (!(await env.DB.prepare(`SELECT 1 FROM coupon WHERE codice = ?`).bind(c).first())) return c;
  }
  throw new Errore("Riprova tra un attimo.", 503);
}
/* Ordine annullato dal ristorante: lo sconto torna disponibile al cliente */
async function ridaiSconto(env, id) {
  await locandinaTogli(env, "ordini", id).catch(() => {});
  const o = await env.DB.prepare(`SELECT uid, sconto, carta FROM ordini WHERE id = ?`).bind(id).first();
  if (!o) return;
  if (o.carta) { await cartaDisfa(env, o.carta); await env.DB.prepare("UPDATE ordini SET carta = NULL WHERE id = ?").bind(id).run(); }
  await env.DB.prepare(`DELETE FROM primo_ordine WHERE uid = ? AND ordine = ?`).bind(o.uid, id).run();
  if (/benvenuto/.test(o.sconto || "")) await env.DB.prepare(`UPDATE coupon SET stato = 'valido', usato = NULL WHERE uid = ? AND tipo = 'benvenuto'`).bind(o.uid).run();
  await env.DB.prepare(`DELETE FROM collab_uso WHERE ordine = ?`).bind(id).run().catch(() => {});   // codice creatore: l'ordine annullato non conta
}
async function giaOrdinato(env, uid) {
  if (await env.DB.prepare(`SELECT 1 FROM primo_ordine WHERE uid = ?`).bind(uid).first()) return true;
  return !!(await env.DB.prepare(`SELECT 1 FROM ordini WHERE uid = ? AND COALESCE(stato, '') NOT LIKE 'annullat%' LIMIT 1`).bind(uid).first());
}
/* Lo stato degli sconti per il cliente; crea il codice di benvenuto la prima volta (solo account confermati, durante la promo) */
async function scontiMe(env, body) {
  const u = await utente(env, body.idToken);
  if (!u) throw new Errore("Accedi per vedere i tuoi sconti.", 401);
  const attiva = promoScontiAttiva();
  let b = await env.DB.prepare(`SELECT codice, stato, usato, creato FROM coupon WHERE uid = ? AND tipo = 'benvenuto'`).bind(u.uid).first();
  if (!b && attiva && BENVENUTO_ATTIVO && u.verificato) {
    const codice = await codiceCouponNuovo(env);
    await env.DB.prepare(`INSERT INTO coupon (codice, promoter_id, livello, creato, tipo, premio, uid) VALUES (?, 0, 0, ?, 'benvenuto', ?, ?)`)
      .bind(codice, adessoISO(), `Sconto di benvenuto ${PROMO_SCONTI.benvenuto}%`, u.uid).run();
    b = { codice, stato: "valido", usato: null, creato: adessoISO() };
  }
  const primoFatto = await giaOrdinato(env, u.uid);
  return { ok: true, attiva, dal: PROMO_SCONTI.dal, al: PROMO_SCONTI.al, percBenvenuto: PROMO_SCONTI.benvenuto, percPrimo: PROMO_SCONTI.primoOrdine,
    verificato: u.verificato, benvenuto: b, primoFatto,
    online: attiva && !primoFatto ? PROMO_SCONTI.online : 0, // 10% solo sul primo ordine dal sito
    prossimoTipo: attiva && !primoFatto ? "primo" : "", prossimo: attiva && !primoFatto ? PROMO_SCONTI.online : 0 };
}
const eur = (n) => "€ " + n.toFixed(2).replace(".", ",");
const minuti = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
function minutiRoma(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit", hour12: false })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return (+p.hour % 24) * 60 + +p.minute;
}

/* ---------------- visite al sito e pulizia dei dati ---------------- */
/* ---------------- Locandine con il QR ----------------
   yugosestri.com/qui apre la Home, /qui/7 è la locandina numero 7, /google porta alla recensione su Google Maps, /voto apre il voto al sito.
   Si contano le scansioni (per giorno e per numero) e gli ordini e i tavoli fatti nella stessa visita. Niente nomi, IP o cookie. */
const postoDi = (x) => (/^[a-z0-9]{1,12}$/i.test(String(x ?? "")) ? String(x).toLowerCase().replace(/^0+(?=\d)/, "") : "");
async function contaLocandina(env, posto, tipo, n = 1, euro = 0, giorno = "") {
  await init(env);
  await env.DB.prepare("INSERT INTO locandine (giorno, posto, tipo, n, euro) VALUES (?1, ?2, ?3, MAX(0, ?4), MAX(0, ?5)) ON CONFLICT (giorno, posto, tipo) DO UPDATE SET n = MAX(0, n + ?4), euro = MAX(0, euro + ?5)")
    .bind(giorno || giornoOraRoma().giorno, posto, tipo, n, euro).run();
}
/* Un ordine o un tavolo arrivato da una locandina: si segna solo quando è andato a buon fine */
async function locandinaSegna(env, tabella, id, da, valore) {
  if (!da || !id) return;
  await env.DB.prepare(`UPDATE ${tabella === "ordini" ? "ordini" : "prenot"} SET da = ? WHERE id = ?`).bind(da, id).run();
  if (tabella === "ordini") await contaLocandina(env, da, "ordine", 1, valore);
  else { await contaLocandina(env, da, "tavolo"); await contaLocandina(env, da, "persone", valore); }
}
/* Annullato: non conta più tra i risultati (una volta sola, perché il segno si toglie) */
async function locandinaTogli(env, tabella, id) {
  const ord = tabella === "ordini", r = await env.DB.prepare(`SELECT da, creato, ${ord ? "totale" : "persone"} AS v FROM ${ord ? "ordini" : "prenot"} WHERE id = ?`).bind(id).first();
  if (!r || !r.da) return;
  await env.DB.prepare(`UPDATE ${ord ? "ordini" : "prenot"} SET da = NULL WHERE id = ?`).bind(id).run();
  const g = giornoOraRoma(new Date(r.creato)).giorno;
  if (ord) await contaLocandina(env, r.da, "ordine", -1, -(Number(r.v) || 0), g);
  else { await contaLocandina(env, r.da, "tavolo", -1, 0, g); await contaLocandina(env, r.da, "persone", -(Number(r.v) || 0), 0, g); }
}
async function statLocandine(env) {
  const da30 = giornoOraRoma(new Date(Date.now() - 29 * 864e5)).giorno;
  const [tot, mese, nomi, inizio] = await Promise.all([
    env.DB.prepare("SELECT posto, tipo, SUM(n) AS n, SUM(euro) AS euro FROM locandine GROUP BY posto, tipo").all(),
    env.DB.prepare("SELECT tipo, SUM(n) AS n, SUM(euro) AS euro FROM locandine WHERE giorno >= ? GROUP BY tipo").bind(da30).all(),
    env.DB.prepare("SELECT posto, nome FROM locandine_posti").all(),
    env.DB.prepare("SELECT MIN(giorno) AS g FROM locandine").first()
  ]);
  return { tot: tot.results || [], mese: mese.results || [], nomi: Object.fromEntries((nomi.results || []).map((x) => [x.posto, x.nome])), dal: (inizio && inizio.g) || null };
}
const GIORNI_VISITE = 30; // i conteggi delle visite si tengono 30 giorni
const GIORNI_ORDINI = 14; // gli ordini da casa si tengono 14 giorni
function giornoOraRoma(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return { giorno: `${p.year}-${p.month}-${p.day}`, ora: (+p.hour) % 24 };
}
const LINGUE_VISITE = ["it", "en", "fr", "de", "es", "zh", "ja"];
async function visita(env, body, request) {
  const ua = request.headers.get("User-Agent") || "";
  if (!ua || /bot|crawl|spider|preview|headless|lighthouse|facebookexternalhit|whatsapp|telegram/i.test(ua)) return { ok: true };
  await init(env);
  const { giorno, ora } = giornoOraRoma();
  const l = String(body.lingua || "").toLowerCase().slice(0, 2);
  const lingua = LINGUE_VISITE.includes(l) ? l : "altro";
  const anonimo = body.anonimo ? 1 : 0; // 1 = non ha accettato i cookie: non sappiamo se è nuovo o tornato
  const ritorno = !anonimo && body.ritorno ? 1 : 0; // 1 = era già entrato nel sito
  await env.DB.prepare("INSERT INTO visite (giorno, ora, lingua, n, ritorni, anonimi) VALUES (?, ?, ?, 1, ?, ?) ON CONFLICT (giorno, ora, lingua) DO UPDATE SET n = n + 1, ritorni = ritorni + excluded.ritorni, anonimi = anonimi + excluded.anonimi").bind(giorno, ora, lingua, ritorno, anonimo).run();
  return { ok: true };
}
/* Recensione del sito: 5 risposte a tocco (1–5) e/o un commento. Niente nomi né telefoni. */
const DOMANDE_RECENSIONE = ["facile", "trovato", "grafica", "veloce", "consiglio"];
/* Media vera dei voti dati al sito con il mini quiz: in Home si vede solo quando i voti sono almeno 5. Contano tutti, anche quelli bassi */
async function votiSito(env) {
  await init(env);
  const r = await env.DB.prepare("SELECT risposte FROM recensioni WHERE risposte IS NOT NULL AND risposte <> '{}' ORDER BY id DESC LIMIT 1000").all();
  const m = (r.results || []).map((x) => { try { const v = Object.values(JSON.parse(x.risposte)).filter((n) => n >= 1 && n <= 5); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; } catch { return 0; } }).filter(Boolean);
  return { ok: true, voti: m.length, media: m.length >= 5 ? Math.round((m.reduce((a, b) => a + b, 0) / m.length) * 10) / 10 : null };
}
async function recensione(env, body, ip) {
  await init(env);
  const risposte = {};
  for (const k of DOMANDE_RECENSIONE) { const v = parseInt((body.risposte || {})[k], 10); if (v >= 1 && v <= 5) risposte[k] = v; }
  const testo = pulisci(body.testo, 800);
  if (!Object.keys(risposte).length && !testo) throw new Errore("Rispondi ad almeno una domanda o scrivi un commento.");
  const { giorno } = giornoOraRoma();
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("recensione|" + (ip || "?")));
  const chi = [...new Uint8Array(h)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
  const gia = await env.DB.prepare("SELECT id FROM recensioni WHERE giorno = ? AND chi = ?").bind(giorno, chi).first();
  if (gia) return { ok: true, gia: true };
  const l = String(body.lingua || "").toLowerCase().slice(0, 2);
  await env.DB.prepare("INSERT INTO recensioni (creato, giorno, chi, risposte, testo, lingua) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(adessoISO(), giorno, chi, JSON.stringify(risposte), testo, LINGUE_VISITE.includes(l) ? l : "altro").run();
  return { ok: true };
}

async function statVisite(env) {
  const da = giornoOraRoma(new Date(Date.now() - (GIORNI_VISITE - 1) * 864e5)).giorno;
  const daISO = new Date(Date.now() - (GIORNI_VISITE + 1) * 864e5).toISOString();
  const [v, p, o] = await Promise.all([
    env.DB.prepare("SELECT giorno, ora, lingua, n, ritorni, anonimi FROM visite WHERE giorno >= ?").bind(da).all(),
    env.DB.prepare("SELECT creato FROM prenot WHERE creato > ?").bind(daISO).all(),
    env.DB.prepare("SELECT creato FROM ordini WHERE creato > ?").bind(daISO).all()
  ]);
  const giorni = {}, lingue = {};
  const g = (k) => (giorni[k] = giorni[k] || { giorno: k, n: 0, ritorni: 0, anonimi: 0, ore: Array(24).fill(0), oreRit: Array(24).fill(0), oreAnon: Array(24).fill(0), prenot: 0, ordini: 0 });
  for (const r of v.results || []) { const x = g(r.giorno), rit = r.ritorni || 0, an = r.anonimi || 0; x.n += r.n; x.ritorni += rit; x.anonimi += an; x.ore[r.ora] += r.n; x.oreRit[r.ora] += rit; x.oreAnon[r.ora] += an; lingue[r.lingua] = (lingue[r.lingua] || 0) + r.n; }
  for (const r of p.results || []) { const k = giornoOraRoma(new Date(r.creato)).giorno; if (k >= da) g(k).prenot++; }
  for (const r of o.results || []) { const k = giornoOraRoma(new Date(r.creato)).giorno; if (k >= da) g(k).ordini++; }
  return { oggi: giornoOraRoma().giorno, giorni: Object.values(giorni).sort((a, b) => b.giorno.localeCompare(a.giorno)), lingue };
}
/* Aggiorna lo storico giornaliero con i dati ancora presenti (prima che la pulizia li cancelli).
   Ogni colonna si aggiorna solo per i giorni in cui i dati di partenza ci sono ancora tutti: così i giorni vecchi restano congelati. */
async function aggiornaStorico(env) {
  const limV = giornoOraRoma(new Date(Date.now() - (GIORNI_VISITE - 1) * 864e5)).giorno;
  const limO = giornoOraRoma(new Date(Date.now() - (GIORNI_ORDINI - 1) * 864e5)).giorno;
  const [v, o, p] = await Promise.all([
    env.DB.prepare("SELECT giorno, SUM(n) AS n, SUM(ritorni) AS r FROM visite WHERE giorno >= ? GROUP BY giorno").bind(limV).all(),
    env.DB.prepare("SELECT creato, totale, modo, stato, pagato, rimborso FROM ordini").all(),
    env.DB.prepare("SELECT creato, persone, stato, ora FROM prenot").all()
  ]);
  const st = [];
  for (const r of v.results || []) st.push(env.DB.prepare("INSERT INTO storico (giorno, visite, ritorni) VALUES (?, ?, ?) ON CONFLICT(giorno) DO UPDATE SET visite = excluded.visite, ritorni = excluded.ritorni").bind(r.giorno, r.n || 0, r.r || 0));
  const og = {};
  // il giorno più vecchio può essere già stato cancellato a metà dalla pulizia: quello non si riscrive
  const minO = (o.results || []).reduce((m, r) => { const k = giornoOraRoma(new Date(r.creato)).giorno; return !m || k < m ? k : m; }, "");
  for (const r of o.results || []) {
    const k = giornoOraRoma(new Date(r.creato)).giorno; if (k < limO && k === minO) continue;
    const x = (og[k] = og[k] || { n: 0, inc: 0, c: 0, r: 0, a: 0, on: 0, rb: 0, rn: 0 }), pag = Number(r.pagato) || 0;
    if (String(r.stato || "").startsWith("annullat")) { x.a++; if (pag && r.rimborso) { x.rb += pag; x.rn++; } continue; }
    x.n++; x.on += pag; x.inc += Number(r.totale) || 0; if (r.modo === "ritiro") x.r++; else x.c++;
  }
  for (const [k, x] of Object.entries(og)) st.push(env.DB.prepare("INSERT INTO storico (giorno, ordini, incasso, consegne, ritiri, annullati, online, rimb, rimb_n) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(giorno) DO UPDATE SET ordini = excluded.ordini, incasso = excluded.incasso, consegne = excluded.consegne, ritiri = excluded.ritiri, annullati = excluded.annullati, online = excluded.online, rimb = excluded.rimb, rimb_n = excluded.rimb_n").bind(k, x.n, Math.round(x.inc * 100) / 100, x.c, x.r, x.a, Math.round(x.on * 100) / 100, Math.round(x.rb * 100) / 100, x.rn));
  const pg = {};
  for (const r of p.results || []) {
    if (r.stato !== "confermata") continue;
    const k = giornoOraRoma(new Date(r.creato)).giorno, x = (pg[k] = pg[k] || { n: 0, p: 0, pr: 0, ce: 0 }), n = Number(r.persone) || 0;
    x.n++; x.p += n; if (String(r.ora || "") < "17:00") x.pr += n; else x.ce += n;   // pranzo prima delle 17, poi cena
  }
  for (const [k, x] of Object.entries(pg)) st.push(env.DB.prepare("INSERT INTO storico (giorno, prenot, persone, pers_pranzo, pers_cena) VALUES (?, ?, ?, ?, ?) ON CONFLICT(giorno) DO UPDATE SET prenot = excluded.prenot, persone = excluded.persone, pers_pranzo = excluded.pers_pranzo, pers_cena = excluded.pers_cena").bind(k, x.n, x.p, x.pr, x.ce));
  for (let i = 0; i < st.length; i += 50) await env.DB.batch(st.slice(i, i + 50));
}
async function pulizia(env) {
  await init(env);
  await aggiornaStorico(env);   // prima salva i riassunti, poi cancella i dettagli vecchi
  const limV = giornoOraRoma(new Date(Date.now() - (GIORNI_VISITE - 1) * 864e5)).giorno;
  await env.DB.prepare("DELETE FROM visite WHERE giorno < ?").bind(limV).run();
  const limO = new Date(Date.now() - GIORNI_ORDINI * 864e5);
  await env.DB.prepare("DELETE FROM ordini WHERE creato < ? AND (data IS NULL OR data < ?)").bind(limO.toISOString(), giornoOraRoma(limO).giorno).run();
  // dati personali che non servono più: ordini mai pagati (1 giorno), pagati (come gli ordini), prenotazioni (24 mesi), indirizzi IP (2 giorni)
  const ora = Date.now(), fa2 = new Date(ora - 2 * 864e5).toISOString();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM ordini_attesa WHERE stato = 'scaduto' AND creato < ?").bind(ora - 864e5),
    env.DB.prepare("DELETE FROM ordini_attesa WHERE creato < ?").bind(ora - GIORNI_ORDINI * 864e5),
    env.DB.prepare("DELETE FROM prenot WHERE data < ?").bind(giornoOraRoma(new Date(ora - 730 * 864e5)).giorno),
    env.DB.prepare("UPDATE follow SET ip = NULL WHERE ip IS NOT NULL AND creato < ?").bind(fa2),
    env.DB.prepare("DELETE FROM gestore_tent WHERE ultimo < ?").bind(ora - 2 * 864e5),
    env.DB.prepare("DELETE FROM gestore_sblocco WHERE scade < ?").bind(ora),
    env.DB.prepare("DELETE FROM carta WHERE aggiornato < ?").bind(new Date(ora - 365 * 864e5).toISOString()),   // carta ferma da 12 mesi
    env.DB.prepare("DELETE FROM voglia WHERE (si = 1 AND endpoint NOT IN (SELECT endpoint FROM push_sub)) OR (si = 0 AND tolto < ?)").bind(new Date(ora - 365 * 864e5).toISOString()),
    env.DB.prepare("DELETE FROM collab_tent WHERE blocco < ?").bind(ora - 864e5)
  ]);
}
/* Ogni notte: quante persone sono entrate nel sito il giorno prima */
async function riassuntoVisite(env, quando) {
  await init(env);
  const ieri = giornoOraRoma(new Date(quando - 2 * 3600e3)).giorno;
  const s = await statVisite(env);
  const x = s.giorni.find((d) => d.giorno === ieri) || { n: 0, ore: Array(24).fill(0), prenot: 0, ordini: 0 };
  const top = x.ore.reduce((b, n, h) => (n > x.ore[b] ? h : b), 0);
  const [yy, mm, dd] = ieri.split("-").map(Number), dow = new Date(Date.UTC(yy, mm - 1, dd, 12)).getUTCDay();
  await tg(env, [
    `📊 ${GIORNI[dow]} ${dd} ${MESI[mm - 1]}: ${x.n} ${x.n === 1 ? "persona è entrata" : "persone sono entrate"} nel sito`,
    x.n ? `🕗 Ora con più visite: ${top}–${top + 1} (${x.ore[top]})` : null,
    `📅 Prenotazioni: ${x.prenot} · 🛵 Ordini: ${x.ordini}`,
    "",
    `📊 ${mm}月${dd}日 ${ZH_GIORNI[dow]}：网站访客 ${x.n} 人`,
    x.n ? `🕗 访问最多的时段：${top}–${top + 1}点（${x.ore[top]}人）` : null,
    `📅 预订：${x.prenot} · 🛵 外卖：${x.ordini}`
  ].filter((r) => r !== null).join("\n"));
}

/* Prezzi: contano SOLO quelli del menu (config.js). Il telefono del cliente dice quali piatti vuole, non quanto costano:
   così nessuno può mandare un ordine con un prezzo inventato. */
const PIATTI = new Map((RIST.menu || []).filter((c) => !c.soloRistorante).flatMap((c) => c.piatti || []).filter((p) => p.n != null && p.prezzo != null).map((p) => [p.n, p]));
const FAMILY = (RIST.formule || []).map((f, i) => ({ i, nome: f.nome, prezzo: f.prezzo, piatti: parseInt(f.quando, 10) || 0 }));
const nomePiatto = (s) => String(s ?? "").replace(/\*/g, "").replace(/\s{2,}/g, " ").replace(/\s+([,.])/g, "$1").trim().slice(0, 80);
function prezzaRighe(grezze) {
  const voci = (Array.isArray(grezze) ? grezze : []).slice(0, 60).map((r) => ({
    n: r && Number.isInteger(r.n) ? r.n : null, nome: pulisci(r && r.nome, 80), q: Math.max(0, Math.min(20, parseInt(r && r.q, 10) || 0))
  })).filter((r) => r.q > 0 && (r.n != null || r.nome));
  if (!voci.length) throw new Errore("L'ordine è vuoto");
  const vecchio = () => new Errore("Il menu è cambiato: ricarica la pagina e rifai l'ordine.", 409);
  const senzaNumero = voci.filter((r) => r.n == null);   // solo il menu Family (F1…F4) non ha il numero
  const F = senzaNumero.length === 1 ? FAMILY.find((f) => f.nome === senzaNumero[0].nome) : null;
  if (senzaNumero.length && !F) throw vecchio();
  const piatti = voci.filter((r) => r.n != null).map((r) => {
    const p = PIATTI.get(r.n); if (!p) throw vecchio();
    return { n: r.n, nome: nomePiatto(p.nome), q: r.q, prezzo: F ? 0 : p.prezzo };
  });
  if (!F) return piatti;
  const quanti = (nums) => piatti.filter((r) => nums.includes(r.n)).reduce((a, r) => a + r.q, 0);
  if (piatti.reduce((a, r) => a + r.q, 0) > F.piatti) throw new Errore(`Con il menu ${F.nome} si scelgono ${F.piatti} piatti.`);
  if (F.i === 0 && quanti(RIST.familyNonF1 || [])) throw new Errore("Con il menu F1 non ci sono sashimi, carpaccio e special roll.");
  for (const [tipo, nums] of Object.entries(RIST.familyLimite || {})) if (quanti(nums) > F.i) throw new Errore(`Con questo menu ${tipo} al massimo ${F.i}.`);
  if (piatti.some((r) => (RIST.familyUnaVolta || []).includes(r.n) && r.q > 1)) throw new Errore("Questo piatto si ordina una volta sola.");
  return [{ n: null, nome: F.nome, q: 1, prezzo: F.prezzo }, ...piatti];
}

/* 1) Controlla l'ordine e calcola il totale. Non salva niente. */
async function controllaOrdine(env, body, ip) {
  const u = await utenteOOspite(env, body, ip);
  const consegna = body.modo === "consegna";
  if (consegna && CONSEGNA_SOSPESA) throw new Errore("Le consegne a domicilio sono temporaneamente sospese. Puoi ordinare da asporto e ritirare da noi.");
  const righe = prezzaRighe(body.righe);
  const o = {
    nome: pulisci(body.nome, 80), telefono: pulisci(body.telefono, 30), note: pulisci(body.note, 400),
    indirizzo: pulisci(body.indirizzo, 160), zona: pulisci(body.zona, 40), ora: /^\d{2}:\d{2}$/.test(body.ora) ? body.ora : "",
    km: Number.isFinite(Number(body.km)) && body.km !== null && body.km !== "" && Number(body.km) >= 0 && Number(body.km) < 200 ? Math.round(Number(body.km) * 10) / 10 : null,
    trovato: pulisci(body.trovato, 120), paese: pulisci(body.paese, 60)
  };
  if (!o.nome || o.telefono.replace(/\D/g, "").length < 8) throw new Errore("Servono nome e telefono");
  if (!o.ora) throw new Errore("Scegli l'orario");
  // Giorno: oggi oppure fino a GIORNI_AVANTI giorni dopo (ora italiana)
  const oggiR = oggiRomaISO();
  const data = /^\d{4}-\d{2}-\d{2}$/.test(body.data || "") ? body.data : oggiR;
  const diff = giorniDaOggi(data);
  if (!(diff >= 0 && diff <= GIORNI_AVANTI)) throw new Errore(`Si può ordinare da oggi fino a ${GIORNI_AVANTI} giorni dopo.`);
  if (consegna && CONSEGNA_SOSPESA_GIORNI.includes(data)) throw new Errore("Quel giorno non facciamo consegne a domicilio: puoi ordinare da asporto e ritirare da noi.");
  if (consegna && CONSEGNA_SOLO_PRANZO.includes(data) && minuti(o.ora) >= minuti("17:00")) throw new Errore("Quel giorno la sera non consegniamo: scegli la consegna a pranzo oppure il ritiro.");
  if (chiusoIl(data)) throw new Errore(diff ? "Quel giorno siamo chiusi: scegli un altro giorno." : "Oggi siamo chiusi: gli ordini riaprono domani.");
  const ora = minutiRoma();
  const dentro = consegna
    ? FASCE_CONSEGNA.some(([a, b]) => minuti(o.ora) >= minuti(a) && minuti(o.ora) <= minuti(b) && (diff > 0 || minuti(o.ora) >= ora + 15))
    : diff
      ? FASCE.some(([a, b]) => minuti(o.ora) >= minuti(a) && minuti(o.ora) <= minuti(b) + 30)
      : FASCE.some(([a, b]) => ora <= minuti(b) && minuti(o.ora) >= minuti(a) && minuti(o.ora) <= minuti(b) + 30 && minuti(o.ora) >= ora + 15);
  if (!dentro) throw new Errore(consegna ? "Orario non disponibile. Consegne dalle 12:30 alle 15:00 e dalle 19:30 alle 22:45." : "Orario non disponibile. Si ordina dalle 12:00 alle 14:30 e dalle 19:00 alle 22:00");
  const sub = Math.round(righe.reduce((a, r) => a + r.q * r.prezzo, 0) * 100) / 100;
  // Il costo della consegna non è nel totale: lo chiede il rider quando arriva (da € 1 a € 5 in base ai km)
  if (consegna) {
    if (o.indirizzo.length < 5) throw new Errore("Manca l'indirizzo");
    if (sub < MINIMO) throw new Errore(`Per la consegna l'ordine minimo è ${eur(MINIMO)}`);
  }
  if (consegna && o.km != null && o.km > MAX_KM) throw new Errore(`Consegniamo fino a 12,5 km dal ristorante: il tuo indirizzo è a circa ${String(o.km).replace(".", ",")} km. Puoi scegliere il ritiro.`);
  const lontano = consegna && o.km != null && Number(o.km) > LONTANO_KM;
  if (lontano && LONTANO_NO_ORE.some(([a, b]) => minuti(o.ora) >= minuti(a) && minuti(o.ora) < minuti(b)))
    throw new Errore(`Sei a più di ${LONTANO_KM} km: dalle 19:00 alle 21:00 non consegniamo così lontano. Scegli un orario dopo le 21:00 o chiamaci prima delle 19:00.`);
  await controllaBlocco(env, u, o.telefono);
  const recenti = await env.DB.prepare("SELECT COUNT(*) AS n FROM ordini WHERE uid = ? AND creato > ?")
    .bind(u.uid, new Date(Date.now() - 12 * 3600e3).toISOString()).first();
  if (recenti && recenti.n >= 5) throw new Errore("Hai già inviato diversi ordini oggi: per altri chiama il ristorante", 429);
  // Durante le promo il 10% sul primo ordine; altrimenti la carta fedeltà: 10 € in meno e la bibita, se li ha
  let sconto = promoScontiAttiva() && !(await giaOrdinato(env, u.uid)) ? { tipo: "primo", perc: PROMO_SCONTI.online, it: "Sconto primo ordine", zh: "首单优惠" } : null;
  let carta = null;
  if (CARTA) {
    let c = await cartaDi(env, u, body.carta, o.nome);
    if (!c.nuova && (c.bibite > 0 || c.sconti > 0)) { const l = await cartaLibera(env, c.chiave); if (l.aperte) c = l.ok ? await cartaDi(env, u, body.carta, o.nome) : { ...c, bibite: 0, sconti: 0 }; }
    // chi non ha la carta nel telefono ma scrive numero e nome giusti usa i premi solo se paga dopo (online il totale deve essere quello che ha visto)
    const puo = c.mia || (c.nomeOk && body.paga !== "online");
    const usaSconto = puo && !sconto && c.sconti > 0 && sub >= CARTA.scontoMin, usaBibita = puo && c.bibite > 0;
    if (usaSconto) sconto = { tipo: "carta", euro: CARTA.sconto, it: "Carta fedeltà", zh: "会员卡优惠" };
    carta = { chiave: c.chiave, mia: !!(c.mia || c.nomeOk), nome: o.nome, timbro: sub >= CARTA.minimo, usaSconto: usaSconto ? 1 : 0, usaBibita: usaBibita ? 1 : 0, bibita: usaBibita && (CARTA.bibite || []).includes(body.bibita) ? body.bibita : "" };
  }
  const meno = !sconto ? 0 : sconto.euro ? Math.min(sconto.euro, sub) : Math.round(sub * sconto.perc) / 100;
  // codice creatore (collaborazioni): sconto fisso in euro per il cliente
  const cr = body.codice ? await collabValido(env, body.codice, data) : null;
  const menoCr = cr ? Math.min(cr.sconto || 0, Math.round((sub - meno) * 100) / 100) : 0;
  const tot = Math.round((sub - meno - menoCr) * 100) / 100;
  if (u.ospite) await segnaRichiesta(env, ip);   // si contano solo le richieste giuste: chi sbaglia un campo non resta bloccato
  return { u: { uid: u.uid, email: u.email || "" }, o, righe, consegna, data, sub, sconto, meno, menoCr, tot, lontano, carta, da: postoDi(body.da), lang: pulisci(body.lang, 5) || "it",
    cr: cr ? { id: cr.id, codice: cr.codice, perc: cr.perc, conta: cr.conta } : null };
}
const giorniDaOggi = (data) => Math.round((Date.parse(data + "T00:00:00Z") - Date.parse(oggiRomaISO() + "T00:00:00Z")) / 86400e3);

/* 2) Salva l'ordine e restituisce il numero. pag = pagamento online già incassato (oppure niente: si paga alla consegna o alla cassa) */
async function salvaOrdine(env, d, pag) {
  const { u, o, righe, consegna, data, sconto, tot, cr } = d;
  if (!(await cartaUsa(env, d.carta)) && !pag) throw new Errore("Il premio della carta fedeltà è già stato usato: ricarica la pagina e riprova.", 409);   // se ha già pagato online il prezzo resta quello
  const ins = await env.DB.prepare("INSERT INTO ordini (uid, email, totale, creato, nome, telefono, ora, lang, data, sconto, righe, modo, indirizzo, zona, note, creatore, pagato, pi) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(u.uid, u.email, tot, adessoISO(), o.nome, o.telefono, o.ora, d.lang, data, sconto ? (sconto.perc ? `${sconto.perc}% ${sconto.tipo}` : `€ ${sconto.euro} ${sconto.tipo}`) : null,
      JSON.stringify(righe), consegna ? "consegna" : "ritiro", consegna ? o.indirizzo : "", consegna ? o.zona : "", o.note, cr ? cr.codice : null, pag ? pag.euro : null, pag ? pag.pi : null).run();
  const numero = ins.meta && ins.meta.last_row_id;
  await env.DB.prepare(`INSERT OR IGNORE INTO primo_ordine (uid, ordine, creato) VALUES (?, ?, ?)`).bind(u.uid, numero, adessoISO()).run();
  await env.DB.prepare("UPDATE voglia SET ordine = ?, mandati = 0 WHERE endpoint IN (SELECT endpoint FROM push_sub WHERE uid = ?)").bind(adessoISO(), u.uid).run().catch(() => {});   // promemoria: i 7 giorni ripartono
  return numero;
}

/* 3) Il messaggio per il gruppo Telegram, in italiano e in cinese */
function testoOrdine(d, numero, pag) {
  const { u, o, righe, consegna, data, sub, sconto, meno, menoCr, tot, lontano, cr } = d;
  const [yy, mm, dd] = data.split("-").map(Number), dow = new Date(data + "T12:00:00Z").getUTCDay(), diff = giorniDaOggi(data);
  const quando = diff ? `📅 ${GIORNI[dow].toUpperCase()} ${dd} ${MESI[mm - 1]} alle ${o.ora}` : `Oggi alle ${o.ora}`;
  const quandoZh = diff ? `${mm}月${dd}日 ${ZH_GIORNI[dow]} ${o.ora}` : `今天 ${o.ora}`;
  const lista = righe.map((r) => `${r.q}× ${r.n != null ? r.n + " " : ""}${r.nome} — ${eur(r.q * r.prezzo)}`);
  const t = oraRoma();
  const regalo = !!(d.carta && d.carta.usaBibita);
  const tardi = pag && !diff && minuti(o.ora) < minutiRoma() + 10;   // ha pagato quando mancava poco all'orario scelto
  const it = [
    pag && pag.prova ? "🧪 PROVA DEL SITO – NON PREPARARE (nessun pagamento vero)" : null,
    consegna ? `🛵 NUOVO ORDINE n. ${numero} – CONSEGNA` : `🥡 NUOVO ORDINE n. ${numero} – RITIRO`,
    pag ? `💳 GIÀ PAGATO ONLINE ${eur(pag.euro)}` : null, "",
    `👤 ${o.nome}`, `📞 ${o.telefono}`,
    consegna ? `📍 ${o.indirizzo}` : "📍 Ritiro al ristorante",
    lontano ? `🚩 OLTRE ${LONTANO_KM} KM: circa ${String(o.km).replace(".", ",")} km${o.trovato ? ` (${o.trovato})` : ""}` : null,
    consegna && o.paese ? `🛣 Via non trovata sulla mappa: costo calcolato dal paese «${o.paese}». Controlla l'indirizzo.` : null,
    consegna && o.indirizzo ? `🗺 Google Maps: https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(/liguria|italia/i.test(o.indirizzo) ? o.indirizzo : o.indirizzo + ", Liguria, Italia")}` : null,
    `🕗 ${quando}`, tardi ? "⚠️ Ha pagato all'ultimo: chiamalo se per quell'ora non ce la fate." : null, "", ...lista,
    regalo ? `🥤 REGALATE 1 BIBITA PICCOLA: ${d.carta.bibita || "scegliete voi"} (carta fedeltà, non si paga)` : null, "",
    consegna || sconto ? `Piatti ${eur(sub)}${sconto ? ` − ${sconto.it.toLowerCase()}${scontoTxt(sconto)} (${eur(meno)})` : ""}${consegna ? " + consegna (la chiede il rider)" : ""}` : null,
    sconto ? `🎉 ${sconto.it.toUpperCase()}${scontoTxt(sconto) || ` − ${eur(meno)}`} GIÀ CALCOLATO` : null,
    cr ? `🤝 CODICE CREATORE ${cr.codice}${menoCr ? ` − ${eur(menoCr)} GIÀ CALCOLATO` : ""}` : null,
    pag ? (consegna ? `💳 PAGATO ONLINE ${eur(pag.euro)}: chiedi SOLO la consegna` : `💳 PAGATO ONLINE ${eur(pag.euro)}: niente da incassare`)
      : consegna ? `💶 TOTALE ${eur(tot)} + consegna – paga alla consegna` : `💶 TOTALE ${eur(tot)} – paga alla cassa`,
    consegna ? `🛵 Consegna da chiedere al cliente quando arrivi: € 1 fino a 2,5 km · € 2,50 fino a 4 km · € 3,50 fino a 8 km · € 5 fino a 12,5 km${o.km != null ? ` (il sito ha calcolato circa ${String(o.km).replace(".", ",")} km)` : ""}` : null,
    o.note ? `📝 ${o.note}` : null, u.email ? `✉️ ${u.email}` : "👤 Ordine senza account", `⏱ Inviato il ${t.it}`
  ];
  const zh = [
    pag && pag.prova ? "🧪 网站测试 – 不要准备（没有真实付款）" : null,
    consegna ? `🛵 新订单 ${numero}号 – 外送` : `🥡 新订单 ${numero}号 – 自取`,
    pag ? `💳 已在线付款 ${eur(pag.euro)}` : null, "",
    `👤 姓名：${o.nome}`, `📞 电话：${o.telefono}`,
    consegna ? `📍 地址：${o.indirizzo}` : "📍 到店自取",
    lontano ? `🚩 超过 ${LONTANO_KM} 公里：约 ${o.km} 公里` : null,
    consegna && o.paese ? `🛣 地图上找不到这条街：按城镇「${o.paese}」计算配送费，请核对地址。` : null,
    `🕗 时间：${quandoZh}`, tardi ? "⚠️ 付款时离取餐/送餐时间很近：来不及请打电话给顾客。" : null, "", ...lista,
    regalo ? `🥤 请赠送 1 瓶小饮料：${d.carta.bibita || "你们选"}（会员卡，不收钱）` : null, "",
    consegna || sconto ? `菜品 ${eur(sub)}${sconto ? ` − ${sconto.zh}${scontoTxt(sconto)}（${eur(meno)}）` : ""}${consegna ? " + 配送费（待确认）" : ""}` : null,
    sconto ? `🎉 ${sconto.zh}${scontoTxt(sconto) || ` − ${eur(meno)}`}（已计算在内）` : null,
    cr ? `🤝 合作者代码 ${cr.codice}${menoCr ? ` − ${eur(menoCr)}（已计算在内）` : ""}` : null,
    pag ? (consegna ? `💳 已在线付款 ${eur(pag.euro)}：只收配送费` : `💳 已在线付款 ${eur(pag.euro)}：取餐时不用再收钱`)
      : `💶 合计 ${eur(tot)}${consegna ? " + 配送费" : ""}（${consegna ? "送达时付款" : "取餐时付款"}）`,
    consegna ? `🛵 送达时向顾客收取配送费：2.5公里内 €1 · 4公里内 €2.5 · 8公里内 €3.5 · 12.5公里内 €5` : null,
    o.note ? `📝 备注：${o.note}` : null, `⏱ 提交时间：${t.zh}`
  ];
  return [...it, "", "— — — — — — —", "", ...zh, "", `🔁 Per annullarlo / 取消：/annulla O${numero}`].filter((r) => r !== null).join("\n");
}

/* 4) Dopo che il gruppo è stato avvisato: collaborazioni e carta fedeltà. Restituisce la risposta per il sito */
async function chiudiOrdine(env, d, numero, pag) {
  const { u, o, sconto, meno, menoCr, tot, cr, data } = d;
  if (cr) await collabRegistra(env, cr, { giorno: data, importo: tot, persone: 1, nota: `Ordine n. ${numero}`, ordine: numero }).catch(() => {});
  await locandinaSegna(env, "ordini", numero, d.da, tot).catch(() => {});
  const c = d.carta && CARTA ? await cartaTimbra(env, d.carta, numero).catch(() => null) : null;
  return { ok: true, numero, totale: tot, sconto: sconto ? { tipo: sconto.tipo, perc: sconto.perc || 0, meno } : null, creatore: cr ? { codice: cr.codice, meno: menoCr } : null,
    ...(c ? { carta: { ...c, bibita: d.carta.usaBibita ? d.carta.bibita || "a scelta" : "" } } : {}), ...(pag ? { pagato: pag.euro, prova: !!pag.prova } : {}) };
}

async function ordine(env, body, ip) {
  const d = await controllaOrdine(env, body, ip);
  if (body.paga === "online") return apriPagamento(env, d, body);
  const numero = await salvaOrdine(env, d, null);
  if (!(await tg(env, testoOrdine(d, numero, null), CONFIG.CHAT_ORDINI || CONFIG.CHAT_ID))) {
    if (d.carta && (d.carta.usaSconto || d.carta.usaBibita)) await cartaRidai(env, d.carta).catch(() => {});
    throw new Errore("Non siamo riusciti a inviare l'ordine. Chiama il ristorante.", 502);
  }
  return chiudiOrdine(env, d, numero, null);
}

/* ---------------- pagamenti online (Stripe) ----------------
   Si accendono da soli quando su Cloudflare c'è il segreto STRIPE_KEY: una chiave LIMITATA di Stripe che può solo
   aprire le pagine di pagamento e fare rimborsi (Checkout Sessions = scrittura, Charges and Refunds = scrittura).
   Con una chiave di prova (rk_test_…) il sito mostra il pagamento solo a chi apre yugosestri.com/?provapagamenti=1

   Come funziona:
   1. il cliente preme «Ordina e paga»: controlliamo l'ordine, calcoliamo noi il totale e apriamo la pagina di Stripe;
   2. i dati della carta li vede solo Stripe, mai questo server;
   3. quando torna sul sito (o entro un minuto, col controllo automatico) chiediamo a STRIPE se i soldi sono arrivati:
      non ci fidiamo mai di quello che dice il telefono. Solo allora l'ordine diventa vero e arriva nel gruppo Telegram;
   4. se il ristorante annulla un ordine pagato, il rimborso parte da solo. */
/* 23/12/2026: il ristorante non vuole il pagamento online: si paga al ritiro o alla consegna.
   Per riaccenderlo basta scrivere «true» qui sotto (la chiave STRIPE_KEY può restare dov'è, su Cloudflare).
   Da spento non si apre nessun pagamento nuovo; rimborsi e controllo dei pagamenti già aperti continuano a funzionare. */
const PAGAMENTO_ONLINE = false;
const chiaveStripe = (env) => String(env.STRIPE_KEY || "").trim();
const pagamentiAttivi = (env) => /^(sk|rk)_(live|test)_\w+$/.test(chiaveStripe(env));
const pagamentiProva = (env) => /^(sk|rk)_test_/.test(chiaveStripe(env));
const PAGA_MINUTI = 20; // dopo 20 minuti (o quando manca poco all'orario scelto) la pagina di pagamento si chiude
const LINGUE_STRIPE = ["it", "en", "fr", "de", "es", "zh", "ja"];
/* Modi di pagare che proviamo a offrire sulla pagina di Stripe: «card» comprende anche Apple Pay e Google Pay.
   Se su Stripe uno è spento (Impostazioni → Pagamenti → Metodi di pagamento) lo togliamo da soli e lo riproviamo dopo 10 minuti.
   Il sito scrive solo quelli che funzionano davvero: ce li ricordiamo dall'ultimo pagamento aperto */
const METODI = ["card", "paypal", "satispay", "revolut_pay", "amazon_pay"];
const metodiSpenti = {};
const chiaveMetodi = (env) => pagamentiProva(env) ? "metodi_prova" : "metodi";
let metodiVisti = { l: ["card"], t: 0 };
async function metodiAttivi(env) {
  if (Date.now() - metodiVisti.t > 5 * 60e3) {
    const r = await env.DB.prepare("SELECT valore FROM chiavi WHERE nome = ?").bind(chiaveMetodi(env)).first().catch(() => null);
    const l = String((r && r.valore) || "").split(",");
    metodiVisti = { l: METODI.filter((m) => m === "card" || l.includes(m)), t: Date.now() };
  }
  return metodiVisti.l;
}
async function segnaMetodi(env, l) {
  if ((await metodiAttivi(env)).join() === l.join()) return;
  metodiVisti = { l, t: Date.now() };
  await env.DB.prepare("INSERT INTO chiavi (nome, valore) VALUES (?1, ?2) ON CONFLICT(nome) DO UPDATE SET valore = ?2").bind(chiaveMetodi(env), l.join(",")).run().catch(() => {});
}
async function stripe(env, metodo, percorso, dati, unica) {
  const r = await fetch((env.STRIPE_API || "https://api.stripe.com/v1") + percorso, {
    method: metodo, signal: AbortSignal.timeout(15000),
    headers: { Authorization: "Bearer " + chiaveStripe(env), "Stripe-Version": "2024-06-20",
      ...(dati ? { "Content-Type": "application/x-www-form-urlencoded" } : {}), ...(unica ? { "Idempotency-Key": unica } : {}) },
    body: dati ? new URLSearchParams(dati).toString() : undefined
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error((d.error && d.error.message) || "Stripe " + r.status); e.codice = (d.error && d.error.code) || ""; throw e; }
  return d;
}
async function apriPagamento(env, d, body) {
  if (!PAGAMENTO_ONLINE || !pagamentiAttivi(env)) throw new Errore("Il pagamento online non è attivo: puoi pagare alla consegna o al ritiro.", 503);
  if (d.tot < 1) throw new Errore("Per questo importo si paga alla consegna o al ritiro.");
  if (Number.isFinite(Number(body.totale)) && Math.abs(Number(body.totale) - d.tot) > 0.009) throw new Errore("Il totale è cambiato: ricarica la pagina e controlla l'ordine prima di pagare.", 409);
  const id = randomToken(), cent = Math.round(d.tot * 100), sito = env.SITO || "https://" + DOMINIO;
  await env.DB.prepare("INSERT INTO ordini_attesa (id, dati, cent, creato) VALUES (?, ?, ?, ?)").bind(id, JSON.stringify(d), cent, Date.now()).run();
  const [, mm, dd] = d.data.split("-");
  const dati = {
    mode: "payment", client_reference_id: id, submit_type: "pay", locale: LINGUE_STRIPE.includes(d.lang) ? d.lang : "auto",
    "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "eur", "line_items[0][price_data][unit_amount]": String(cent),
    "line_items[0][price_data][product_data][name]": `Yugo – ${d.consegna ? "consegna" : "ritiro"} ${dd}/${mm} alle ${d.o.ora}`,
    "line_items[0][price_data][product_data][description]": d.righe.map((r) => `${r.q}× ${r.nome}`).join(", ").slice(0, 480),
    "payment_intent_data[description]": `Ordine dal sito – ${dd}/${mm} ${d.o.ora}`, "payment_intent_data[metadata][yugo]": id,
    expires_at: String(Math.floor(Date.now() / 1000) + 31 * 60),
    success_url: `${sito}/?pagato=${id}#home`, cancel_url: `${sito}/?nonpagato=${id}#ordina`,
    ...(d.u.email ? { customer_email: d.u.email } : {})
  };
  let s = null, metodi = METODI.filter((m) => m === "card" || !(metodiSpenti[m] > Date.now()));
  while (!s) {
    try {
      s = await stripe(env, "POST", "/checkout/sessions", { ...dati, ...Object.fromEntries(metodi.map((m, i) => [`payment_method_types[${i}]`, m])) }, `apri-${id}-${metodi.join("-")}`);
      await segnaMetodi(env, metodi);
    } catch (e) {
      // Stripe dice quale metodo è spento ("…provided: paypal is invalid"): togliamo solo quello. Se non si capisce, restano le carte
      const detti = metodi.filter((m) => m !== "card" && new RegExp(`\\b${m}\\b`, "i").test(e.message));
      const via = detti.length ? detti : /payment.?method.?type/i.test(e.message) ? metodi.filter((m) => m !== "card") : [];
      if (via.length) { for (const m of via) metodiSpenti[m] = Date.now() + 10 * 60e3; metodi = metodi.filter((m) => !via.includes(m)); continue; }
      await registra(env, "💳 apertura pagamento", false, e.message);
      break;
    }
  }
  if (!s || !/^https:\/\//.test(s.url || "")) {
    await env.DB.prepare("DELETE FROM ordini_attesa WHERE id = ?").bind(id).run();
    throw new Errore("Il pagamento online in questo momento non risponde. Riprova tra poco, oppure paga alla consegna o al ritiro.", 502);
  }
  await env.DB.prepare("UPDATE ordini_attesa SET sessione = ? WHERE id = ?").bind(s.id, id).run();
  return { ok: true, online: true, id, url: s.url, totale: d.tot };
}

/* Chiede a Stripe se i soldi sono arrivati e, se sì, trasforma l'attesa in un ordine vero. Si può chiamare quante volte si vuole: l'ordine nasce una volta sola */
async function controllaPagamento(env, id) {
  const leggi = () => env.DB.prepare("SELECT * FROM ordini_attesa WHERE id = ?").bind(String(id || "")).first();
  let r = await leggi();
  if (!r) throw new Errore("Ordine non trovato.", 404);
  if (r.stato === "fatto") return r;
  const ora = Date.now();   // uno alla volta: il cliente che torna e il controllo automatico possono arrivare insieme
  const presa = await env.DB.prepare("UPDATE ordini_attesa SET lavora = ?1 WHERE id = ?2 AND stato != 'fatto' AND (lavora IS NULL OR lavora < ?1 - 40000)").bind(ora, r.id).run();
  if (!presa.meta || presa.meta.changes !== 1) return { ...r, inCorso: true };
  r = await leggi();   // riletto adesso che tocca a noi: nel frattempo può essere già diventato un ordine
  const segna = (campi) => { Object.assign(r, campi); const k = Object.keys(campi); return env.DB.prepare(`UPDATE ordini_attesa SET ${k.map((x) => x + " = ?").join(", ")} WHERE id = ?`).bind(...k.map((x) => campi[x]), r.id).run(); };
  try {
    if (r.stato !== "pagato") {
      if (!r.sessione) { if (ora - r.creato > 120000) await segna({ stato: "scaduto" }); return r; }
      const s = await stripe(env, "GET", "/checkout/sessions/" + encodeURIComponent(r.sessione));
      if (s.payment_status === "paid") {
        if (s.client_reference_id !== r.id || s.amount_total !== r.cent || s.currency !== "eur") {
          await registra(env, "💳 pagamento diverso dall'ordine", false, r.sessione);
          throw new Errore("Il pagamento non corrisponde all'ordine: chiama il ristorante.", 409);
        }
        await segna({ stato: "pagato", pi: typeof s.payment_intent === "string" ? s.payment_intent : (s.payment_intent && s.payment_intent.id) || "" });
      } else { if (s.status === "expired") await segna({ stato: "scaduto" }); return r; }
    }
    const d = JSON.parse(r.dati), pag = { pi: r.pi, euro: r.cent / 100, prova: pagamentiProva(env) };
    if (!r.ordine) await segna({ ordine: await salvaOrdine(env, d, pag) });
    // i soldi ci sono già: se Telegram non risponde l'ordine resta nel Gestore e riproviamo ogni minuto
    if (!(await tg(env, testoOrdine(d, r.ordine, pag), CONFIG.CHAT_ORDINI || CONFIG.CHAT_ID))) return r;
    await segna({ stato: "fatto" });   // subito dopo il messaggio: qualunque cosa succeda dopo, non parte una seconda volta
    const fine = await chiudiOrdine(env, d, r.ordine, pag).catch(() => null);
    if (fine) await segna({ risposta: JSON.stringify(fine) });
    return r;
  } finally { await env.DB.prepare("UPDATE ordini_attesa SET lavora = NULL WHERE id = ?").bind(r.id).run().catch(() => {}); }
}
/* Il cliente è tornato dalla pagina di pagamento */
async function esitoPagamento(env, body) {
  let r = await controllaPagamento(env, body.id);
  for (let i = 0; i < 6 && r.inCorso; i++) { await new Promise((ok) => setTimeout(ok, 700)); r = await controllaPagamento(env, body.id); }
  if (r.ordine && (r.stato === "fatto" || r.stato === "pagato")) {
    const d = JSON.parse(r.dati), base = r.risposta ? JSON.parse(r.risposta) : { ok: true, numero: r.ordine, totale: d.tot, pagato: r.cent / 100, sconto: null, creatore: null };
    return { ...base, ok: true, pagato: r.cent / 100, stato: "pagato",
      ordine: { nome: d.o.nome, telefono: d.o.telefono, data: d.data, ora: d.o.ora, modo: d.consegna ? "consegna" : "ritiro", indirizzo: d.consegna ? d.o.indirizzo : "", note: d.o.note, righe: d.righe, sub: d.sub } };
  }
  return { ok: true, stato: r.stato === "scaduto" ? "scaduto" : r.inCorso || r.stato === "pagato" ? "incorso" : "attesa" };
}
/* Il cliente è tornato indietro senza pagare: chiudiamo quella pagina di pagamento, così non può pagarla per sbaglio più tardi */
async function lasciaPagamento(env, body) {
  const r = await env.DB.prepare("SELECT id, sessione, stato FROM ordini_attesa WHERE id = ?").bind(String(body.id || "")).first();
  if (!r) return { ok: true, stato: "scaduto" };
  if (r.stato === "attesa" && r.sessione) await stripe(env, "POST", `/checkout/sessions/${encodeURIComponent(r.sessione)}/expire`, {}).catch(() => {});
  return esitoPagamento(env, body);
}
/* Ogni minuto: chi ha pagato ma ha chiuso il telefono prima di tornare sul sito, e le pagine di pagamento da chiudere */
async function pagamentiInSospeso(env) {
  if (!pagamentiAttivi(env) || !env.DB) return;
  const ora = Date.now();
  const l = await env.DB.prepare("SELECT id, stato, creato, sessione, dati FROM ordini_attesa WHERE stato IN ('attesa', 'pagato') AND creato > ? ORDER BY creato LIMIT 12").bind(ora - 3 * 864e5).all().catch(() => null);
  for (const r of (l && l.results) || []) {
    try {
      if (r.stato === "attesa" && r.sessione) {
        const d = JSON.parse(r.dati), vicino = giorniDaOggi(d.data) === 0 && minuti(d.o.ora) < minutiRoma() + 12;
        if (ora - r.creato > PAGA_MINUTI * 60e3 || vicino) await stripe(env, "POST", `/checkout/sessions/${encodeURIComponent(r.sessione)}/expire`, {}).catch(() => {});   // se ha già pagato Stripe rifiuta, e qui sotto lo vediamo
      }
      await controllaPagamento(env, r.id);
    } catch (e) { await registra(env, "💳 controllo pagamenti", false, e.message); }
  }
}
/* Ordine pagato online e poi annullato dal ristorante: i soldi tornano indietro da soli */
async function rimborsa(env, r) {
  if (!r || !r.pagato || !r.pi) return null;
  const e1 = eur(Number(r.pagato));
  const bene = { ok: true, it: `💳 Rimborso di ${e1} partito: arriva al cliente in 5–10 giorni.`, zh: `💳 已自动退款 ${e1}，顾客 5–10 天内到账。` };
  if (r.rimborso) return bene;
  try {
    const x = await stripe(env, "POST", "/refunds", { payment_intent: r.pi, reason: "requested_by_customer" }, "rimborso-" + r.pi);
    await env.DB.prepare("UPDATE ordini SET rimborso = ? WHERE id = ?").bind(x.id || "fatto", r.id).run();
    return bene;
  } catch (e) {
    if (e.codice === "charge_already_refunded") { await env.DB.prepare("UPDATE ordini SET rimborso = 'fatto' WHERE id = ?").bind(r.id).run(); return bene; }
    await registra(env, `💳 rimborso ordine ${r.id}`, false, e.message);
    return { ok: false, it: `⚠️ RIMBORSO NON RIUSCITO (${e1}): fatelo voi da Stripe → Pagamenti.`, zh: `⚠️ 退款失败（${e1}）：请在 Stripe → 付款 里手动退款。` };
  }
}
const testoAnnullato = (id, rimb) => `Il ristorante ha annullato il tuo ordine n. ${id}. ${rimb && rimb.ok ? "Ti abbiamo rimborsato: i soldi tornano in 5–10 giorni." : "Tocca per rifarlo con un altro orario o chiamarci."}`;

/* Il ristorante conferma il costo della consegna (dopo aver guardato i km su Google Maps) */
async function confermaConsegna(env, id, costo) {
  const r = await env.DB.prepare("SELECT * FROM ordini WHERE id = ?").bind(id).first();
  if (!r) throw new Errore("Ordine non trovato.", 404);
  if (r.modo !== "consegna") throw new Errore("Questo ordine è da ritirare: niente consegna.");
  if (/annullat/.test(r.stato || "")) throw new Errore("L'ordine è annullato.");
  if (!COSTI_CONSEGNA.some(([, c]) => c === costo)) throw new Errore("Costo non valido: 1 · 2,5 · 3,5 · 5");
  const prima = Number(r.consegna) || 0, tot = Math.round(((Number(r.totale) || 0) - prima + costo) * 100) / 100;
  await env.DB.prepare("UPDATE ordini SET consegna = ?, totale = ? WHERE id = ?").bind(costo, tot, id).run();
  await notifica(env, r.uid, "Consegna confermata", r.pagato ? `Ordine n. ${id}: i piatti sono già pagati, al rider dai solo € ${eur(costo).replace("€", "").trim()} di consegna.`
    : `Ordine n. ${id}: consegna € ${eur(costo).replace("€", "").trim()}, totale € ${eur(tot).replace("€", "").trim()}. Paghi alla consegna.`, { url: "./#home", tag: "ordine-" + id });
  return { ok: true, totale: tot, consegna: costo };
}
/* Stato di un ordine, per la pagina "segui il tuo ordine" (serve numero + telefono) */
async function statoOrdine(env, body) {
  await init(env);
  const id = parseInt(body.numero, 10) || 0;
  const tel = String(body.telefono || "").replace(/\D/g, "").slice(-8);
  const o = await env.DB.prepare("SELECT id, telefono, ora, data, modo, stato, totale, consegna, pagato, rimborso FROM ordini WHERE id = ?").bind(id).first();
  if (!o || !tel || String(o.telefono || "").replace(/\D/g, "").slice(-8) !== tel) return { ok: false };
  return { ok: true, numero: o.id, ora: o.ora, data: o.data, modo: o.modo || "", stato: o.stato || "inviato", totale: o.totale, consegna: o.consegna, pagato: !!o.pagato, rimborsato: !!o.rimborso };
}

/* Prenotazioni che il ristorante ha annullato da Telegram: il sito le mostra al cliente */
async function prenotAnnullate(env, body) {
  const u = await utente(env, body.idToken);
  if (!u) throw new Errore("Utente non autorizzato", 401);
  const r = await env.DB.prepare("SELECT doc FROM prenot WHERE uid = ? AND stato = 'annullata_ristorante' AND doc IS NOT NULL").bind(u.uid).all();
  return { ok: true, docs: (r.results || []).map((x) => x.doc) };
}

/* Avviso al cliente via email (solo se Brevo è configurato) */
const AVVISI = {
  it: ["Yugo: la tua {t} è stata annullata", "Ci dispiace, il ristorante ha annullato la tua {t} {q}. Per informazioni chiamaci al 0185 177 1400.", "prenotazione", "ordine"],
  en: ["Yugo: your {t} has been cancelled", "We're sorry, the restaurant has cancelled your {t} {q}. For information call us on +39 0185 177 1400.", "booking", "order"],
  fr: ["Yugo : ta {t} a été annulée", "Désolés, le restaurant a annulé ta {t} {q}. Pour toute information, appelle-nous au +39 0185 177 1400.", "réservation", "commande"],
  de: ["Yugo: deine {t} wurde storniert", "Es tut uns leid, das Restaurant hat deine {t} {q} storniert. Infos unter +39 0185 177 1400.", "Reservierung", "Bestellung"],
  es: ["Yugo: tu {t} ha sido cancelada", "Lo sentimos, el restaurante ha cancelado tu {t} {q}. Para información llámanos al +39 0185 177 1400.", "reserva", "pedido"],
  zh: ["Yugo：你的{t}已被取消", "很抱歉，餐厅已取消你的{t} {q}。如有疑问请致电 +39 0185 177 1400。", "预订", "订单"],
  ja: ["Yugo：{t}がキャンセルされました", "申し訳ありません。お店が{t} {q} をキャンセルしました。お問い合わせは +39 0185 177 1400 まで。", "ご予約", "ご注文"]
};
async function avvisaCliente(env, email, lang, ordine, quando) {
  if (!(env.BREVO_KEY && env.MITTENTE && email)) return false;
  const a = AVVISI[lang] || AVVISI.it, t = ordine ? a[3] : a[2];
  const testo = a[1].replace("{t}", t).replace("{q}", quando);
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST", headers: { "api-key": String(env.BREVO_KEY).trim(), "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({ sender: { name: "Yugo Sushi", email: String(env.MITTENTE).trim() }, to: [{ email }], subject: a[0].replace("{t}", t), textContent: testo,
      htmlContent: `<div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px;color:#1b2333"><p style="font-size:20px;font-weight:bold;color:#a8843c;margin:0 0 16px">YUGO · Sestri Levante</p><p>${testo}</p></div>` })
  }).catch(() => null);
  return !!(r && r.ok);
}

/* ---------------- programma inviti ---------------- */
async function statoPromoter(env, p) {
  const r = await env.DB.prepare(
    `SELECT SUM(stato = 'ok') AS ok, SUM(stato = 'attesa') AS attesa FROM follow WHERE codice = ?`
  ).bind(p.codice).first();
  const ok = r?.ok || 0, attesa = r?.attesa || 0;
  const t = target(p.livello);
  const progresso = Math.max(0, ok - p.consumati);
  return { totaleOk: ok, attesa, target: t, progresso: Math.min(progresso, t), pronto: progresso >= t, livello: p.livello + 1 };
}

async function nuovoCodice(env, nome) {
  const base = (nome.split(/\s+/)[0].normalize("NFD").replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 6)) || "YUGO";
  for (let i = 0; i < 30; i++) {
    const c = base + (1 + Math.floor(Math.random() * (i < 10 ? 9 : 99)));
    if (!(await env.DB.prepare(`SELECT 1 FROM promoter WHERE codice = ?`).bind(c).first())) return c;
  }
  return base + Date.now().toString().slice(-5);
}

async function promoIscrivi(env, body) {
  const u = await utente(env, body.idToken);
  if (!u || !u.verificato) throw new Errore("Accedi e conferma la tua email per partecipare.", 401);
  const gia = await env.DB.prepare(`SELECT * FROM promoter WHERE uid = ?`).bind(u.uid).first();
  if (gia) return promoMe(env, body, u);
  if (CARTA) throw new Errore(PROMO_CHIUSA, 410);
  const nome = pulisci(body.nome, 60), telefono = pulisci(body.telefono, 30);
  if (nome.length < 2) throw new Errore("Scrivi il tuo nome.");
  if (telefono.replace(/\D/g, "").length < 8) throw new Errore("Scrivi un numero di telefono valido.");
  const codice = await nuovoCodice(env, nome);
  await env.DB.prepare(`INSERT INTO promoter (uid, email, nome, telefono, codice, creato) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(u.uid, u.email, nome, telefono, codice, adessoISO()).run();
  if (AVVISI_SOCIAL) await tg(env, `🙋 Nuovo iscritto alle promo: ${nome} (${telefono}) · codice ${codice}\n🙋 新会员加入推广活动：${nome}（${telefono}）· 邀请码 ${codice}`);
  return promoMe(env, body, u);
}

/* I social del cliente stesso: Instagram e TikTok contano 1 punto ciascuno nella barra
   quando il ristorante li conferma nel Gestore (scheda Follower), come per gli amici. Salvati in follow come "instagram:nome" / "tiktok:nome". */
async function promoSocial(env, body) {
  const u = await utente(env, body.idToken);
  if (!u) throw new Errore("Accedi per partecipare.", 401);
  let p = await env.DB.prepare(`SELECT * FROM promoter WHERE uid = ?`).bind(u.uid).first();
  if (/^(instagram|tiktok)(:[a-z0-9._]{2,30})?$/.test(String(body.rimuovi || ""))) {
    const r = String(body.rimuovi);
    if (p) await env.DB.prepare(r.includes(":") ? `DELETE FROM follow WHERE codice = ? AND username = ? AND stato != 'ok'` : `DELETE FROM follow WHERE codice = ? AND username LIKE ? AND stato != 'ok'`).bind(p.codice, r.includes(":") ? r : r + ":%").run();
    return promoMe(env, body, u);
  }
  if (CARTA) throw new Errore(PROMO_CHIUSA, 410);
  const voci = [];
  for (const pf of ["instagram", "tiktok"]) {
    const us = pulisci(body[pf], 40).replace(/^@+/, "").toLowerCase(); if (!us) continue;
    const nomePf = pf === "tiktok" ? "TikTok" : "Instagram";
    if (!/^[a-z0-9._]{2,30}$/.test(us)) throw new Errore(`Nome utente ${nomePf} non valido.`);
    const gia = await env.DB.prepare(`SELECT codice FROM follow WHERE stato != 'no' AND (username = ? OR (username = ? AND piattaforma = ?))`).bind(`${pf}:${us}`, us, nomePf).first();
    if (gia && (!p || gia.codice !== p.codice)) throw new Errore(`@${us} su ${nomePf} è già stato usato: non valido.`, 409);
    if (gia) continue;
    await env.DB.prepare(`DELETE FROM follow WHERE stato = 'no' AND username = ?`).bind(`${pf}:${us}`).run();
    voci.push([pf, us, nomePf]);
  }
  if (!voci.length && !p) throw new Errore("Scrivi almeno un nome utente, per esempio @mario.rossi");
  if (!p) {
    const nome = pulisci(body.nome || (u.email || "").split("@")[0], 60) || "Cliente";
    const codice = await nuovoCodice(env, nome);
    await env.DB.prepare(`INSERT INTO promoter (uid, email, nome, telefono, codice, creato) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(u.uid, u.email, nome, "", codice, adessoISO()).run();
    p = await env.DB.prepare(`SELECT * FROM promoter WHERE uid = ?`).bind(u.uid).first();
  }
  for (const [pf, us, nomePf] of voci)
    await env.DB.prepare(`INSERT INTO follow (codice, username, piattaforma, stato, creato) VALUES (?, ?, ?, 'attesa', ?)`)
      .bind(p.codice, `${pf}:${us}`, nomePf, adessoISO()).run();
  return promoMe(env, body, u);
}

async function promoMe(env, body, uGia) {
  const u = uGia || await utente(env, body.idToken);
  if (!u) throw new Errore("Accedi per vedere i tuoi inviti.", 401);
  const p = await env.DB.prepare(`SELECT * FROM promoter WHERE uid = ?`).bind(u.uid).first();
  if (!p) return { iscritto: false, livelli: LIVELLI };
  const s = await statoPromoter(env, p);
  const c = await env.DB.prepare(`SELECT codice, livello, stato, creato, usato, tipo, premio FROM coupon WHERE promoter_id = ? ORDER BY creato DESC, tipo`).bind(p.id).all();
  const so = await env.DB.prepare(`SELECT username, stato FROM follow WHERE codice = ? AND (username LIKE 'instagram:%' OR username LIKE 'tiktok:%') ORDER BY id`).bind(p.codice).all();
  const social = (so.results || []).map((r) => { const [pf, us] = r.username.split(":"); return { pf, us, stato: r.stato }; });
  return { iscritto: true, nome: p.nome, codice: p.codice, livelli: LIVELLI, ...s, social, coupon: c.results || [] };
}

async function promoInvito(env, body) {
  if (CARTA) throw new Errore(PROMO_CHIUSA, 410);
  const codice = pulisci(body.codice, 20).toUpperCase();
  const p = await env.DB.prepare(`SELECT nome FROM promoter WHERE codice = ?`).bind(codice).first();
  if (!p) throw new Errore("Questo invito non esiste.", 404);
  return { codice, nome: p.nome.split(/\s+/)[0] };
}

async function promoFollow(env, body, ip) {
  if (CARTA) throw new Errore(PROMO_CHIUSA, 410);
  const codice = pulisci(body.codice, 20).toUpperCase();
  const username = pulisci(body.username, 40).replace(/^@+/, "").toLowerCase();
  const piattaforma = body.piattaforma === "tiktok" ? "TikTok" : "Instagram";
  if (!/^[a-z0-9._]{2,30}$/.test(username)) throw new Errore("Scrivi il tuo username così come appare sull'app, per esempio @giulia_23.");
  const p = await env.DB.prepare(`SELECT codice FROM promoter WHERE codice = ?`).bind(codice).first();
  if (!p) throw new Errore("Questo invito non esiste.", 404);
  const ieri = new Date(Date.now() - 864e5).toISOString();
  const n = await env.DB.prepare(`SELECT COUNT(*) AS n FROM follow WHERE ip = ? AND creato > ?`).bind(ip, ieri).first();
  if ((n?.n || 0) >= 6) throw new Errore("Troppi invii da questo telefono. Riprova domani.", 429);
  const esiste = await env.DB.prepare(`SELECT id, stato FROM follow WHERE username = ?`).bind(username).first();
  if (esiste && esiste.stato !== "no") throw new Errore("Questo username è già stato segnalato. Ogni persona conta una volta sola.", 409);
  if (esiste) await env.DB.prepare(`DELETE FROM follow WHERE id = ?`).bind(esiste.id).run();
  const r = await env.DB.prepare(`INSERT INTO follow (codice, username, piattaforma, ip, creato) VALUES (?, ?, ?, ?, ?) RETURNING id`)
    .bind(codice, username, piattaforma, ip, adessoISO()).first();
  if (AVVISI_SOCIAL) await tg(env, [
    `🆕 @${username} dice di seguirvi su ${piattaforma}, invitata da ${codice}`,
    `🆕 @${username} 说已在 ${piattaforma} 关注你们，邀请人 ${codice}`,
    `/ok ${r.id} · /no ${r.id}`
  ].join("\n"));
  return { ok: true };
}

async function promoPremio(env, body) {
  const u = await utente(env, body.idToken);
  if (!u) throw new Errore("Accedi per richiedere il premio.", 401);
  const p = await env.DB.prepare(`SELECT * FROM promoter WHERE uid = ?`).bind(u.uid).first();
  if (!p) throw new Errore("Prima iscriviti alle promo.");
  const s = await statoPromoter(env, p);
  if (!s.pronto) throw new Errore("La barra non è ancora piena.");
  const upd = await env.DB.prepare(`UPDATE promoter SET livello = livello + 1, consumati = consumati + ? WHERE id = ? AND livello = ?`)
    .bind(s.target, p.id, p.livello).run();
  if (!upd.meta || upd.meta.changes !== 1) throw new Errore("Premio già richiesto. Ricarica la pagina.", 409);
  // Gli amici di questo livello sono "consumati": non contano più per i livelli dopo.
  // Un livello può dare più buoni (es. livello 9: cena gratis + buono sconto), ognuno con il suo codice.
  const codici = [];
  for (const b of buoniDi(s.livello)) {
    let codice;
    for (let i = 0; i < 20; i++) {
      codice = String(100000 + Math.floor(Math.random() * 900000));
      if (!codici.includes(codice) && !(await env.DB.prepare(`SELECT 1 FROM coupon WHERE codice = ?`).bind(codice).first())) break;
    }
    await env.DB.prepare(`INSERT INTO coupon (codice, promoter_id, livello, creato, tipo, premio) VALUES (?, ?, ?, ?, ?, ?)`).bind(codice, p.id, s.livello, adessoISO(), b.tipo, b.premio).run();
    codici.push(codice);
  }
  const elenco = buoniDi(s.livello).map((b, i) => { const k = condDi(s.livello, b.tipo); return `${codici[i]} · ${b.premio}${k ? ` (${COND[k]})` : ""}`; }).join("\n");
  const zh = BUONI_ZH[Math.min(s.livello, BUONI_ZH.length) - 1] || [];
  if (AVVISO_COUPON) await tg(env, [
    `🎁 COUPON SBLOCCATO – Yugo`, "",
    `👤 ${p.nome}${p.telefono ? ` · 📞 ${p.telefono}` : ""}`,
    `🔗 Codice invito ${p.codice} · livello ${s.livello} completato`, "",
    `🏆 Ha vinto (vale per 1 persona):`, elenco, "",
    `📅 ${GIORNI_COUPON}.`,
    "Alla cassa: controlla il codice con /coupon, poi segnalo come usato con /usato",
    "", "— — — — — — —", "",
    `🎁 优惠券已解锁`, "",
    `👤 ${p.nome}${p.telefono ? ` · 📞 ${p.telefono}` : ""}`,
    `🔗 邀请码 ${p.codice} · 完成第 ${s.livello} 级`, "",
    `🏆 奖品（仅限一人使用）：`, codici.map((c, i) => { const k = condDi(s.livello, buoniDi(s.livello)[i].tipo); return `${c} · ${zh[i] || ""}${k ? `（${COND_ZH[k]}）` : ""}`; }).join("\n"), "",
    "📅 仅限周一至周四使用，节假日除外",
    "收银时：先用 /coupon 查询，再用 /usato 标记为已使用"
  ].join("\n"));
  return { ...(await promoMe(env, body, u)), ok: true, nuovoCoupon: codici[0], nuoviCoupon: codici, livelloSbloccato: s.livello };
}

/* ---------------- comandi del bot ---------------- */
async function comando(env, msg) {
  const chat = String(msg.chat && msg.chat.id);
  if (chat !== String(CONFIG.CHAT_ID) && chat !== String(CONFIG.CHAT_ORDINI || CONFIG.CHAT_ID)) return;
  const [primo, arg] = String(msg.text || "").trim().split(/\s+/);
  const cmd = primo.split("@")[0].toLowerCase();
  const rispondi = (t) => tg(env, t, chat);

  if (cmd === "/annulla" || cmd === "/cancella") {
    const m = String(arg || "").toUpperCase().match(/^([PO])(\d+)$/);
    if (!m) return rispondi("Scrivi la lettera e il numero che trovi nel messaggio, per esempio /annulla P12 (prenotazione) o /annulla O34 (ordine)\n请写消息里的编号，例如 /annulla P12（预订）或 /annulla O34（订单）");
    const id = +m[2], ordine = m[1] === "O";
    const r = await env.DB.prepare(ordine ? "SELECT * FROM ordini WHERE id = ?" : "SELECT * FROM prenot WHERE id = ?").bind(id).first();
    if (!r) return rispondi(`Non trovo ${ordine ? "l'ordine" : "la prenotazione"} ${m[1]}${id}.\n找不到 ${m[1]}${id}。`);
    if (/annullat/.test(r.stato || "")) return rispondi(`${m[1]}${id} è già annullat${ordine ? "o" : "a"}.\n${m[1]}${id} 已取消。`);
    await env.DB.prepare(`UPDATE ${ordine ? "ordini" : "prenot"} SET stato = 'annullata_ristorante' WHERE id = ?`).bind(id).run();
    if (ordine) await ridaiSconto(env, id); else await locandinaTogli(env, "prenot", id).catch(() => {});
    const rimb = ordine ? await rimborsa(env, r) : null;
    const quando = ordine ? `n. ${id}${r.ora ? " (" + r.ora + ")" : ""}` : `${r.data.split("-").reverse().join("/")} ${r.ora}`;
    const email = await avvisaCliente(env, r.email, r.lang || "it", ordine, quando);
    const push = ordine
      ? await notifica(env, r.uid, "Ordine annullato", testoAnnullato(id, rimb), { url: "./#home", tag: "ordine-" + id })
      : await notifica(env, r.uid, "Prenotazione annullata", `Il ristorante ha annullato la tua prenotazione del ${quando}.`);
    const chi = [r.nome, r.telefono].filter(Boolean).join(" · ");
    return rispondi([
      `❌ ${ordine ? "Ordine" : "Prenotazione"} ${m[1]}${id} annullat${ordine ? "o" : "a"}${chi ? " – " + chi : ""}`,
      email || push ? `${push ? "🔔 Notifica arrivata sul telefono del cliente. " : ""}${email ? "✉️ Avvisato anche via email." : ""}`.trim() : `📞 Avvisa il cliente${r.telefono ? " al " + r.telefono : ""}.`,
      rimb ? rimb.it : "",
      ordine ? "" : "Sul sito la vede già come annullata dal ristorante.",
      `❌ 已取消 ${m[1]}${id}。${email ? "已发邮件通知客人。" : "请打电话通知客人。"}`,
      rimb ? rimb.zh : ""
    ].filter(Boolean).join("\n"));
  }

  if (cmd === "/consegna") {
    const parti = String(msg.text || "").trim().split(/\s+/);
    const m = String(parti[1] || "").toUpperCase().match(/^O?(\d+)$/), costo = Number(String(parti[2] || "").replace(",", "."));
    if (!m || !costo) return rispondi("Scrivi per esempio /consegna O34 2,5 (costi: 1 · 2,5 · 3,5 · 5). Se è oltre 12,5 km: /annulla O34\n例如 /consegna O34 2,5");
    try { const x = await confermaConsegna(env, +m[1], costo); return rispondi(`✅ Ordine O${m[1]}: consegna ${eur(costo)} – totale ${eur(x.totale)}. Il cliente lo vede sul sito.\n✅ 配送费 ${eur(costo)}，合计 ${eur(x.totale)}`); }
    catch (e) { return rispondi("⚠️ " + e.message); }
  }

  /* Chi fa scherzi: /blocca O34, /blocca P12 oppure /blocca 3331234567 */
  if (cmd === "/blocca" || cmd === "/sblocca") {
    const m = String(arg || "").toUpperCase().match(/^([PO])(\d+)$/), via = cmd === "/sblocca";
    const r = m ? await env.DB.prepare(m[1] === "O" ? "SELECT uid, telefono, nome FROM ordini WHERE id = ?" : "SELECT uid, telefono, nome FROM prenot WHERE id = ?").bind(+m[2]).first() : null;
    const tel = cifreTel(m ? r && r.telefono : String(msg.text || "").trim().split(/\s+/).slice(1).join(""));
    if (m ? !r : tel.length < 8) return rispondi(`Scrivi per esempio ${cmd} O34 (ordine), ${cmd} P12 (prenotazione) o ${cmd} 3331234567\n例如 ${cmd} O34（订单）、${cmd} P12（预订）或 ${cmd} 3331234567`);
    const chi = [...new Set([r && r.uid, tel && "tel:" + tel].filter(Boolean))];
    for (const c of chi) await env.DB.prepare(via ? "DELETE FROM bloccati WHERE chi = ?1" : "INSERT INTO bloccati (chi, quando) VALUES (?1, ?2) ON CONFLICT(chi) DO NOTHING").bind(...(via ? [c] : [c, adessoISO()])).run();
    const nome = [r && r.nome, tel].filter(Boolean).join(" · ");
    return rispondi(via ? `✅ ${nome}: può di nuovo ordinare e prenotare dal sito.\n✅ ${nome}：已解除，可以重新下单和预订。`
      : `🚫 ${nome}: non può più ordinare né prenotare dal sito. Per togliere il blocco: /sblocca ${m ? arg : tel}\n🚫 ${nome}：已拉黑，不能再从网站下单或预订。解除：/sblocca ${m ? arg : tel}`);
  }

  if (cmd === "/ok" || cmd === "/no") {
    const id = parseInt(arg, 10);
    if (!id) return rispondi(`Scrivi il numero, per esempio ${cmd} 57\n请写编号，例如 ${cmd} 57`);
    const f = await env.DB.prepare(`SELECT * FROM follow WHERE id = ?`).bind(id).first();
    if (!f) return rispondi(`Non trovo la segnalazione ${id}.\n找不到编号 ${id}。`);
    if (f.stato !== "attesa") return rispondi(`La ${id} (@${f.username}) è già stata ${f.stato === "ok" ? "confermata ✅" : "rifiutata ❌"}.\n编号 ${id} 已处理过。`);
    const nuovo = cmd === "/ok" ? "ok" : "no";
    await env.DB.prepare(`UPDATE follow SET stato = ?, deciso = ? WHERE id = ?`).bind(nuovo, adessoISO(), id).run();
    if (nuovo === "no") return rispondi(`❌ @${f.username} rifiutato (invito ${f.codice}).\n❌ 已拒绝 @${f.username}。`);
    const p = await env.DB.prepare(`SELECT * FROM promoter WHERE codice = ?`).bind(f.codice).first();
    const s = await statoPromoter(env, p);
    let t = `✅ @${f.username} confermato. ${p.codice}: ${s.progresso}/${s.target} (livello ${s.livello})\n✅ 已确认 @${f.username}。${p.codice}：${s.progresso}/${s.target}（第 ${s.livello} 级）`;
    if (s.pronto) t += `\n🎯 ${p.codice} ha riempito la barra e può richiedere il premio!\n🎯 ${p.codice} 已完成目标，可以领取奖励！`;
    return rispondi(t);
  }

  if (cmd === "/usato" || cmd === "/coupon") {
    const codice = String(arg || "").replace(/\D/g, "");
    if (!codice) return rispondi(`Scrivi il codice, per esempio ${cmd} 234543\n请写优惠券号码，例如 ${cmd} 234543`);
    const c = await env.DB.prepare(
      `SELECT c.*, p.nome, p.telefono, p.codice AS invito FROM coupon c LEFT JOIN promoter p ON p.id = c.promoter_id WHERE c.codice = ?`
    ).bind(codice).first();
    if (!c) return rispondi(`❌ Il coupon ${codice} non esiste.\n❌ 优惠券 ${codice} 不存在。`);
    if (c.tipo === "segui") {
      const pr = profiliSegui(c.uid), us = pr.map((x) => x.us).join(", @");
      if (c.stato === "usato") return rispondi(`⚠️ Regalo ${codice} GIÀ USATO il ${oraRoma(c.usato).it}\n⚠️ 礼品 ${codice} 已使用`);
      if (cmd === "/coupon") return rispondi(`✅ Regalo ${codice} VALIDO: ${c.premio}\nControlla che ci segua: ${testoProfili(pr)}.\n✅ 礼品有效：${pr.length} 杯小饮料（请确认 @${us} 已关注）`);
      await env.DB.prepare(`UPDATE coupon SET stato = 'usato', usato = ? WHERE codice = ? AND stato = 'valido'`).bind(adessoISO(), codice).run();
      return rispondi(`✅ Regalo ${codice} segnato come usato (@${us}).\n✅ 礼品 ${codice} 已标记为已使用。`);
    }
    if (c.tipo === "benvenuto") {
      const giu = c.stato === "usato" ? `⚠️ Buono di benvenuto ${codice} GIÀ USATO il ${oraRoma(c.usato).it}\n⚠️ 新会员优惠券 ${codice} 已于 ${oraRoma(c.usato).zh} 使用过` : null;
      if (giu) return rispondi(giu);
      if (!promoScontiAttiva()) return rispondi(`⛔ Buono di benvenuto ${codice} scaduto (valeva dal 6 al 30 novembre).\n⛔ 新会员优惠券已过期。`);
      if (cmd === "/coupon") return rispondi(`✅ Buono di benvenuto ${codice} VALIDO: ${PROMO_SCONTI.benvenuto}% di sconto sul conto al ristorante, una volta sola.\n✅ 新会员优惠券 ${codice} 有效：账单 ${PROMO_SCONTI.benvenuto}% 折扣，仅限一次。`);
      await env.DB.prepare(`UPDATE coupon SET stato = 'usato', usato = ? WHERE codice = ? AND stato = 'valido'`).bind(adessoISO(), codice).run();
      return rispondi(`✅ Buono di benvenuto ${codice} segnato come usato (${PROMO_SCONTI.benvenuto}%).\n✅ 新会员优惠券 ${codice} 已标记为已使用。`);
    }
    const chi = `${c.nome} · ${c.telefono} · ${c.invito} · livello ${c.livello}`;
    if (c.stato === "usato") return rispondi(`⚠️ Coupon ${codice} GIÀ USATO il ${oraRoma(c.usato).it}\n${chi}\n⚠️ 优惠券 ${codice} 已于 ${oraRoma(c.usato).zh} 使用过`);
    const k = condDi(c.livello, c.tipo), oggi = couponOggi();
    const premio = (c.premio || (CONFIG.PREMI || [])[c.livello - 1] || "") + " · vale per 1 persona" + (k ? `\n⚠️ ${COND[k]}` : "");
    if (!oggi.ok) return rispondi(`⛔ ${oggi.motivo}\nCoupon ${codice}: ${premio}\n${chi}\n⛔ 今天不能使用优惠券（仅限周一至周四，节假日除外）`);
    if (cmd === "/coupon") return rispondi(`✅ Coupon ${codice} VALIDO oggi\n🎁 ${premio}\n${chi}\n✅ 优惠券 ${codice} 今天有效${k ? `（${COND_ZH[k]}）` : ""}`);
    await env.DB.prepare(`UPDATE coupon SET stato = 'usato', usato = ? WHERE codice = ? AND stato = 'valido'`).bind(adessoISO(), codice).run();
    return rispondi(`✅ Coupon ${codice} segnato come usato.\n${chi}\n✅ 优惠券 ${codice} 已标记为已使用。`);
  }

  if (cmd === "/classifica") {
    const r = await env.DB.prepare(
      `SELECT p.codice, p.nome, COUNT(f.id) AS n FROM promoter p JOIN follow f ON f.codice = p.codice AND f.stato = 'ok'
       GROUP BY p.id ORDER BY n DESC, p.creato ASC LIMIT 10`
    ).all();
    const righe = (r.results || []).map((x, i) => `${["🥇", "🥈", "🥉"][i] || `${i + 1}.`} ${x.codice} (${x.nome}) – ${x.n}`);
    return rispondi(righe.length ? `🏆 Classifica follower portati\n🏆 邀请关注排行榜\n\n${righe.join("\n")}` : "Ancora nessun follower confermato.\n还没有已确认的关注者。");
  }

  if (cmd === "/start" || cmd === "/aiuto" || cmd === "/help") {
    return rispondi([
      "Comandi / 指令:",
      "/ok 57 – conferma follower / 确认关注",
      "/no 57 – rifiuta follower / 拒绝",
      "/usato 234543 – coupon usato / 优惠券已使用",
      "/coupon 234543 – controlla coupon / 查询优惠券",
      "/annulla P12 – annulla prenotazione / 取消预订",
      "/annulla O34 – annulla ordine / 取消订单",
      "/blocca O34 – blocca chi fa scherzi / 拉黑捣乱的人",
      "/sblocca O34 – togli il blocco / 解除拉黑",
      "/classifica – top 10 / 排行榜"
    ].join("\n"));
  }
}

async function setup(env, url) {
  if (!env.TELEGRAM_TOKEN) throw new Errore("Manca il segreto TELEGRAM_TOKEN nelle impostazioni del worker.", 500);
  if (!env.DB) throw new Errore("Manca il database D1 collegato con il nome DB.", 500);
  await init(env);
  const base = `https://api.telegram.org/bot${env.TELEGRAM_TOKEN}`;
  const hook = await (await fetch(`${base}/setWebhook`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: `${/\.workers\.dev$/.test(url.hostname) ? url.origin : "https://yugo-bot.yugosestri.workers.dev"}/telegram`, secret_token: await segreto(env), allowed_updates: ["message"] })
  })).json();
  const cmds = await (await fetch(`${base}/setMyCommands`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ commands: [
      { command: "ok", description: "Conferma follower – /ok 57" },
      { command: "no", description: "Rifiuta follower – /no 57" },
      { command: "usato", description: "Segna coupon usato – /usato 234543" },
      { command: "coupon", description: "Controlla coupon – /coupon 234543" },
      { command: "annulla", description: "Annulla prenotazione o ordine – /annulla P12 · /annulla O34" },
      { command: "blocca", description: "Blocca chi fa scherzi – /blocca O34 · /blocca 3331234567" },
      { command: "sblocca", description: "Togli il blocco – /sblocca O34 · /sblocca 3331234567" },
      { command: "classifica", description: "Top 10 clienti" }
    ] })
  })).json();
  return { database: "pronto", webhook: hook.ok, comandi: cmds.ok, dettaglio: hook.description || "" };
}

/* ---------------- codice di verifica email (6 cifre) ----------------
   Si attiva da solo quando su Cloudflare ci sono tre segreti:
     BREVO_KEY  = chiave API di Brevo (gratis, 300 email al giorno)
     MITTENTE   = l'email verificata su Brevo che spedisce i codici
     GOOGLE_SA  = il file JSON dell'account di servizio Firebase (serve a segnare l'email come confermata)
   Finché ne manca uno, il sito continua a usare il link di conferma di Firebase. */
const OTP_SCADENZA = 10 * 60 * 1000, OTP_TENTATIVI = 5, OTP_ATTESA = 60 * 1000, OTP_GIORNO = 6;
const otpAttivo = (env) => !!(env.BREVO_KEY && env.MITTENTE && env.GOOGLE_SA);
const OTP_TESTI = {
  it: ["Il tuo codice Yugo", "Il tuo codice per confermare l'email è", "Scade tra 10 minuti. Se non sei stato tu, ignora questa email."],
  en: ["Your Yugo code", "Your code to confirm your email is", "It expires in 10 minutes. If this wasn't you, ignore this email."],
  fr: ["Ton code Yugo", "Ton code pour confirmer ton e-mail est", "Il expire dans 10 minutes. Si ce n'était pas toi, ignore cet e-mail."],
  de: ["Dein Yugo-Code", "Dein Code zur Bestätigung deiner E-Mail lautet", "Er läuft in 10 Minuten ab. Wenn du das nicht warst, ignoriere diese E-Mail."],
  es: ["Tu código Yugo", "Tu código para confirmar el correo es", "Caduca en 10 minutos. Si no has sido tú, ignora este correo."],
  zh: ["你的 Yugo 验证码", "你的邮箱验证码是", "10 分钟内有效。如果不是你本人操作，请忽略此邮件。"],
  ja: ["Yugo 確認コード", "メール確認用のコードは", "10分間有効です。お心当たりがない場合は、このメールを無視してください。"]
};
const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const OTP_SCHEMA = `CREATE TABLE IF NOT EXISTS otp (uid TEXT PRIMARY KEY, hash TEXT, scade INTEGER, tentativi INTEGER NOT NULL DEFAULT 0,
  ultimo INTEGER NOT NULL DEFAULT 0, giorno TEXT, inviati INTEGER NOT NULL DEFAULT 0)`;

async function otpInvia(env, body) {
  if (!otpAttivo(env)) throw new Errore("Servizio non ancora attivo.", 503);
  const u = await utente(env, body.idToken);
  if (!u) throw new Errore("Utente non autorizzato", 401);
  if (u.verificato) return { ok: true, gia: true };
  await env.DB.prepare(OTP_SCHEMA).run();
  const ora = Date.now(), oggi = new Date().toISOString().slice(0, 10);
  const r = await env.DB.prepare("SELECT * FROM otp WHERE uid = ?").bind(u.uid).first();
  if (r && ora - r.ultimo < OTP_ATTESA) throw new Errore("Aspetta un minuto prima di chiedere un altro codice.", 429);
  const inviati = r && r.giorno === oggi ? r.inviati : 0;
  if (inviati >= OTP_GIORNO) throw new Errore("Troppi codici per oggi. Riprova domani.", 429);
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
  const codice = String(n).padStart(6, "0");
  const t = OTP_TESTI[body.lang] || OTP_TESTI.it;
  const html = `<div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px;color:#1b2333">
    <p style="font-size:20px;font-weight:bold;color:#a8843c;margin:0 0 16px">YUGO · Sestri Levante</p>
    <p style="margin:0 0 8px">${t[1]}</p>
    <p style="font-size:34px;letter-spacing:8px;font-weight:bold;margin:8px 0 16px">${codice}</p>
    <p style="color:#667;font-size:13px;margin:0">${t[2]}</p></div>`;
  const mail = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": String(env.BREVO_KEY).trim(), "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({ sender: { name: "Yugo Sushi", email: String(env.MITTENTE).trim() }, to: [{ email: u.email }],
      subject: `${t[0]}: ${codice}`, htmlContent: html, textContent: `${t[1]} ${codice}\n${t[2]}` })
  });
  if (!mail.ok) throw new Errore("Non sono riuscito a mandare l'email. Riprova tra poco.", 502);
  await env.DB.prepare(`INSERT INTO otp (uid, hash, scade, tentativi, ultimo, giorno, inviati) VALUES (?, ?, ?, 0, ?, ?, ?)
    ON CONFLICT(uid) DO UPDATE SET hash = excluded.hash, scade = excluded.scade, tentativi = 0, ultimo = excluded.ultimo, giorno = excluded.giorno, inviati = excluded.inviati`)
    .bind(u.uid, await sha(u.uid + ":" + codice), ora + OTP_SCADENZA, ora, oggi, inviati + 1).run();
  return { ok: true };
}

async function otpVerifica(env, body) {
  if (!otpAttivo(env)) throw new Errore("Servizio non ancora attivo.", 503);
  const u = await utente(env, body.idToken);
  if (!u) throw new Errore("Utente non autorizzato", 401);
  if (u.verificato) return { ok: true };
  await env.DB.prepare(OTP_SCHEMA).run();
  const codice = String(body.codice || "").replace(/\D/g, "");
  const r = await env.DB.prepare("SELECT * FROM otp WHERE uid = ?").bind(u.uid).first();
  if (!r || !r.hash) throw new Errore("Chiedi prima un codice.");
  if (Date.now() > r.scade) throw new Errore("Il codice è scaduto. Chiedine uno nuovo.");
  if (r.tentativi >= OTP_TENTATIVI) throw new Errore("Troppi tentativi. Chiedi un nuovo codice.", 429);
  if ((await sha(u.uid + ":" + codice)) !== r.hash) {
    await env.DB.prepare("UPDATE otp SET tentativi = tentativi + 1 WHERE uid = ?").bind(u.uid).run();
    throw new Errore("Codice sbagliato. Controlla e riprova.");
  }
  await segnaVerificato(env, u.uid);
  await env.DB.prepare("UPDATE otp SET hash = NULL WHERE uid = ?").bind(u.uid).run();
  return { ok: true };
}

/* Segna l'email come confermata in Firebase con l'account di servizio */
const b64url = (buf) => btoa(typeof buf === "string" ? unescape(encodeURIComponent(buf)) : String.fromCharCode(...new Uint8Array(buf)))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function tokenGoogle(env) {
  const sa = JSON.parse(env.GOOGLE_SA);
  const now = Math.floor(Date.now() / 1000);
  const dati = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" })) + "." + b64url(JSON.stringify({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/identitytoolkit",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const firma = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(dati));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: dati + "." + b64url(firma) })
  });
  const d = await r.json().catch(() => ({}));
  if (!d.access_token) throw new Errore("Account di servizio Google non valido.", 500);
  return { token: d.access_token, progetto: sa.project_id };
}
async function segnaVerificato(env, uid) {
  const g = await tokenGoogle(env);
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${g.progetto}/accounts:update`, {
    method: "POST", headers: { "Authorization": `Bearer ${g.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ localId: uid, emailVerified: true })
  });
  if (!r.ok) throw new Errore("Non sono riuscito a confermare l'email. Riprova.", 502);
}

/* ---------------- Gestore (pagina riservata) ----------------
   Protetta da due chiavi:
   - password fissa, salvata come segreto ADMIN_PASSWORD su Cloudflare;
   - codice di 6 cifre che il bot pubblica (e spilla) nel gruppo Telegram ogni 12 ore.
   Dopo 5 tentativi sbagliati, l'IP è bloccato per 10 minuti. */
const GEST_BLOCCO = 10 * 60 * 1000, GEST_TENT_MAX = 5;
const randomToken = () => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");

async function gestNuovoCodice(env) {
  if (!env.TELEGRAM_TOKEN) return;
  await init(env);
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
  const codice = String(n).padStart(6, "0");
  const ora = Date.now();
  const scade = ora + 12 * 3600 * 1000 + 15 * 60 * 1000; // 12 ore + 15 min di tolleranza
  // togli dal pin il vecchio
  const vecchio = await env.DB.prepare("SELECT msgId FROM gestore_codice WHERE id = 1").first();
  if (vecchio && vecchio.msgId) {
    await fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/unpinChatMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: CONFIG.CHAT_ID, message_id: vecchio.msgId })
    }).catch(() => {});
  }
  const testo = `🔴🔴🔴 CODICE GESTORE 🔴🔴🔴\n\n*${codice}*\n\nValido 12 ore. Non condividere.\n下一个密码（12小时内有效）`;
  const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/sendMessage`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: CONFIG.CHAT_ID, text: testo, parse_mode: "Markdown" })
  });
  const d = await r.json().catch(() => ({}));
  const msgId = d && d.result && d.result.message_id;
  let pinErr = null;
  if (msgId) {
    const rp = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/pinChatMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: CONFIG.CHAT_ID, message_id: msgId, disable_notification: true })
    }).catch(() => null);
    if (rp) { const dp = await rp.json().catch(() => ({})); if (!dp.ok) pinErr = dp; }
  }
  await env.DB.prepare("INSERT INTO gestore_codice (id, codice, msgId, scade, creato) VALUES (1, ?1, ?2, ?3, ?4) ON CONFLICT(id) DO UPDATE SET codice = ?1, msgId = ?2, scade = ?3, creato = ?4")
    .bind(codice, msgId || null, scade, ora).run();
  return { sendStatus: r.status, sendOk: !!msgId, sendErr: msgId ? null : d, pinErr, chatId: CONFIG.CHAT_ID };
}

/* Tentativi sbagliati contati per ogni connessione: dopo 5 errori si aspetta 10 minuti (vale per l'accesso e per chiedere un codice nuovo),
   oppure si sblocca subito con un codice mandato nel gruppo Telegram. Dopo l'attesa o lo sblocco i tentativi ripartono da 5. */
async function gestBloccato(env, ip) {
  const bl = await env.DB.prepare("SELECT blocco FROM gestore_tent WHERE ip = ?").bind(ip).first();
  if (bl && bl.blocco > Date.now()) throw gestAttesa(bl.blocco);
}
const gestAttesa = (fino) => { const m = Math.max(1, Math.ceil((fino - Date.now()) / 60e3)); return new Errore(`Troppi tentativi sbagliati: aspetta ${m} ${m === 1 ? "minuto" : "minuti"} oppure fatti mandare un codice su Telegram.`, 429, { blocco: m }); };
/* Conta un errore e dice quanti tentativi restano. In un colpo solo, così tante richieste insieme contano tutte */
async function gestSbagliato(env, ip) {
  const ora = Date.now();
  const n = "CASE WHEN ultimo < ?2 - 86400000 OR (blocco > 0 AND blocco <= ?2) THEN 1 ELSE n + 1 END";
  const r = await env.DB.prepare(`INSERT INTO gestore_tent (ip, n, blocco, ultimo) VALUES (?1, 1, 0, ?2)
    ON CONFLICT(ip) DO UPDATE SET n = ${n}, blocco = CASE WHEN blocco > ?2 THEN blocco WHEN (${n}) >= ?3 THEN ?2 + ?4 ELSE 0 END, ultimo = ?2 RETURNING n, blocco`)
    .bind(ip, ora, GEST_TENT_MAX, GEST_BLOCCO).first();
  if (r && r.n === GEST_TENT_MAX) await allarmeGestore(env);
  if (r && r.blocco > ora) throw gestAttesa(r.blocco);
  return Math.max(0, GEST_TENT_MAX - ((r && r.n) || 1));
}
/* Sblocco con Telegram: il codice vale 10 minuti, solo per la connessione che l'ha chiesto. Non fa entrare: ridà solo i tentativi */
async function gestSblocca(env, body, ip) {
  const ora = Date.now(), cod = String(body.codice || "").replace(/\D/g, "");
  const bl = await env.DB.prepare("SELECT blocco FROM gestore_tent WHERE ip = ?").bind(ip).first();
  if (!bl || bl.blocco <= ora) return { ok: true, libero: true, restano: GEST_TENT_MAX };   // non è (più) bloccato
  const impronta = (c) => sha(`sblocco|${ip}|${c}|${env.TELEGRAM_TOKEN}`);
  if (!cod) {
    const c = await env.DB.prepare("SELECT scade, tent FROM gestore_sblocco WHERE ip = ?").bind(ip).first();
    if (c && c.scade > ora + 60e3 && c.tent < GEST_TENT_MAX) return { ok: true, mandato: true, gia: true };   // nel gruppo ce n'è già uno buono
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM ospiti_log WHERE ip = 'gestore|sblocco' AND quando > ?").bind(ora - 3600e3).first();
    if (n && n.n >= 6) throw new Errore("Chiesti troppi codici: aspetta che finiscano i 10 minuti.", 429);
    await segnaRichiesta(env, "gestore|sblocco");
    const nuovo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
    await env.DB.prepare("INSERT INTO gestore_sblocco (ip, codice, scade, tent) VALUES (?1, ?2, ?3, 0) ON CONFLICT(ip) DO UPDATE SET codice = ?2, scade = ?3, tent = 0").bind(ip, await impronta(nuovo), ora + GEST_BLOCCO).run();
    const arrivato = await tg(env, `🔓 CODICE PER SBLOCCARE IL GESTORE\n解锁码（管理页面）\n\n${nuovo}\n\nVale 10 minuti e serve solo a chi ha sbagliato troppe volte la password.\nSe non siete stati voi: non datelo a nessuno e avvisate Kevin.\n\n10 分钟内有效，只用于输错密码太多次后解锁。\n如果不是你们本人操作：不要告诉任何人，并通知 Kevin。`);
    if (!arrivato) { await env.DB.prepare("DELETE FROM gestore_sblocco WHERE ip = ?").bind(ip).run(); throw new Errore("Telegram in questo momento non risponde: riprova tra poco.", 502); }
    return { ok: true, mandato: true };
  }
  const r = await env.DB.prepare("UPDATE gestore_sblocco SET tent = tent + 1 WHERE ip = ? AND scade > ? AND tent < ? RETURNING codice, tent").bind(ip, ora, GEST_TENT_MAX).first();
  if (!r) throw new Errore("Questo codice non vale più: fattene mandare un altro.", 400, { nuovo: true });
  if (!uguali(r.codice, await impronta(cod))) throw new Errore(r.tent >= GEST_TENT_MAX ? "Codice sbagliato troppe volte: fattene mandare un altro." : "Codice sbagliato: guarda l'ultimo messaggio 🔓 nel gruppo.", 400, r.tent >= GEST_TENT_MAX ? { nuovo: true } : null);
  await env.DB.batch([env.DB.prepare("DELETE FROM gestore_tent WHERE ip = ?").bind(ip), env.DB.prepare("DELETE FROM gestore_sblocco WHERE ip = ?").bind(ip)]);
  return { ok: true, sbloccato: true, restano: GEST_TENT_MAX };
}
/* La password va bene anche se si copia con uno spazio o un a capo in fondo */
const gestPassword = (env, pw) => !!String(pw || "").trim() && uguali(String(pw).trim(), String(env.ADMIN_PASSWORD).trim());
/* Qualcuno insiste con password o codice sbagliati: lo diciamo nel gruppo */
const allarmeGestore = (env) => allarme(env, "gestore", `🚨 Qualcuno ha sbagliato ${GEST_TENT_MAX} volte la password o il codice del Gestore: bloccato per 10 minuti.\nSe non siete stati voi, ditelo subito a Kevin.\n\n🚨 有人连续 ${GEST_TENT_MAX} 次输错管理页面的密码或验证码，已锁定 10 分钟。\n如果不是你们，请马上告诉 Kevin。`);
const gestImpronta = (token) => sha("gestore|" + token); // nel database resta solo l'impronta: chi lo leggesse non potrebbe entrare
async function gestLogin(env, body, ip) {
  if (!env.ADMIN_PASSWORD) throw new Errore("Password gestore non impostata su Cloudflare. Aggiungi il segreto ADMIN_PASSWORD.", 503);
  await init(env);
  const ora = Date.now();
  await gestBloccato(env, ip);
  const cod = String(body.codice || "").replace(/\D/g, "");
  const codRow = await env.DB.prepare("SELECT * FROM gestore_codice WHERE id = 1").first();
  const okPw = gestPassword(env, body.password);
  const okCod = codRow && uguali(codRow.codice, cod) && codRow.scade > ora;
  if (!okPw || !okCod) {
    const restano = await gestSbagliato(env, ip);
    if (!codRow) throw new Errore("Codice gestore non ancora pubblicato. Riprova tra poco.", 401, { restano });
    throw new Errore(`Password o codice sbagliati. ${restano === 1 ? "Ti resta 1 tentativo." : `Ti restano ${restano} tentativi.`}`, 401, { restano });
  }
  await env.DB.prepare("DELETE FROM gestore_tent WHERE ip = ?").bind(ip).run();
  const token = randomToken();
  await env.DB.prepare("INSERT INTO gestore_sess (token, scade, creato, ip) VALUES (?, ?, ?, ?)").bind(await gestImpronta(token), codRow.scade, ora, ip).run();
  // pulizia sessioni vecchie
  await env.DB.prepare("DELETE FROM gestore_sess WHERE scade < ?").bind(ora).run();
  return { ok: true, token, scade: codRow.scade };
}

async function gestVerifica(env, body) {
  const t = String(body.token || "");
  if (!t) throw new Errore("Accesso scaduto. Rientra.", 401);
  const r = await env.DB.prepare("SELECT * FROM gestore_sess WHERE token = ?").bind(await gestImpronta(t)).first();
  if (!r || r.scade < Date.now()) throw new Errore("Accesso scaduto. Rientra.", 401);
  return r;
}

async function gestDati(env, body) {
  await gestVerifica(env, body);
  await init(env);
  const oggi = new Date().toISOString().slice(0, 10);
  const da = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10); // anche i giorni passati, per il calendario
  const [prenot, ordini, follower, eventi] = await Promise.all([
    env.DB.prepare("SELECT id, nome, telefono, data, ora, persone, email, stato, creato, note FROM prenot WHERE data >= ? AND stato IN ('confermata', 'annullata_ristorante') ORDER BY data, ora LIMIT 300").bind(da).all(),
    env.DB.prepare("SELECT id, nome, telefono, ora, data, totale, email, stato, creato, righe, modo, indirizzo, zona, note, sconto, consegna, pagato, rimborso FROM ordini WHERE COALESCE(data, substr(creato, 1, 10)) >= ? ORDER BY COALESCE(data, substr(creato, 1, 10)), ora LIMIT 300").bind(da).all(),
    env.DB.prepare("SELECT f.id, f.codice, f.username, f.piattaforma, f.creato, p.nome AS daChi FROM follow f LEFT JOIN promoter p ON p.codice = f.codice WHERE f.stato = 'attesa' ORDER BY f.id DESC LIMIT 100").all(),
    env.DB.prepare("SELECT id, nome, descrizione, sconto, etichetta, dal, al FROM eventi WHERE eliminato = 0 AND (al IS NULL OR al = '' OR al >= ?) ORDER BY dal, id").bind(oggi).all()
  ]);
  const rec = await env.DB.prepare("SELECT id, creato, risposte, testo, lingua FROM recensioni ORDER BY id DESC LIMIT 200").all().catch(() => ({ results: [] }));
  const seg = await env.DB.prepare("SELECT codice, stato, creato, usato, uid, premio FROM coupon WHERE tipo = 'segui' ORDER BY creato DESC LIMIT 200").all().catch(() => ({ results: [] }));
  await aggiornaStorico(env).catch(() => {});
  const cl = await env.DB.prepare("SELECT * FROM collab ORDER BY al DESC, id DESC").all().catch(() => ({ results: [] }));
  const collab = []; for (const c of cl.results || []) collab.push(await collabRiepilogo(env, c));
  const storico = await env.DB.prepare("SELECT giorno, visite, ritorni, ordini, incasso, consegne, ritiri, annullati, prenot, persone, pers_pranzo, pers_cena FROM storico ORDER BY giorno").all().catch(() => ({ results: [] }));
  const carta = CARTA ? { regole: CARTA, ...(await env.DB.prepare("SELECT COUNT(*) AS clienti, COALESCE(SUM(totale), 0) AS timbri, COALESCE(SUM(bibite), 0) AS bibite, COALESCE(SUM(sconti), 0) AS sconti FROM carta").first().catch(() => ({}))) } : null;
  return { ok: true, carta, prenot: prenot.results || [], ordini: ordini.results || [], follower: follower.results || [], eventi: eventi.results || [], visite: await statVisite(env).catch(() => null), locandine: await statLocandine(env).catch(() => null), storico: storico.results || [], collab, recensioni: rec.results || [], seguaci: (seg.results || []).map((x) => ({ codice: x.codice, stato: x.stato, creato: x.creato, usato: x.usato, profili: profiliSegui(x.uid) })) };
}

/* ---------------- 💶 Soldi: incassi del sito e bonifici di Stripe ----------------
   Gli incassi vengono dallo storico (contano il giorno in cui è arrivato l'ordine, senza quelli annullati). I tavoli del ristorante non passano dal sito.
   Da Stripe si LEGGE soltanto: saldo, movimenti e bonifici. Alla chiave servono due permessi di sola lettura: rak_balance_read e rak_payout_read. */
let soldiVisti = { t: 0, d: null };
const giornoUTC = (s) => new Date((Number(s) || 0) * 1000).toISOString().slice(0, 10);   // Stripe dà le date dei bonifici come mezzanotte UTC
async function leggiStripe(env, percorso) {
  const r = await fetch((env.STRIPE_API || "https://api.stripe.com/v1") + percorso, { signal: AbortSignal.timeout(10000), headers: { Authorization: "Bearer " + chiaveStripe(env), "Stripe-Version": "2024-06-20" } });
  const d = await r.json().catch(() => ({}));
  if (r.ok) return d;
  const m = String((d.error && d.error.message) || ""), e = new Error("Stripe " + r.status);
  if (r.status === 403 || /required permissions/i.test(m)) e.permessi = m.match(/rak_[a-z_]+/g) || [];   // solo i nomi dei permessi: nel messaggio c'è anche un pezzo della chiave
  throw e;
}
async function movimentiStripe(env) {
  const da = Math.floor(Date.now() / 1000) - 40 * 86400, l = [];
  for (let i = 0, dopo = ""; i < 5; i++) {
    const x = await leggiStripe(env, `/balance_transactions?limit=100&created%5Bgte%5D=${da}${dopo}`), d = x.data || [];
    l.push(...d); if (!x.has_more || !d.length) return { l, tutto: true };
    dopo = "&starting_after=" + encodeURIComponent(d[d.length - 1].id);
  }
  return { l, tutto: false };
}
async function soldiStripe(env) {
  if (!PAGAMENTO_ONLINE || !pagamentiAttivi(env)) return { attivo: false };
  if (soldiVisti.d && Date.now() - soldiVisti.t < 60e3) return soldiVisti.d;
  const [B, P, M] = await Promise.allSettled([leggiStripe(env, "/balance"), leggiStripe(env, "/payouts?limit=20"), movimentiStripe(env)]);
  const rotti = [B, P, M].filter((x) => x.status === "rejected").map((x) => x.reason), euroC = (c) => Math.round(c) / 100, eurDi = (l) => (l || []).filter((x) => x.currency === "eur").reduce((a, x) => a + (Number(x.amount) || 0), 0);
  const senza = rotti.filter((e) => e.permessi), mancano = [...new Set(senza.flatMap((e) => e.permessi))];
  if (senza.length && !mancano.length) mancano.push("rak_balance_read", "rak_payout_read");
  const d = { attivo: true, prova: pagamentiProva(env), mancano, errore: rotti.length > senza.length };
  const inAttesa = {}, mese = giornoOraRoma().giorno.slice(0, 7), m = { incassati: 0, n: 0, commissioni: 0, rimborsi: 0 };
  if (M.status === "fulfilled") {
    for (const t of M.value.l) {
      if (t.currency !== "eur") continue;
      const netto = Number(t.net) || 0, lordo = Number(t.amount) || 0, paga = t.type === "charge" || t.type === "payment";
      if (t.status === "pending" && t.type !== "payout") { const g = giornoUTC(t.available_on), x = (inAttesa[g] = inAttesa[g] || { c: 0, n: 0 }); x.c += netto; if (paga) x.n++; }
      if (giornoOraRoma(new Date(t.created * 1000)).giorno.slice(0, 7) !== mese) continue;
      m.commissioni += Number(t.fee) || 0;
      if (paga) { m.incassati += lordo; m.n++; } else if (/refund/.test(t.type) && !/fee/.test(t.type)) m.rimborsi -= lordo; else if (/_fee$/.test(t.type)) m.commissioni -= lordo;
    }
    d.mese = { incassati: euroC(m.incassati), n: m.n, commissioni: euroC(m.commissioni), rimborsi: euroC(m.rimborsi) }; d.parziale = !M.value.tutto;
  }
  const gruppi = Object.entries(inAttesa).filter(([, x]) => x.c || x.n).sort((a, b) => a[0].localeCompare(b[0]));
  let sospesi = gruppi.reduce((a, [, x]) => a + x.c, 0), pronti = 0;
  if (B.status === "fulfilled") {
    pronti = eurDi(B.value.available);
    const resto = eurDi(B.value.pending) - sospesi; sospesi += resto;   // movimenti che non abbiamo letto uno per uno: si mostrano senza giorno
    if (resto) d.altri = euroC(resto);
  }
  d.attesa = gruppi.map(([g, x]) => ({ g, euro: euroC(x.c), n: x.n })); d.pronti = euroC(pronti);
  if (P.status === "fulfilled") {
    const bon = (P.value.data || []).filter((x) => x.currency === "eur").map((x) => ({ g: giornoUTC(x.arrival_date), c: Number(x.amount) || 0, s: x.status }));
    const lista = (f, su) => bon.filter(f).sort((a, b) => su * a.g.localeCompare(b.g)).map((x) => ({ g: x.g, euro: euroC(x.c) }));
    d.viaggio = lista((x) => x.s === "pending" || x.s === "in_transit", 1); d.arrivati = lista((x) => x.s === "paid", -1).slice(0, 8);
    d.falliti = lista((x) => x.s === "failed" && x.g >= piuGiorni(giornoOraRoma().giorno, -40), -1);
    sospesi += bon.filter((x) => x.s === "pending" || x.s === "in_transit").reduce((a, x) => a + x.c, 0);
  }
  if (B.status === "fulfilled") d.totale = euroC(pronti + sospesi);
  if (!d.errore) soldiVisti = { t: Date.now(), d };
  return d;
}
async function gestSoldi(env, body) {
  await gestVerifica(env, body);
  await aggiornaStorico(env).catch(() => {});
  const oggi = giornoOraRoma().giorno, sett = piuGiorni(oggi, -((new Date(oggi + "T12:00:00Z").getUTCDay() + 6) % 7)), mese = oggi.slice(0, 7) + "-01", fineScorso = piuGiorni(mese, -1), scorso = fineScorso.slice(0, 7) + "-01", da30 = piuGiorni(oggi, -29);
  const [r, dr, stripeD] = await Promise.all([
    env.DB.prepare("SELECT giorno, ordini, incasso, online, rimb, rimb_n, pers_pranzo, pers_cena FROM storico WHERE giorno >= ? ORDER BY giorno").bind(scorso < da30 ? scorso : da30).all(),
    env.DB.prepare("SELECT COUNT(*) AS n, SUM(pagato) AS e FROM ordini WHERE stato LIKE 'annullat%' AND pagato > 0 AND rimborso IS NULL").first(),
    soldiStripe(env).catch(() => ({ attivo: true, errore: true, mancano: [] }))
  ]);
  const righe = r.results || [], cent = (x) => Math.round((Number(x) || 0) * 100);
  const periodo = (da, a) => {
    const x = { tot: 0, on: 0, n: 0, rb: 0, rn: 0 };
    for (const g of righe) if (g.giorno >= da && g.giorno <= a) { x.tot += cent(g.incasso); x.on += cent(g.online); x.n += g.ordini || 0; x.rb += cent(g.rimb); x.rn += g.rimb_n || 0; }
    return { tot: x.tot / 100, online: x.on / 100, cassa: (x.tot - x.on) / 100, n: x.n, rimb: x.rb / 100, rimbN: x.rn };
  };
  const per = Object.fromEntries(righe.map((g) => [g.giorno, g])), giorni = [];
  for (let i = 0; i < 30; i++) { const g = piuGiorni(da30, i), x = per[g] || {}; giorni.push({ g, tot: cent(x.incasso) / 100, online: cent(x.online) / 100, n: x.ordini || 0 }); }
  const tav = righe.filter((g) => g.giorno >= mese), pr = tav.reduce((a, g) => a + (g.pers_pranzo || 0), 0), ce = tav.reduce((a, g) => a + (g.pers_cena || 0), 0);
  return { ok: true, oggi, periodi: { oggi: periodo(oggi, oggi), settimana: periodo(sett, oggi), mese: periodo(mese, oggi), scorso: periodo(scorso, fineScorso) }, giorni,
    tavoli: { persone: pr + ce, stima: pr * 20 + ce * 30 }, daRimborsare: dr && dr.n ? { n: dr.n, euro: cent(dr.e) / 100 } : null, stripe: stripeD };
}

/* ===== Collaborazioni ===== */
const collabHash = (env, pw) => sha("collab|" + String(pw).trim().toLowerCase() + "|" + env.TELEGRAM_TOKEN);
const collabPassword = () => { const A = "abcdefghjkmnpqrstuvwxyz23456789", r = crypto.getRandomValues(new Uint8Array(8)); const t = [...r].map((x) => A[x % A.length]).join(""); return t.slice(0, 4) + "-" + t.slice(4); };
async function collabCodice(env, nome) {
  const base = (String(nome).normalize("NFD").replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 6) || "YUGO");
  for (let i = 0; i < 30; i++) {
    const c = base + String(crypto.getRandomValues(new Uint16Array(1))[0] % 90 + 10);
    if (!(await env.DB.prepare("SELECT 1 FROM collab WHERE codice = ?").bind(c).first())) return c;
  }
  throw new Errore("Non riesco a creare il codice, riprova.");
}
async function collabRiepilogo(env, c, soloContati) {
  const u = await env.DB.prepare("SELECT id, giorno, importo, persone, guad, nota, contato, ordine FROM collab_uso WHERE collab_id = ? ORDER BY giorno DESC, id DESC").bind(c.id).all();
  const tutti = u.results || [], usi = soloContati ? tutti.filter((x) => x.contato !== 0) : tutti;
  const oggi = giornoOraRoma().giorno;
  return { id: c.id, nome: c.nome, codice: c.codice, perc: c.perc, dal: c.dal, al: c.al, attiva: oggi >= c.dal && oggi <= c.al, note: c.note || "", sconto: c.sconto || 0, conta: c.conta == null ? 10 : c.conta,
    nonContati: tutti.filter((x) => x.contato === 0).length,
    visite: usi.length, persone: usi.reduce((a, x) => a + (x.persone || 0), 0), importo: Math.round(usi.reduce((a, x) => a + x.importo, 0) * 100) / 100,
    guadagno: Math.round(usi.reduce((a, x) => a + x.guad, 0) * 100) / 100, usi };
}
/* codice creatore scritto dal cliente: deve esistere ed essere attivo in quel giorno (il nome non lo diciamo) */
async function collabValido(env, codice, giorno) {
  const k = String(codice || "").trim().toUpperCase().replace(/\s+/g, "");
  const c = k ? await env.DB.prepare("SELECT * FROM collab WHERE codice = ?").bind(k).first() : null;
  if (!c || giorno < c.dal || giorno > c.al) throw new Errore("Codice creatore non valido.");
  return c;
}
/* registra un cliente portato dal collaboratore. Su ogni 10 clienti ne contano solo «conta» (es. 6): gli altri restano a noi */
async function collabRegistra(env, c, { giorno, importo, persone, nota, ordine }) {
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM collab_uso WHERE collab_id = ?").bind(c.id).first();
  const contato = ((n && n.n) || 0) % 10 < (c.conta == null ? 10 : c.conta) ? 1 : 0;
  const guad = contato ? Math.round(importo * c.perc) / 100 : 0;
  await env.DB.prepare("INSERT INTO collab_uso (collab_id, giorno, importo, persone, guad, nota, creato, ordine, contato) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(c.id, giorno, importo, persone, guad, nota || null, adessoISO(), ordine || null, contato).run();
  return { guad, contato };
}
async function collabVerifica(env, body, ip) {
  await init(env);
  const ora = Date.now();
  const bl = await env.DB.prepare("SELECT * FROM collab_tent WHERE ip = ?").bind("v:" + ip).first();
  if (bl && bl.blocco > ora) throw new Errore("Troppi tentativi. Riprova tra 15 minuti.", 429);
  try {
    const c = await collabValido(env, body.codice, /^\d{4}-\d{2}-\d{2}$/.test(body.data || "") ? body.data : giornoOraRoma().giorno);
    return { ok: true, codice: c.codice, sconto: c.sconto || 0 };
  } catch (e) {
    const n = ((bl && bl.n) || 0) + 1;
    await env.DB.prepare("INSERT INTO collab_tent (ip, n, blocco) VALUES (?1, ?2, ?3) ON CONFLICT(ip) DO UPDATE SET n = ?2, blocco = ?3").bind("v:" + ip, n >= 10 ? 0 : n, n >= 10 ? ora + 15 * 60e3 : 0).run();
    throw e;
  }
}
/* la pagina del collaboratore: entra solo con la sua password e vede i suoi numeri (niente dati dei clienti) */
async function collabDati(env, body, ip) {
  await init(env);
  const ora = Date.now();
  const bl = await env.DB.prepare("SELECT * FROM collab_tent WHERE ip = ?").bind(ip).first();
  if (bl && bl.blocco > ora) throw new Errore("Troppi tentativi. Riprova tra 15 minuti.", 429);
  const pw = String(body.password || "").trim();
  const c = pw.length >= 6 ? await env.DB.prepare("SELECT * FROM collab WHERE pass = ?").bind(await collabHash(env, pw)).first() : null;
  if (!c) {
    const n = ((bl && bl.n) || 0) + 1;
    await env.DB.prepare("INSERT INTO collab_tent (ip, n, blocco) VALUES (?1, ?2, ?3) ON CONFLICT(ip) DO UPDATE SET n = ?2, blocco = ?3").bind(ip, n >= 8 ? 0 : n, n >= 8 ? ora + 15 * 60e3 : 0).run();
    throw new Errore("Password sbagliata.", 401);
  }
  await env.DB.prepare("DELETE FROM collab_tent WHERE ip = ?").bind(ip).run();
  const r = await collabRiepilogo(env, c, true);
  delete r.conta; delete r.nonContati;
  r.usi = r.usi.map(({ giorno, persone, guad }) => ({ giorno, persone, guad }));
  delete r.id; delete r.note; delete r.importo;   // al collaboratore non diciamo quanto hanno speso
  return { ok: true, collab: r };
}

async function gestAzione(env, body) {
  await gestVerifica(env, body);
  await init(env);
  const az = String(body.azione || "");
  const id = parseInt(body.id, 10);
  if (az === "collab-nuova") {
    const nome = pulisci(body.nome, 60); if (!nome) throw new Errore("Scrivi il nome della persona.");
    const perc = Math.round(Number(String(body.perc).replace(",", ".")) * 100) / 100;
    if (!(perc > 0 && perc <= 50)) throw new Errore("Percentuale non valida.");
    const dal = /^\d{4}-\d{2}-\d{2}$/.test(body.dal) ? body.dal : giornoOraRoma().giorno;
    const al = /^\d{4}-\d{2}-\d{2}$/.test(body.al) ? body.al : null;
    if (!al || al < dal) throw new Errore("Scegli fino a quando dura la collaborazione.");
    const sconto = Math.max(0, Math.min(100, Math.round(Number(String(body.sconto || 0).replace(",", ".")) * 100) / 100 || 0));
    const conta = Math.max(1, Math.min(10, parseInt(body.conta, 10) || 10));
    const codice = await collabCodice(env, nome), password = collabPassword();
    await env.DB.prepare("INSERT INTO collab (nome, codice, pass, perc, dal, al, creato, note, sconto, conta) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(nome, codice, await collabHash(env, password), perc, dal, al, adessoISO(), pulisci(body.note, 200), sconto, conta).run();
    return { ok: true, codice, password, nome };   // la password si vede solo adesso: nel database resta solo cifrata
  }
  if (az === "collab-password") {
    const c = await env.DB.prepare("SELECT * FROM collab WHERE id = ?").bind(id).first(); if (!c) throw new Errore("Collaborazione non trovata.", 404);
    const password = collabPassword();
    await env.DB.prepare("UPDATE collab SET pass = ? WHERE id = ?").bind(await collabHash(env, password), id).run();
    return { ok: true, codice: c.codice, password, nome: c.nome };
  }
  if (az === "collab-modifica") {
    const c = await env.DB.prepare("SELECT * FROM collab WHERE id = ?").bind(id).first(); if (!c) throw new Errore("Collaborazione non trovata.", 404);
    const al = /^\d{4}-\d{2}-\d{2}$/.test(body.al) ? body.al : c.al;
    const dal = /^\d{4}-\d{2}-\d{2}$/.test(body.dal) ? body.dal : c.dal;
    if (al < dal) throw new Errore("La fine deve essere dopo l'inizio.");
    const perc = body.perc != null && body.perc !== "" ? Math.round(Number(String(body.perc).replace(",", ".")) * 100) / 100 : c.perc;
    if (!(perc > 0 && perc <= 50)) throw new Errore("Percentuale non valida.");
    const sconto = body.sconto != null && body.sconto !== "" ? Math.max(0, Math.min(100, Math.round(Number(String(body.sconto).replace(",", ".")) * 100) / 100 || 0)) : (c.sconto || 0);
    const conta = body.conta != null && body.conta !== "" ? Math.max(1, Math.min(10, parseInt(body.conta, 10) || 10)) : (c.conta == null ? 10 : c.conta);
    await env.DB.prepare("UPDATE collab SET dal = ?, al = ?, perc = ?, sconto = ?, conta = ? WHERE id = ?").bind(dal, al, perc, sconto, conta, id).run();
    return { ok: true };
  }
  if (az === "collab-elimina") {
    await env.DB.prepare("DELETE FROM collab_uso WHERE collab_id = ?").bind(id).run();
    await env.DB.prepare("DELETE FROM collab WHERE id = ?").bind(id).run();
    return { ok: true };
  }
  if (az === "collab-uso") {   // un cliente è arrivato con il codice: conto pagato e persone
    const codice = String(body.codice || "").trim().toUpperCase().replace(/\s+/g, "");
    const c = await env.DB.prepare("SELECT * FROM collab WHERE codice = ?").bind(codice).first();
    if (!c) throw new Errore(`Il codice ${codice || "?"} non esiste.`, 404);
    const giorno = /^\d{4}-\d{2}-\d{2}$/.test(body.giorno) ? body.giorno : giornoOraRoma().giorno;
    if (giorno < c.dal || giorno > c.al) throw new Errore(`La collaborazione con ${c.nome} vale dal ${c.dal.split("-").reverse().join("/")} al ${c.al.split("-").reverse().join("/")}.`);
    const importo = Math.round(Number(String(body.importo).replace(",", ".")) * 100) / 100;
    if (!(importo > 0 && importo < 5000)) throw new Errore("Scrivi quanto ha speso (il conto).");
    const persone = Math.max(1, Math.min(50, parseInt(body.persone, 10) || 1));
    const { guad, contato } = await collabRegistra(env, c, { giorno, importo, persone, nota: pulisci(body.nota, 120) });
    return { ok: true, nome: c.nome, guad, perc: c.perc, contato };
  }
  if (az === "locandina-nome") {   // «la numero 7 è all'Hotel tal dei tali»; nome vuoto = si toglie
    const posto = postoDi(body.posto), nome = pulisci(body.nome, 60);
    if (!posto) throw new Errore("Scrivi il numero della locandina.");
    if (nome) await env.DB.prepare("INSERT INTO locandine_posti (posto, nome, creato) VALUES (?1, ?2, ?3) ON CONFLICT (posto) DO UPDATE SET nome = ?2").bind(posto, nome, adessoISO()).run();
    else await env.DB.prepare("DELETE FROM locandine_posti WHERE posto = ?").bind(posto).run();
    return { ok: true, messaggio: nome ? "Nome salvato" : "Nome tolto" };
  }
  if (az === "collab-uso-elimina") {
    await env.DB.prepare("DELETE FROM collab_uso WHERE id = ?").bind(id).run();
    return { ok: true };
  }
  if (az === "prenot-annulla") {
    const r = await env.DB.prepare("SELECT * FROM prenot WHERE id = ?").bind(id).first();
    if (!r) throw new Errore("Prenotazione non trovata.", 404);
    if (/annullat/.test(r.stato || "")) return { ok: true, gia: true }; // già annullata: niente doppi avvisi
    await env.DB.prepare("UPDATE prenot SET stato = 'annullata_ristorante' WHERE id = ?").bind(id).run();
    await locandinaTogli(env, "prenot", id).catch(() => {});
    await avvisaCliente(env, r.email, "it", false, `${r.data.split("-").reverse().join("/")} ${r.ora}`);
    await notifica(env, r.uid, "Prenotazione annullata", `Il ristorante ha annullato la tua prenotazione del ${r.data.split("-").reverse().join("/")} alle ${r.ora}. Per info: 0185 177 1400.`);
    await tg(env, testoModifica(r, false, null));
    return { ok: true };
  }
  if (az === "prenot-cambia") {
    const nuovaOra = String(body.ora || "").match(/^\d{2}:\d{2}$/) ? body.ora : null;
    if (!nuovaOra) throw new Errore("Orario non valido.", 400);
    const r = await env.DB.prepare("SELECT * FROM prenot WHERE id = ?").bind(id).first();
    if (!r) throw new Errore("Prenotazione non trovata.", 404);
    if (r.ora === nuovaOra) return { ok: true, gia: true }; // stesso orario: niente doppi avvisi
    await env.DB.prepare("UPDATE prenot SET oraPrima = COALESCE(oraPrima, ora), ora = ? WHERE id = ?").bind(nuovaOra, id).run();
    await notifica(env, r.uid, "Orario cambiato", `La tua prenotazione del ${r.data.split("-").reverse().join("/")} è stata spostata alle ${nuovaOra}.`);
    await tg(env, testoModifica(r, false, nuovaOra));
    return { ok: true };
  }
  if (az === "ordine-consegna") return await confermaConsegna(env, id, Number(body.costo));
  if (az === "rimborsi-fatti") {   // 💶 Soldi: rimborsi non riusciti che il ristorante ha poi fatto a mano su Stripe
    await env.DB.prepare("UPDATE ordini SET rimborso = 'a mano' WHERE stato LIKE 'annullat%' AND pagato > 0 AND rimborso IS NULL").run();
    return { ok: true, messaggio: "Segnato: rimborso fatto." };
  }
  if (az === "ordine-annulla") {
    const r = await env.DB.prepare("SELECT * FROM ordini WHERE id = ?").bind(id).first();
    if (!r) throw new Errore("Ordine non trovato.", 404);
    if (/annullat/.test(r.stato || "")) return { ok: true, gia: true };
    await env.DB.prepare("UPDATE ordini SET stato = 'annullata_ristorante' WHERE id = ?").bind(id).run();
    await ridaiSconto(env, id);
    const rimb = await rimborsa(env, r);
    await avvisaCliente(env, r.email, r.lang || "it", true, `n. ${id}${r.ora ? " (" + r.ora + ")" : ""}`);
    await notifica(env, r.uid, "Ordine annullato", testoAnnullato(id, rimb), { url: "./#home", tag: "ordine-" + id });
    await tg(env, testoModifica(r, true, null) + (rimb ? `\n\n${rimb.it}\n${rimb.zh}` : ""), CONFIG.CHAT_ORDINI || CONFIG.CHAT_ID);
    return { ok: true, ...(rimb ? { rimborso: rimb.ok, messaggio: rimb.it } : {}) };
  }
  if (az === "ordine-cambia") {
    const nuovaOra = String(body.ora || "").match(/^\d{2}:\d{2}$/) ? body.ora : null;
    if (!nuovaOra) throw new Errore("Orario non valido.", 400);
    const r = await env.DB.prepare("SELECT * FROM ordini WHERE id = ?").bind(id).first();
    if (!r) throw new Errore("Ordine non trovato.", 404);
    if (r.ora === nuovaOra) return { ok: true, gia: true };
    await env.DB.prepare("UPDATE ordini SET oraPrima = COALESCE(oraPrima, ora), ora = ? WHERE id = ?").bind(nuovaOra, id).run();
    await notifica(env, r.uid, "Orario cambiato", `Il tuo ordine n. ${id} arriva alle ${nuovaOra}.`);
    await tg(env, testoModifica(r, true, nuovaOra), CONFIG.CHAT_ORDINI || CONFIG.CHAT_ID);
    return { ok: true };
  }
  if (az === "follow-ok" || az === "follow-no") {
    const f = await env.DB.prepare("SELECT * FROM follow WHERE id = ?").bind(id).first();
    if (!f) throw new Errore("Segnalazione non trovata.", 404);
    if (f.stato !== "attesa") throw new Errore(`Già ${f.stato}.`, 400);
    const nuovo = az === "follow-ok" ? "ok" : "no";
    await env.DB.prepare("UPDATE follow SET stato = ?, deciso = ? WHERE id = ?").bind(nuovo, adessoISO(), id).run();
    return { ok: true };
  }
  if (az === "coupon-cerca") {
    const codice = String(body.codice || "").replace(/\D/g, "");
    if (!codice) throw new Errore("Scrivi il codice del coupon.", 400);
    const c = await env.DB.prepare("SELECT c.*, p.nome, p.telefono, p.codice AS invito FROM coupon c LEFT JOIN promoter p ON p.id = c.promoter_id WHERE c.codice = ?").bind(codice).first();
    if (!c) return { ok: true, coupon: null };
    if (c.tipo === "segui") {
      const pr = profiliSegui(c.uid);
      return { ok: true, oggi: { ok: true }, coupon: { codice: c.codice, stato: c.stato, livello: 0, premio: c.premio, tipo: "segui", condizione: `Controlla che ci segua: ${testoProfili(pr)}`, giorni: "Tutti i giorni, una volta sola", nome: "", telefono: "", invito: "", usato: c.usato, creato: c.creato, profili: pr } };
    }
    if (c.tipo === "benvenuto") {
      const att = promoScontiAttiva();
      return { ok: true, oggi: att ? { ok: true } : { ok: false, motivo: "Buono scaduto: valeva dal 6 al 30 novembre." },
        coupon: { codice: c.codice, stato: c.stato, livello: 0, premio: `${PROMO_SCONTI.benvenuto}% di sconto sul conto (benvenuto, una volta sola)`, tipo: "benvenuto", condizione: "", giorni: "Tutti i giorni fino al 30 novembre", nome: "", telefono: "", invito: "", usato: c.usato, creato: c.creato } };
    }
    const premio = c.premio || ((CONFIG && CONFIG.PREMI) || [])[c.livello - 1] || `livello ${c.livello}`;
    const k = condDi(c.livello, c.tipo || "");
    return { ok: true, oggi: couponOggi(), coupon: { codice: c.codice, stato: c.stato, livello: c.livello, premio, tipo: c.tipo || "", condizione: k ? COND[k] : "", giorni: GIORNI_COUPON, nome: c.nome, telefono: c.telefono, invito: c.invito, usato: c.usato, creato: c.creato } };
  }
  if (az === "evento-aggiungi") {
    const t = (s, m) => String(s || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, m);
    const nome = t(body.nome, 120), dal = /^\d{4}-\d{2}-\d{2}$/.test(body.dal) ? body.dal : null, al = /^\d{4}-\d{2}-\d{2}$/.test(body.al) ? body.al : null;
    if (!nome) throw new Errore("Scrivi il nome dell'evento.", 400);
    if (!dal || !al) throw new Errore("Scegli le date: da quando a quando.", 400);
    if (al < dal) throw new Errore("La data di fine è prima di quella di inizio.", 400);
    await env.DB.prepare("INSERT INTO eventi (nome, descrizione, sconto, etichetta, dal, al, creato) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(nome, t(body.descrizione, 600), t(body.sconto, 60), t(body.etichetta, 30) || null, dal, al, adessoISO()).run();
    return { ok: true };
  }
  if (az === "evento-elimina") {
    await env.DB.prepare("UPDATE eventi SET eliminato = 1 WHERE id = ?").bind(id).run();
    return { ok: true };
  }
  if (az === "coupon-usato") {
    const codice = String(body.codice || "").replace(/\D/g, "");
    const tc = await env.DB.prepare("SELECT tipo FROM coupon WHERE codice = ?").bind(codice).first();
    const oggi = tc && tc.tipo === "segui" ? { ok: true } : tc && tc.tipo === "benvenuto" ? (promoScontiAttiva() ? { ok: true } : { ok: false, motivo: "Buono scaduto." }) : couponOggi();
    if (!oggi.ok) throw new Errore(oggi.motivo, 400);
    const r = await env.DB.prepare("UPDATE coupon SET stato = 'usato', usato = ? WHERE codice = ? AND stato = 'valido'").bind(adessoISO(), codice).run();
    if (!r.meta || r.meta.changes !== 1) throw new Errore("Coupon già usato o non valido.", 400);
    return { ok: true };
  }
  throw new Errore("Azione sconosciuta.", 400);
}

/* ---------------- eventi pubblici, stato per il cliente ---------------- */
async function eventiPubblici(env) {
  await init(env);
  const oggi = new Date().toISOString().slice(0, 10);
  const r = await env.DB.prepare("SELECT id, nome, descrizione, sconto, etichetta, dal, al FROM eventi WHERE eliminato = 0 AND (al IS NULL OR al = '' OR al >= ?) ORDER BY dal, id LIMIT 20").bind(oggi).all();
  return { ok: true, eventi: r.results || [] };
}
async function miei(env, body) {
  const u = await utente(env, body.idToken);
  if (!u) throw new Errore("Utente non autorizzato", 401);
  const da = new Date(Date.now() - 30 * 86400e3).toISOString();
  const [p, o] = await Promise.all([
    env.DB.prepare("SELECT doc, stato, ora, oraPrima FROM prenot WHERE uid = ? AND doc IS NOT NULL").bind(u.uid).all(),
    env.DB.prepare("SELECT id, stato, ora, oraPrima, data, totale, creato, pagato, rimborso FROM ordini WHERE uid = ? AND creato > ? AND (nascosto IS NULL OR nascosto = 0) ORDER BY id DESC LIMIT 20").bind(u.uid, da).all()
  ]);
  return { ok: true, prenot: p.results || [], ordini: o.results || [] };
}
async function nascondiOrdine(env, body) {
  const u = await utente(env, body.idToken);
  if (!u) throw new Errore("Utente non autorizzato", 401);
  await env.DB.prepare("UPDATE ordini SET nascosto = 1 WHERE id = ? AND uid = ?").bind(parseInt(body.id, 10), u.uid).run();
  return { ok: true };
}

/* ---------------- notifiche push sul telefono del cliente (Web Push, chiavi VAPID salvate nel D1) ---------------- */
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deb64u = (s) => Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/") + "===".slice((String(s).length + 3) % 4)), (c) => c.charCodeAt(0));
const unisci = (...a) => { const n = a.reduce((s, x) => s + x.length, 0), out = new Uint8Array(n); let i = 0; for (const x of a) { out.set(x, i); i += x.length; } return out; };
const TE = new TextEncoder();
const PUSH_OK = /^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)\//i; // Android/Chrome, Firefox, iPhone, Windows
async function vapid(env) {
  await init(env);
  const r = await env.DB.prepare("SELECT valore FROM chiavi WHERE nome = 'vapid'").first();
  if (r) return JSON.parse(r.valore);
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const v = { pub: b64u(await crypto.subtle.exportKey("raw", k.publicKey)), priv: await crypto.subtle.exportKey("jwk", k.privateKey) };
  await env.DB.prepare("INSERT OR IGNORE INTO chiavi (nome, valore) VALUES ('vapid', ?)").bind(JSON.stringify(v)).run();
  const r2 = await env.DB.prepare("SELECT valore FROM chiavi WHERE nome = 'vapid'").first();
  return JSON.parse(r2.valore);
}
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}
async function inviaPush(env, sub, dati) {
  const v = await vapid(env);
  const uaPub = deb64u(sub.p256dh), auth = deb64u(sub.auth);
  const eph = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(auth, shared, unisci(TE.encode("WebPush: info\0"), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, TE.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, TE.encode("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cifrato = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, unisci(TE.encode(JSON.stringify(dati)), new Uint8Array([2]))));
  const corpo = unisci(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([asPub.length]), asPub, cifrato);
  // firma VAPID (JWT ES256)
  const aud = new URL(sub.endpoint).origin;
  const testa = b64u(TE.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64u(TE.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "mailto:yugosestri@gmail.com" })));
  const chiave = await crypto.subtle.importKey("jwk", v.priv, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const firma = b64u(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, chiave, TE.encode(`${testa}.${claims}`)));
  return fetch(sub.endpoint, { method: "POST", body: corpo, headers: {
    "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high",
    Authorization: `vapid t=${testa}.${claims}.${firma}, k=${v.pub}` } });
}
/* Il telefono non riceve più (app tolta o permesso tolto): dimentichiamo l'iscrizione e il promemoria */
const pushVia = (env, endpoint) => env.DB.batch([env.DB.prepare("DELETE FROM push_sub WHERE endpoint = ?").bind(endpoint), env.DB.prepare("DELETE FROM voglia WHERE endpoint = ?").bind(endpoint)]);
async function notifica(env, uid, titolo, testo, extra = {}) {
  if (!uid) return 0;
  try {
    const subs = (await env.DB.prepare("SELECT * FROM push_sub WHERE uid = ?").bind(uid).all()).results || [];
    let n = 0;
    for (const s of subs) {
      const r = await inviaPush(env, s, { titolo, testo, url: extra.url || "./#account", tag: extra.tag || "" }).catch(() => null);
      if (r && (r.status === 404 || r.status === 410)) await pushVia(env, s.endpoint);
      else if (r && r.ok) n++;
    }
    return n;
  } catch { return 0; }
}
/* Notifiche per chi ordina senza account: si collegano al suo ordine (numero + telefono, come per seguire l'ordine) */
async function pushOrdine(env, body) {
  await init(env);
  const id = parseInt(body.numero, 10) || 0;
  const tel = String(body.telefono || "").replace(/\D/g, "").slice(-8);
  const o = await env.DB.prepare("SELECT uid, telefono, creato FROM ordini WHERE id = ?").bind(id).first();
  if (!o || !tel || String(o.telefono || "").replace(/\D/g, "").slice(-8) !== tel) throw new Errore("Ordine non trovato.", 404);
  const s = body.sub || {}, k = s.keys || {};
  if (!PUSH_OK.test(s.endpoint || "") || !k.p256dh || !k.auth) throw new Errore("Iscrizione non valida.", 400);
  await env.DB.prepare("INSERT INTO push_sub (endpoint, uid, p256dh, auth, creato) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(endpoint) DO UPDATE SET uid = ?2, p256dh = ?3, auth = ?4")
    .bind(String(s.endpoint).slice(0, 800), o.uid, String(k.p256dh).slice(0, 200), String(k.auth).slice(0, 100), adessoISO()).run();
  await env.DB.prepare("UPDATE voglia SET ordine = ?2, mandati = 0 WHERE endpoint = ?1 AND (ordine IS NULL OR ordine < ?2)").bind(String(s.endpoint).slice(0, 800), o.creato).run().catch(() => {});
  if (body.prova) await notifica(env, o.uid, "Notifiche attive ✓", `Ti avvisiamo qui se il ristorante cambia o annulla l'ordine n. ${id}.`, { url: "./#home" });
  return { ok: true };
}
async function pushIscrivi(env, body) {
  const u = await utente(env, body.idToken);
  if (!u) throw new Errore("Utente non autorizzato", 401);
  const s = body.sub || {}, k = s.keys || {};
  if (!PUSH_OK.test(s.endpoint || "") || !k.p256dh || !k.auth) throw new Errore("Iscrizione non valida.", 400);
  await env.DB.prepare("INSERT INTO push_sub (endpoint, uid, p256dh, auth, creato) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(endpoint) DO UPDATE SET uid = ?2, p256dh = ?3, auth = ?4")
    .bind(String(s.endpoint).slice(0, 800), u.uid, String(k.p256dh).slice(0, 200), String(k.auth).slice(0, 100), adessoISO()).run();
  if (body.prova) await notifica(env, u.uid, "Notifiche attive ✓", "Ti avvisiamo qui se il ristorante cambia o annulla una prenotazione o un ordine.");
  return { ok: true };
}

/* ---------------- «Oggi hai voglia di sushi?» ----------------
   Promemoria solo per chi ha detto di sì (consenso a parte, spento di base, legato al telefono: vale con e senza account).
   Parte alle 18 quando sono passati 7 giorni dall'ultimo ordine online: al massimo uno a settimana, mai nei giorni di chiusura,
   mai a chi ha già un ordine o un tavolo entro 2 giorni. Dopo 4 promemoria senza ordini si ferma da solo; un ordine nuovo fa ripartire il conto. */
const VOGLIA = { giorni: 7, ignorati: 4, da: 18 * 60, a: 18 * 60 + 10, lotto: 8 };   // 8 al minuto per 10 minuti: il server gratuito ha poco tempo a ogni giro
const VOGLIA_TESTI = {
  it: { basta: "Non ricordarmelo più", l: [["Oggi hai voglia di sushi? 🍣", "ORDINALO! Stasera lo prepariamo per te."], ["Il salmone chiede di te 🐟", "È una settimana che non vi vedete. Fate pace stasera?"], ["Frigo vuoto? 👀", "La nostra cucina no. Ordinare la cena è questione di due minuti."], ["Le tue bacchette si annoiano 🥢", "Falle lavorare: stasera sushi a casa tua."], ["Stasera non cucinare 🙌", "Ci pensiamo noi: tu scegli i piatti e apparecchia."]] },
  en: { basta: "Stop reminding me", l: [["Craving sushi today? 🍣", "ORDER IT! We'll make it for you tonight."], ["The salmon is asking about you 🐟", "You haven't met for a week. Make up tonight?"], ["Empty fridge? 👀", "Our kitchen isn't. Ordering dinner takes two minutes."], ["Your chopsticks are bored 🥢", "Put them to work: sushi at your place tonight."], ["Don't cook tonight 🙌", "We'll do it: you pick the dishes and set the table."]] },
  fr: { basta: "Ne plus me le rappeler", l: [["Envie de sushis aujourd'hui ? 🍣", "COMMANDEZ ! On les prépare pour vous ce soir."], ["Le saumon demande de vos nouvelles 🐟", "Une semaine sans vous voir. Réconciliation ce soir ?"], ["Frigo vide ? 👀", "Notre cuisine, non. Commander le dîner prend deux minutes."], ["Vos baguettes s'ennuient 🥢", "Donnez-leur du travail : sushis à la maison ce soir."], ["Ce soir, on ne cuisine pas 🙌", "On s'en occupe : choisissez les plats et mettez la table."]] },
  de: { basta: "Nicht mehr erinnern", l: [["Heute Lust auf Sushi? 🍣", "BESTELL ES! Heute Abend machen wir es für dich."], ["Der Lachs fragt nach dir 🐟", "Ihr habt euch eine Woche nicht gesehen. Heute Abend Versöhnung?"], ["Kühlschrank leer? 👀", "Unsere Küche nicht. Abendessen bestellen dauert zwei Minuten."], ["Deine Stäbchen langweilen sich 🥢", "Gib ihnen etwas zu tun: heute Abend Sushi bei dir zu Hause."], ["Heute Abend nicht kochen 🙌", "Das machen wir: Du suchst aus und deckst den Tisch."]] },
  es: { basta: "No me lo recuerdes más", l: [["¿Hoy te apetece sushi? 🍣", "¡PÍDELO! Esta noche lo preparamos para ti."], ["El salmón pregunta por ti 🐟", "Lleváis una semana sin veros. ¿Hacéis las paces esta noche?"], ["¿Nevera vacía? 👀", "Nuestra cocina no. Pedir la cena son dos minutos."], ["Tus palillos se aburren 🥢", "Ponlos a trabajar: esta noche, sushi en tu casa."], ["Esta noche no cocines 🙌", "Lo hacemos nosotros: tú eliges los platos y pones la mesa."]] },
  zh: { basta: "不再提醒", l: [["今天想吃寿司吗？🍣", "快下单吧！今晚为您现做。"], ["三文鱼在想您 🐟", "你们已经一周没见面了，今晚见一面？"], ["冰箱空了？👀", "我们的厨房可没空。点一份晚餐只要两分钟。"], ["您的筷子很无聊 🥢", "让它们动起来：今晚在家吃寿司。"], ["今晚别做饭了 🙌", "交给我们：您只管选菜、摆好餐桌。"]] },
  ja: { basta: "今後は通知しない", l: [["今日はお寿司の気分？🍣", "ご注文ください！今夜お作りします。"], ["サーモンがあなたに会いたがっています 🐟", "もう1週間会っていませんね。今夜、仲直りしませんか？"], ["冷蔵庫は空っぽ？👀", "当店の厨房は準備万端。夕食の注文は2分で完了です。"], ["お箸が退屈しています 🥢", "今夜はおうちでお寿司にしましょう。"], ["今夜は料理をお休み 🙌", "お任せください。お好きな料理を選んで、テーブルの準備だけ。"]] }
};
const piuGiorni = (g, n) => new Date(Date.parse(g + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
async function pushVoglia(env, body) {
  await init(env);
  const ep = String(body.endpoint || "").slice(0, 800), ora = adessoISO(), lang = VOGLIA_TESTI[body.lang] ? body.lang : "it";
  if (!PUSH_OK.test(ep)) throw new Errore("Iscrizione non valida.", 400);
  if (typeof body.si !== "boolean") { const r = await env.DB.prepare("SELECT si FROM voglia WHERE endpoint = ?").bind(ep).first(); return { ok: true, si: !!(r && r.si) }; }
  if (!body.si) {
    await env.DB.prepare("INSERT INTO voglia (endpoint, si, lang, tolto) VALUES (?1, 0, ?2, ?3) ON CONFLICT(endpoint) DO UPDATE SET si = 0, tolto = ?3").bind(ep, lang, ora).run();
    return { ok: true, si: false };
  }
  const s = await env.DB.prepare("SELECT uid FROM push_sub WHERE endpoint = ?").bind(ep).first();
  if (!s) throw new Errore("Attiva prima le notifiche su questo telefono.", 404);
  const o = await env.DB.prepare("SELECT MAX(creato) AS c FROM ordini WHERE uid = ?").bind(s.uid).first();
  await env.DB.prepare(`INSERT INTO voglia (endpoint, si, lang, consenso, ordine) VALUES (?1, 1, ?2, ?3, ?4)
    ON CONFLICT(endpoint) DO UPDATE SET si = 1, lang = ?2, consenso = ?3, tolto = NULL, ordine = COALESCE(ordine, ?4), mandati = 0`).bind(ep, lang, ora, (o && o.c) || ora).run();
  return { ok: true, si: true };
}
let vogliaFinita = "";   // giorno in cui non c'è più nessuno da avvisare: i minuti dopo non si rifà la ricerca
async function promemoria(env, quando) {
  const adesso = new Date(quando || Date.now()), min = minutiRoma(adesso);
  if (min < VOGLIA.da || min > VOGLIA.a || !env.DB) return 0;
  const { giorno } = giornoOraRoma(adesso);
  if (giorno === vogliaFinita || chiusoIl(giorno)) return 0;
  await init(env);
  const fa7 = piuGiorni(giorno, -VOGLIA.giorni);
  const l = (await env.DB.prepare(`SELECT v.endpoint, v.lang, v.testo, s.p256dh, s.auth FROM voglia v JOIN push_sub s ON s.endpoint = v.endpoint
    WHERE v.si = 1 AND v.mandati < ?1 AND substr(COALESCE(v.ordine, v.consenso), 1, 10) <= ?2 AND (v.ultimo IS NULL OR v.ultimo <= ?2)
      AND NOT EXISTS (SELECT 1 FROM ordini o WHERE o.uid = s.uid AND o.data BETWEEN ?3 AND ?4 AND COALESCE(o.stato, '') NOT LIKE 'annullat%')
      AND NOT EXISTS (SELECT 1 FROM prenot p WHERE p.uid = s.uid AND p.data BETWEEN ?3 AND ?4 AND p.stato = 'confermata')
    ORDER BY v.ultimo LIMIT ?5`).bind(VOGLIA.ignorati, fa7, giorno, piuGiorni(giorno, 2), VOGLIA.lotto).all()).results || [];
  let n = 0;
  for (const v of l) {
    // prima si segna, poi si manda: se due giri si accavallano nessuno riceve due messaggi
    const mio = await env.DB.prepare("UPDATE voglia SET ultimo = ?2, mandati = mandati + 1, testo = testo + 1 WHERE endpoint = ?1 AND si = 1 AND (ultimo IS NULL OR ultimo <= ?3)").bind(v.endpoint, giorno, fa7).run();
    if (!mio.meta || mio.meta.changes !== 1) continue;
    const T = VOGLIA_TESTI[v.lang] || VOGLIA_TESTI.it, [titolo, testo] = T.l[v.testo % T.l.length];
    const r = await inviaPush(env, v, { titolo, testo, url: "./#ordina", tag: "voglia", azioni: [{ action: "basta", title: T.basta }] }).catch(() => null);
    if (r && (r.status === 404 || r.status === 410)) await pushVia(env, v.endpoint);
    else if (r && r.ok) n++;
  }
  if (l.length < VOGLIA.lotto) vogliaFinita = giorno;
  return n;
}

/* ---------------- Natan, l'AI del Gestore ----------------
   Natan gira sul Mac e sul PC fisso di Kevin (programma natan_pc.py + Ollama), mai su un cloud a pagamento.
   I due computer hanno un indirizzo che cambia a ogni avvio (tunnel trycloudflare): lo scrivono qui da soli, ognuno con la sua chiave,
   e il telefono parla solo con questo server. Chi è entrato nel Gestore non deve scrivere altri codici.
   - PC fisso: chiave NATAN_PC_KEY (segreto su Cloudflare).
   - Mac: chiede lui di collegarsi e il proprietario tocca «Sì, collegalo» nel Gestore. Il Mac manda solo l'impronta di un segreto che resta
     da lui; dopo il «Sì» mostra il segreto e riceve la sua chiave, che non è salvata da nessuna parte: si ricava da NATAN_PC_KEY e
     dall'impronta. Collegare un altro Mac spegne la chiave di quello di prima. */
const TUNNEL_OK = /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/;
const NATAN_CHI = { mac: "Il Mac", pc: "Il PC fisso" };
const esa = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function firmaEsa(chiave, testo) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(chiave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return esa(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(testo)));
}
const natanLeggi = async (env, nome) => { const r = await env.DB.prepare("SELECT valore FROM chiavi WHERE nome = ?").bind(nome).first(); try { return r ? JSON.parse(r.valore) : {}; } catch { return {}; } };
const natanScrivi = (env, nome, v) => env.DB.prepare("INSERT INTO chiavi (nome, valore) VALUES (?1, ?2) ON CONFLICT(nome) DO UPDATE SET valore = ?2").bind(nome, JSON.stringify(v)).run();
/* La chiave giusta di ognuno dei due computer ("" = non ancora collegato) */
async function natanChiave(env, dove) {
  if (!env.NATAN_PC_KEY) return "";
  if (dove === "pc") return String(env.NATAN_PC_KEY);
  const { id } = await natanLeggi(env, "natan_mac_id");
  return id ? firmaEsa(String(env.NATAN_PC_KEY), "natan-mac:" + id) : "";
}
/* Il modello che si sta scaricando: nome, percentuale, minuti che mancano e se è fermo perché il Mac è sull'hotspot del telefono */
const natanNum = (x, max) => Math.max(0, Math.min(max, Math.round(+x || 0)));
const natanGiu = (x) => x && x.modello ? { modello: pulisci(x.modello, 60), perc: natanNum(x.perc, 100), minuti: x.minuti == null ? null : natanNum(x.minuti, 9999), fermo: x.fermo ? pulisci(x.fermo, 20) : undefined } : undefined;
/* Il computer dice il suo indirizzo (POST) o si chiede se è acceso (GET: solo sì/no, l'indirizzo non si mostra a nessuno) */
async function natanComputer(env, request, dove) {
  await init(env);
  if (request.method !== "POST") { const v = await natanLeggi(env, "natan_" + dove); return { acceso: !!v.url, agg: v.agg || "" }; }
  const body = await request.json().catch(() => ({}));
  if (!env.NATAN_PC_KEY) throw new Errore("Codice del PC non impostato su Cloudflare (NATAN_PC_KEY).", 503);
  if (dove === "mac" && body.chiedi != null) return natanRichiesta(env, request, body);
  if (dove === "mac" && body.ritira != null) return natanRitira(env, body);
  const giusta = await natanChiave(env, dove);
  if (!giusta || !uguali(body.chiave, giusta)) throw new Errore("Codice sbagliato.", 401);
  const url = String(body.url || "").trim().replace(/\/$/, "");
  if (url && !TUNNEL_OK.test(url)) throw new Errore("Indirizzo non valido.", 400);
  await natanScrivi(env, "natan_" + dove, { url, modello: pulisci(body.modello, 60), scarica: natanGiu(body.scarica), agg: adessoISO() });
  return { ok: true };
}
/* Il Mac chiede di collegarsi {chiedi: impronta, nome} e poi passa a ritirare la chiave {ritira: segreto}: finché non c'è il «Sì» aspetta.
   Si può ritirare più volte: se la rete cade nel momento sbagliato non serve approvare di nuovo. */
const NATAN_ORE = 48;
const natanRete = (env, request) => firmaEsa(String(env.NATAN_PC_KEY), "rete:" + reteDi(request.headers.get("CF-Connecting-IP") || "")).then((x) => x.slice(0, 16));
async function natanRichiesta(env, request, body) {
  const h = String(body.chiedi || ""), r = await natanLeggi(env, "natan_richiesta"), rete = await natanRete(env, request), viva = r.h && r.scade > Date.now();
  if (!/^[0-9a-f]{64}$/.test(h)) throw new Errore("Richiesta non valida.", 400);
  if (viva && r.h !== h && r.rete !== rete && Date.now() - r.quando < 15 * 60e3) throw new Errore("C'è già un'altra richiesta: riprova tra un quarto d'ora.", 429);
  if (!viva || r.h !== h) await natanScrivi(env, "natan_richiesta", { h, nome: pulisci(body.nome, 40) || "Mac", rete, quando: Date.now(), scade: Date.now() + NATAN_ORE * 36e5 });
  return { ok: true, numero: natanNumero(h) };
}
const natanNumero = (h) => String(parseInt(h.slice(0, 8), 16) % 10000).padStart(4, "0");   // 4 cifre uguali sul Mac e nel Gestore
async function natanRitira(env, body) {
  const h = esa(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(body.ritira || "")))), [m, r] = await Promise.all([natanLeggi(env, "natan_mac_id"), natanLeggi(env, "natan_richiesta")]);
  if (m.id && uguali(h, m.id)) return { ok: true, chiave: await natanChiave(env, "mac") };
  if (r.h && r.scade > Date.now() && uguali(h, r.h)) return { ok: false, attesa: true, numero: natanNumero(h) };
  return { ok: false };
}
/* Il «Sì» (o il «No») dal Gestore */
async function natanApprova(env, body) {
  await gestVerifica(env, body);
  const r = await natanLeggi(env, "natan_richiesta");
  if (!r.h || r.scade < Date.now() || r.h.slice(0, 16) !== String(body.id)) throw new Errore("Questa richiesta non c'è più: ricontrolla tra un minuto.", 410);
  if (body.si === true) await natanScrivi(env, "natan_mac_id", { id: r.h, da: adessoISO() });
  await env.DB.prepare("DELETE FROM chiavi WHERE nome = 'natan_richiesta'").run();
  return { ok: true };
}
async function natanDove(env, dove) {
  if (dove !== "pc" && dove !== "mac") throw new Errore("Natan sconosciuto.", 400);
  await init(env);
  const [v, cod] = await Promise.all([natanLeggi(env, "natan_" + dove), natanChiave(env, dove)]);
  return { url: TUNNEL_OK.test(v.url || "") ? v.url : "", cod, modello: v.modello || "", scarica: v.scarica, agg: v.agg || "" };
}
/* Chi è acceso, con che modello, e se uno dei due sta ancora scaricando il suo (con la percentuale) */
async function natanStato(env, request, body) {
  await gestVerifica(env, body);
  const out = {}, q = env.NATAN_PC_KEY ? await natanLeggi(env, "natan_richiesta") : {};
  if (q.h && q.scade > Date.now()) out.richiesta = { id: q.h.slice(0, 16), nome: q.nome, numero: natanNumero(q.h), vicino: q.rete === await natanRete(env, request) };
  await Promise.all(["mac", "pc"].map(async (k) => {
    const d = await natanDove(env, k), o = out[k] = { on: false, vivo: false, modello: d.modello, collegato: !!d.cod, agg: d.agg };
    if (!d.url) return;
    try {
      const r = await fetch(d.url + "/ping", { signal: AbortSignal.timeout(8000) }), j = await r.json();
      o.on = j.ok === true; o.vivo = o.on || j.vivo === true; o.v = natanNum(j.v, 99);
      if (j.modello) o.modello = pulisci(j.modello, 60);
      o.scarica = natanGiu(j.scarica);
    } catch { if (d.scarica && Date.now() - new Date(d.agg) < 6 * 60e3) { o.vivo = true; o.scarica = d.scarica; } }   // rete piena mentre scarica: vale l'ultima percentuale che ci ha detto
  }));
  return out;
}
async function natanChiedi(env, body) {
  await gestVerifica(env, body);
  const d = await natanDove(env, body.dove), chi = NATAN_CHI[body.dove];
  if (!d.cod) throw new Errore(body.dove === "mac" ? "Il Mac non è ancora collegato." : "Manca NATAN_PC_KEY su Cloudflare.", 503);
  if (!d.url) throw new Errore(`${chi} è spento.`, 503);   // l'indirizzo si rilegge a ogni richiesta (cambia a ogni riavvio)
  const corpo = JSON.stringify(body.corpo || {});
  if (corpo.length > 400000) throw new Errore("Domanda troppo lunga.", 400);
  let r;
  try { r = await fetch(d.url + "/consulente", { method: "POST", signal: AbortSignal.timeout(25000), headers: { "Authorization": "Bearer " + d.cod, "Content-Type": "application/json" }, body: corpo }); }
  catch { throw new Errore(`${chi} non risponde: forse si è appena riavviato o è spento. Riprova tra un minuto.`, 503); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Errore(`${chi} va collegato di nuovo: la sua chiave non è più quella giusta.`, 502);
  if (r.status === 404) throw new Errore(`${chi} non ha il «consulente».`, 502);
  if (r.status === 429) throw new Errore(`${chi} sta ancora rispondendo alla domanda di prima: aspetta e riprova.`, 429);
  if (!r.ok || !j.job) throw new Errore(j.error || `${chi} non ha risposto.`, 502);
  return { job: j.job };
}
async function natanJob(env, body) {
  await gestVerifica(env, body);
  const d = await natanDove(env, body.dove);
  if (!d.url || !d.cod) return { text: "", done: false, error: "", rete: true };
  try {
    const r = await fetch(d.url + "/job?id=" + encodeURIComponent(String(body.id || "")), { signal: AbortSignal.timeout(15000), headers: { "Authorization": "Bearer " + d.cod } });
    if (r.status === 404) return { text: "", done: true, error: `${NATAN_CHI[body.dove]} si è riavviato mentre rispondeva: riprova.` };
    if (!r.ok) return { text: "", done: false, error: "", rete: true };
    const j = await r.json();
    return { text: j.text || "", done: !!j.done, error: j.error || "", fase: j.fase || "", modello: j.modello || d.modello || "" };
  } catch { return { text: "", done: false, error: "", rete: true }; }   // rete momentaneamente giù: il Gestore riprova
}

/* ---------------- pagine del sito su yugosestri.com ----------------
   I file (index.html, app.js, foto…) li serve Cloudflare da solo; le pagine .html passano di qui per ricevere le protezioni:
   CSP = il browser esegue solo i programmi del nostro sito, non quelli che un malintenzionato riuscisse a infilare. */
const SICUREZZA = {
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), usb=(), browsing-topics=()",
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  "Cross-Origin-Resource-Policy": "same-origin"
};
const GOOGLE = "https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com";
const csp = (nonce) => ["default-src 'self'", `script-src 'self'${nonce ? ` 'nonce-${nonce}'` : ""}`,
  "style-src 'self' 'unsafe-inline'", "font-src 'self'", "img-src 'self' data: blob:",
  `connect-src 'self' ${GOOGLE} https://router.project-osrm.org`, "frame-src 'self'", "worker-src 'self'", "manifest-src 'self'",
  "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'self'", "upgrade-insecure-requests"].join("; ");
const CON_SCRIPT = ["/gestore.html", "/collabora.html", "/avvia.html", "/404.html"];   // pagine con il programma scritto dentro: serve un lasciapassare nuovo ogni volta
const RISERVATE = ["/gestore.html", "/collabora.html", "/avvia.html"];
/* Programmi di Firebase (account dei clienti) e carattere del sito: li dà il nostro server, non altri siti. Li scarica una volta,
   controlla che siano identici a quelli verificati (impronta SHA-256) e li tiene pronti. Così il browser esegue solo programmi di
   yugosestri.com e i telefoni dei clienti non parlano con Google per caricarli. Se l'impronta non torna, il file non si usa.
   Per cambiare versione: aggiorna FB qui e FIREBASE_VERSION in app.js, e le impronte (npm pack firebase@versione → sha256sum) */
const FB = "10.12.2", CDN = "https://cdn.jsdelivr.net/npm/";
const LIBRERIE = {
  "/carattere.woff2": [CDN + "@fontsource-variable/inter@5.2.5/files/inter-latin-wght-normal.woff2", "f052ee44c3728dfd23aba8a4567150bc314d23903026fbb6ad089422c2df56af"],
  [`/lib/${FB}/firebase-app.js`]: [`${CDN}firebase@${FB}/firebase-app.js`, "08b83f02859328aabb9acea9370d600ffe739d9e2c251b6668b6f6ff56a2e1d1"],
  [`/lib/${FB}/firebase-auth.js`]: [`${CDN}firebase@${FB}/firebase-auth.js`, "9b2ebba6ffced4657e12300f4187d53c8fc1762e98188e5e2005407a86e926b6"],
  [`/lib/${FB}/firebase-firestore.js`]: [`${CDN}firebase@${FB}/firebase-firestore.js`, "aecb2b5b722d1a45426326cd144bc025d5bea8c48f3a53eca3914ad587361bd4"]
};
async function libreria(url) {
  const [da, impronta] = LIBRERIE[url.pathname], js = url.pathname.endsWith(".js"), chiave = new Request(url.origin + url.pathname);
  const gia = await caches.default.match(chiave).catch(() => null);
  if (gia) return gia;
  for (const u of js ? [da, `https://www.gstatic.com/firebasejs/${FB}/${da.split("/").pop()}`] : [da]) {
    const f = await fetch(u).catch(() => null), b = f && f.ok ? await f.arrayBuffer() : null;
    if (!b) continue;
    const sha = [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map((x) => x.toString(16).padStart(2, "0")).join("");
    if (sha !== impronta) { console.error("libreria diversa da quella controllata", u); continue; }
    // i tre programmi si chiamano tra loro: devono cercarsi qui, non da Google
    const corpo = js ? new TextDecoder().decode(b).replace(`from"https://www.gstatic.com/firebasejs/${FB}/firebase-app.js"`, `from"/lib/${FB}/firebase-app.js"`).replace(/\n\/\/# sourceMappingURL=.*\s*$/, "\n") : b;
    const r = new Response(corpo, { headers: { ...SICUREZZA, "Content-Type": js ? "text/javascript; charset=utf-8" : "font/woff2", "Cache-Control": "public, max-age=31536000, immutable" } });
    await caches.default.put(chiave, r.clone()).catch(() => {});
    return r;
  }
  return new Response(null, { status: 502, headers: { ...SICUREZZA, "Cache-Control": "no-store" } });
}
const PROGRAMMI = /bot|crawl|spider|preview|headless|lighthouse|facebookexternalhit|whatsapp|telegram|curl|wget|python/i;   // non sono persone: non si contano
async function pagina(request, env, url, ctx) {
  if (url.hostname === "www." + DOMINIO) return Response.redirect("https://" + DOMINIO + url.pathname + url.search, 301);
  const invito = url.pathname.match(/^\/invito\/([A-Za-z0-9]{2,20})\/?$/i);
  if (invito) return Response.redirect(`${url.origin}/?invito=${invito[1].toUpperCase()}`, 302);
  const breve = { "/casa": "/#ordina", "/ordina": "/#ordina", "/prenota": "/#prenota", "/menu": "/#menu" }[url.pathname.toLowerCase().replace(/\/$/, "")];
  if (breve) return new Response(null, { status: 302, headers: { ...SICUREZZA, Location: url.origin + breve, "Cache-Control": "no-store" } });   // indirizzi corti per locandine e QR
  const qr = url.pathname.match(/^\/(qui|google|voto)(?:\/([a-z0-9]{1,12}))?\/?$/i);   // locandine con il QR (stampate: non cambiare questi indirizzi)
  if (qr) {
    const tipo = qr[1].toLowerCase(), posto = postoDi(qr[2]) || "qui", ua = request.headers.get("User-Agent") || "";
    if (request.method === "GET" && ua && !PROGRAMMI.test(ua)) { const c = contaLocandina(env, posto, tipo).catch(() => {}); if (ctx && ctx.waitUntil) ctx.waitUntil(c); else await c; }
    const dove = tipo === "google" && RIST.googleRecensioni ? RIST.googleRecensioni : `${url.origin}/?${tipo === "voto" ? "voto=1&" : ""}da=${posto}`;
    return new Response(null, { status: 302, headers: { ...SICUREZZA, Location: dove, "Cache-Control": "no-store" } });
  }
  let p = url.pathname === "/" ? "/index.html" : url.pathname, stato = 200;
  if (/^\/[a-z0-9-]+$/i.test(p)) {   // /gestore → /gestore.html, /pranzo → /pranzo.pdf
    for (const est of [".html", ".pdf"]) if ((await env.ASSETS.fetch(new Request(url.origin + p.toLowerCase() + est, { method: "HEAD" }))).ok) return Response.redirect(url.origin + p.toLowerCase() + est + url.search, 302);
  }
  const lascia = CON_SCRIPT.includes(p);
  let r = await env.ASSETS.fetch(new Request(url.origin + p, { method: request.method, headers: lascia ? {} : request.headers }));
  if (r.status === 404) { p = "/404.html"; stato = 404; r = await env.ASSETS.fetch(new Request(url.origin + p)); }
  const nonce = CON_SCRIPT.includes(p) ? randomToken() : "";
  const h = new Headers(r.headers);
  for (const [k, v] of Object.entries(SICUREZZA)) h.set(k, v);
  if (/text\/html/.test(h.get("Content-Type") || "") || r.status === 304) h.set("Content-Security-Policy", csp(nonce));
  if (nonce) { h.delete("ETag"); h.delete("Last-Modified"); }
  h.set("Cache-Control", RISERVATE.includes(p) ? "no-store" : "no-cache");
  if (RISERVATE.includes(p) || stato === 404) h.set("X-Robots-Tag", "noindex, nofollow");
  const out = new Response(r.body, { status: stato === 404 ? 404 : r.status, headers: h });
  return nonce && request.method === "GET" ? new HTMLRewriter().on("script", { element(e) { e.setAttribute("nonce", nonce); } }).transform(out) : out;
}

/* ---------------- router ---------------- */
// richieste delicate: al massimo 12 al minuto per ogni connessione
const DELICATE = /^\/($|prenotazione$|ordine($|\/)|otp\/|gestore\/(login|sblocca|nuovo-codice)$|collab\/|promo\/(follow|social|iscrivi)$|segui$|recensione$|setup$|push\/|natan-(pc|mac)$)/;
export default {
  async fetch(request, env, ctx) {
    if (env.TELEGRAM_TOKEN) env = { ...env, TELEGRAM_TOKEN: String(env.TELEGRAM_TOKEN).replace(/\s+/g, "") };
    const url = new URL(request.url), sito = !/\.workers\.dev$/.test(url.hostname), origine = request.headers.get("Origin") || "";
    const permessa = ORIGINI.includes(origine) || origine === url.origin;
    const cors = {
      "Access-Control-Allow-Origin": permessa ? origine : ORIGINI[0],
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    };
    const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...SICUREZZA, ...cors, "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8" } });
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    // L'indirizzo tecnico (workers.dev) serve solo a Telegram, ai PC di Natan e al vecchio sito: Gestore e collaboratori si aprono solo da yugosestri.com, dietro alle protezioni di Cloudflare
    if (!sito && /^\/(gestore|collab|setup|diagnosi)/.test(url.pathname)) return json({ errore: "Apri yugosestri.com" }, 404);
    try {
      if (url.pathname === "/telegram") {
        if (!uguali(request.headers.get("X-Telegram-Bot-Api-Secret-Token"), await segreto(env))) return new Response("no", { status: 403 });
        await init(env);
        const upd = await request.json().catch(() => ({}));
        if (upd.message && upd.message.text && upd.message.text.startsWith("/")) await comando(env, upd.message);
        return new Response("ok");
      }
      const ip = reteDi(request.headers.get("CF-Connecting-IP") || "");
      if (request.method === "GET" || request.method === "HEAD") {
        if (await troppe(env.FRENO, "g|" + ip)) return json({ errore: "Troppe richieste: aspetta un minuto e riprova." }, 429);
        if (url.pathname === "/diagnosi") return json(await diagnosi(env));
        if (url.pathname === "/otp/stato") return json({ attivo: otpAttivo(env) });
        if (url.pathname === "/eventi") return json(await eventiPubblici(env));
        if (url.pathname === "/voti") return json(await votiSito(env));
        if (url.pathname === "/pagamenti/stato") { const attivo = PAGAMENTO_ONLINE && pagamentiAttivi(env); return json({ ok: true, attivo, prova: attivo && pagamentiProva(env), metodi: attivo ? await metodiAttivi(env) : [] }); }
        if (url.pathname === "/natan-pc" || url.pathname === "/natan-mac") return json(await natanComputer(env, request, url.pathname.slice(7)));
        if (url.pathname === "/push/chiave") return json({ ok: true, chiave: (await vapid(env)).pub });
        if (LIBRERIE[url.pathname]) return await libreria(url);
        if (sito && env.ASSETS) return await pagina(request, env, url, ctx);
        return json({ ok: true, servizio: "Yugo – bot e promo" });
      }
      if (request.method !== "POST") return json({ errore: "Metodo non permesso" }, 405);

      // I browser dicono sempre da quale sito arriva la richiesta: gli altri siti non possono usare il nostro server al posto dei clienti
      if (origine && !permessa) return json({ errore: "Richiesta non permessa." }, 403);
      if (await troppe(env.FRENO, "p|" + ip) || (DELICATE.test(url.pathname) && await troppe(env.FRENO_STRETTO, url.pathname + "|" + ip)))
        return json({ errore: "Troppe richieste: aspetta un minuto e riprova." }, 429);
      if (Number(request.headers.get("Content-Length") || 0) > (url.pathname === "/gestore/natan/chiedi" ? 600000 : 60000)) return json({ errore: "Richiesta troppo grande." }, 413);
      if (url.pathname === "/natan-pc" || url.pathname === "/natan-mac") return json(await natanComputer(env, request, url.pathname.slice(7)));

      const letto = await request.json().catch(() => ({})), body = letto && typeof letto === "object" && !Array.isArray(letto) ? letto : {};
      if (url.pathname === "/segui") return json(await segui(env, body));
      if (url.pathname === "/recensione") return json(await recensione(env, body, ip));
      if (url.pathname === "/visita") return json(await visita(env, body, request));
      if (url.pathname === "/" || url.pathname === "/prenotazione") return json(await prenotazione(env, body, ip));
      await init(env);
      if (url.pathname === "/ordine") return json(await ordine(env, body, ip));
      if (url.pathname === "/ordine/pagato") return json(await esitoPagamento(env, body));
      if (url.pathname === "/ordine/nonpagato") return json(await lasciaPagamento(env, body));
      if (url.pathname === "/ordine/stato") return json(await statoOrdine(env, body));
      if (url.pathname === "/sconti/me") return json(await scontiMe(env, body));
      if (url.pathname === "/carta/stato") return json(await cartaStato(env, body));
      if (url.pathname === "/promo/iscrivi") return json(await promoIscrivi(env, body));
      if (url.pathname === "/promo/social") return json(await promoSocial(env, body));
      if (url.pathname === "/promo/me") return json(await promoMe(env, body));
      if (url.pathname === "/promo/invito") return json(await promoInvito(env, body));
      if (url.pathname === "/promo/follow") return json(await promoFollow(env, body, ip));
      if (url.pathname === "/promo/premio") return json(await promoPremio(env, body));
      if (url.pathname === "/prenotazioni/annullate") return json(await prenotAnnullate(env, body));
      if (url.pathname === "/miei") return json(await miei(env, body));
      if (url.pathname === "/ordine/nascondi") return json(await nascondiOrdine(env, body));
      if (url.pathname === "/push/iscrivi") return json(await pushIscrivi(env, body));
      if (url.pathname === "/push/ordine") return json(await pushOrdine(env, body));
      if (url.pathname === "/push/voglia") return json(await pushVoglia(env, body));
      if (url.pathname === "/otp/invia") return json(await otpInvia(env, body));
      if (url.pathname === "/otp/verifica") return json(await otpVerifica(env, body));
      if (url.pathname === "/gestore/login") return json(await gestLogin(env, body, ip));
      if (url.pathname === "/gestore/sblocca") return json(await gestSblocca(env, body, ip));
      if (url.pathname === "/collab/verifica") return json(await collabVerifica(env, body, ip));
      if (url.pathname === "/collab/dati") return json(await collabDati(env, body, ip));
      if (url.pathname === "/diagnosi") return json(await diagnosi(env, body));
      if (url.pathname === "/gestore/dati") return json(await gestDati(env, body));
      if (url.pathname === "/gestore/azione") return json(await gestAzione(env, body));
      if (url.pathname === "/gestore/soldi") return json(await gestSoldi(env, body));
      if (url.pathname === "/gestore/natan/stato") return json(await natanStato(env, request, body));
      if (url.pathname === "/gestore/natan/chiedi") return json(await natanChiedi(env, body));
      if (url.pathname === "/gestore/natan/job") return json(await natanJob(env, body));
      if (url.pathname === "/gestore/natan/approva") return json(await natanApprova(env, body));
      if (url.pathname === "/gestore/nuovo-codice" || url.pathname === "/setup") { // servono solo a chi conosce la password del Gestore
        if (!env.ADMIN_PASSWORD) throw new Errore("Password gestore non impostata su Cloudflare.", 503);
        await gestBloccato(env, ip);
        if (!gestPassword(env, body.password)) { await gestSbagliato(env, ip); throw new Errore("Password sbagliata.", 401); }
        if (url.pathname === "/setup") return json(await setup(env, url));
        const diag = await gestNuovoCodice(env);   // subito un codice nuovo, senza aspettare le 12 ore
        return json({ ok: !!(diag && diag.sendOk), diag });
      }
      return json({ errore: "Pagina non trovata" }, 404);
    } catch (e) {
      if (!(e instanceof Errore)) console.error(url.pathname, e && e.message);   // si legge su Cloudflare → Osservabilità, senza dati dei clienti
      return json({ errore: e instanceof Errore ? e.message : "Errore del server. Riprova.", ...(e.altro || {}) }, e.status || 500);
    }
  },
  async scheduled(event, env, ctx) {
    if (env.TELEGRAM_TOKEN) env = { ...env, TELEGRAM_TOKEN: String(env.TELEGRAM_TOKEN).replace(/\s+/g, "") };
    if (event.cron === "* * * * *") {   // ogni minuto: pagamenti online; alle 18 anche i promemoria a chi li ha chiesti
      ctx.waitUntil(pagamentiInSospeso(env).catch(() => {})); ctx.waitUntil(promemoria(env, event.scheduledTime).catch(() => {})); return;
    }
    ctx.waitUntil(gestNuovoCodice(env));
    ctx.waitUntil(pulizia(env).catch(() => {}));
    // alle 23 UTC (mezzanotte in Italia d'inverno, l'una d'estate): riassunto delle visite del giorno appena finito
    if (AVVISO_VISITE && new Date(event.scheduledTime).getUTCHours() === 23) ctx.waitUntil(riassuntoVisite(env, event.scheduledTime).catch(() => {}));
  }
};
