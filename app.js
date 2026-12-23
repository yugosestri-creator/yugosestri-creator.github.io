/* Yugo – logica del sito. Non serve modificare questo file: si configura da config.js */

const CFG = window.YUGO_CONFIG || {};
const R = CFG.ristorante || {};
const DEMO = !(CFG.firebase && CFG.firebase.apiKey);
const FIREBASE_VERSION = "10.12.2";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const euro = (n) => typeof n === "number" ? n.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : esc(n);
const pad = (n) => String(n).padStart(2, "0");
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseISO = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const toMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const fromMin = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const fmtLongDate = (s) => parseISO(s).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" }); // per Telegram: sempre italiano
const LOC = () => (window.YUGO_I18N && window.YUGO_I18N.locale) || "it-IT";
const fmtData = (s) => parseISO(s).toLocaleDateString(LOC(), { weekday: "long", day: "numeric", month: "long" }); // per il cliente, nella sua lingua
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const nowStamp = () => { const d = new Date(); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} alle ${pad(d.getHours())}:${pad(d.getMinutes())}`; };

const store = {
  get(k, fallback) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage non disponibile */ } }
};

let backend = null;
let user = undefined; // undefined = non so ancora se è connesso
let lastBooking = null;

/* ------------------------------------------------------------------ */
/* Backend DEMO: tutto resta nel browser, niente viene inviato          */
/* ------------------------------------------------------------------ */
function demoBackend() {
  const mem = { users: store.get("yugo-demo-users", {}), session: store.get("yugo-demo-session", null), bookings: store.get("yugo-demo-bookings", []) };
  const listeners = [];
  const emit = () => { const u = mem.session && mem.users[mem.session] ? { uid: mem.session, email: mem.session, nome: mem.users[mem.session].nome, verified: true } : null; listeners.forEach((cb) => cb(u)); return u; };
  const fail = (code) => { const e = new Error(code); e.code = code; throw e; };
  return {
    onUser(cb) { listeners.push(cb); setTimeout(emit, 0); },
    async register(nome, email, pw) {
      email = email.toLowerCase();
      if (mem.users[email]) fail("auth/email-already-in-use");
      if (pw.length < 6) fail("auth/weak-password");
      mem.users[email] = { nome, pw }; mem.session = email;
      store.set("yugo-demo-users", mem.users); store.set("yugo-demo-session", email);
      return emit();
    },
    async login(email, pw) {
      email = email.toLowerCase();
      if (!mem.users[email] || mem.users[email].pw !== pw) fail("auth/invalid-credential");
      mem.session = email; store.set("yugo-demo-session", email); return emit();
    },
    async logout() { mem.session = null; store.set("yugo-demo-session", null); emit(); },
    async reset() { /* in demo non parte nessuna email */ },
    async resend() {},
    async reload() { return emit(); },
    async token() { return "demo"; },
    async save(b) { const id = "demo-" + Date.now(); mem.bookings.push({ id, ...b }); store.set("yugo-demo-bookings", mem.bookings); return id; },
    async cancel(id) { const b = mem.bookings.find((x) => x.id === id); if (b) { b.stato = "annullata"; store.set("yugo-demo-bookings", mem.bookings); } },
    async remove(id) { mem.bookings = mem.bookings.filter((x) => x.id !== id); store.set("yugo-demo-bookings", mem.bookings); },
    async mine(uid) { return mem.bookings.filter((b) => b.uid === uid); }
  };
}

/* ------------------------------------------------------------------ */
/* Backend FIREBASE: account con email + prenotazioni su Firestore      */
/* ------------------------------------------------------------------ */
async function firebaseBackend(conf) {
  const base = `/lib/${FIREBASE_VERSION}/`;   // li dà il nostro server dopo averli controllati (libreria in telegram-worker.js)
  const { initializeApp } = await import(base + "firebase-app.js");
  const A = await import(base + "firebase-auth.js");
  const F = await import(base + "firebase-firestore.js");
  const app = initializeApp(conf);
  let auth;
  try { auth = A.initializeAuth(app, { persistence: [A.indexedDBLocalPersistence, A.browserLocalPersistence] }); }
  catch { auth = A.getAuth(app); }
  auth.languageCode = (window.YUGO_I18N && window.YUGO_I18N.lang) || "it";
  const db = F.getFirestore(app);
  const map = (u) => u && { uid: u.uid, email: u.email, nome: u.displayName || "", verified: u.emailVerified };
  const actionSettings = { url: location.origin + location.pathname + "#prenota" };
  return {
    onUser(cb) { A.onAuthStateChanged(auth, (u) => cb(map(u))); },
    async register(nome, email, pw) {
      const c = await A.createUserWithEmailAndPassword(auth, email, pw);
      await A.updateProfile(c.user, { displayName: nome });
      return map(c.user); // il codice o il link di conferma partono subito dopo (inviaVerifica)
    },
    async login(email, pw) { const c = await A.signInWithEmailAndPassword(auth, email, pw); return map(c.user); },
    logout: () => A.signOut(auth),
    reset: (email) => A.sendPasswordResetEmail(auth, email, { url: location.origin + location.pathname + "#account" }).catch(() => A.sendPasswordResetEmail(auth, email)),
    resend: () => A.sendEmailVerification(auth.currentUser, actionSettings).catch(() => A.sendEmailVerification(auth.currentUser)),
    token: () => auth.currentUser.getIdToken(),
    async reload() { await auth.currentUser.reload(); await auth.currentUser.getIdToken(true); return map(auth.currentUser); },
    async save(b) { const r = await F.addDoc(F.collection(db, "prenotazioni"), { ...b, creataIlServer: F.serverTimestamp() }); return r.id; },
    async cancel(id) { await F.updateDoc(F.doc(db, "prenotazioni", id), { stato: "annullata", annullataIl: F.serverTimestamp() }); },
    async remove(id) { await F.deleteDoc(F.doc(db, "prenotazioni", id)); },
    async mine(uid) {
      const q = F.query(F.collection(db, "prenotazioni"), F.where("uid", "==", uid));
      const s = await F.getDocs(q);
      return s.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
  };
}

const AUTH_ERRORS = {
  "auth/email-already-in-use": "Questa email ha già un account. Accedi invece di registrarti.",
  "auth/invalid-email": "L'indirizzo email non è valido.",
  "auth/weak-password": "La password deve avere almeno 6 caratteri.",
  "auth/invalid-credential": "Email o password sbagliate.",
  "auth/wrong-password": "Email o password sbagliate.",
  "auth/user-not-found": "Non esiste un account con questa email.",
  "auth/too-many-requests": "Troppi tentativi. Riprova tra qualche minuto.",
  "auth/network-request-failed": "Connessione assente. Controlla internet e riprova.",
  "permission-denied": "Prima conferma la tua email, poi riprova."
};
const errMsg = (e) => AUTH_ERRORS[e?.code] || "Qualcosa non ha funzionato. Riprova.";

/* ------------------------------------------------------------------ */
/* Telegram: la prenotazione passa dal "postino" su Cloudflare         */
/* ------------------------------------------------------------------ */
const ZH_DAYS = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
const zhDate = (s) => { const d = parseISO(s); return `${d.getMonth() + 1}月${d.getDate()}日 ${ZH_DAYS[d.getDay()]}`; };
const zhStamp = (iso) => { const d = iso ? new Date(iso) : new Date(); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const bookingMs = (b) => { const [y, m, d] = b.data.split("-").map(Number); const [h, mi] = b.ora.split(":").map(Number); return new Date(y, m - 1, d, h, mi).getTime(); };
const ORA_LIMITE = 60 * 60 * 1000; // si può annullare online solo se manca PIÙ di un'ora

/* Messaggio Telegram in italiano e in cinese semplificato */
function messageText(b, tipo = "nuova") {
  const no = tipo === "annullata";
  const nome = R.nome || "Yugo";
  const it = [
    no ? `❌ PRENOTAZIONE ANNULLATA – ${nome}` : `🍣 NUOVA PRENOTAZIONE – ${nome}`,
    ``,
    `👤 ${b.nome}`,
    `👥 ${b.persone} ${b.persone === 1 ? "persona" : "persone"}`,
    `📅 ${cap(fmtLongDate(b.data))}`,
    `🕗 Arrivo previsto: ${b.ora}`,
    b.telefono ? `📞 ${b.telefono}` : null,
    `✉️ ${b.email}`,
    b.note ? `📝 ${b.note}` : null,
    ``,
    no ? `⏱ Annullata il ${nowStamp()}` : `⏱ Richiesta fatta il ${b.creataIl}`
  ];
  const zh = [
    no ? `❌ 预订已取消 – ${nome}` : `🍣 新预订 – ${nome}`,
    ``,
    `👤 姓名：${b.nome}`,
    `👥 人数：${b.persone}人`,
    `📅 日期：${zhDate(b.data)}`,
    `🕗 预计到达：${b.ora}`,
    b.telefono ? `📞 电话：${b.telefono}` : null,
    `✉️ 邮箱：${b.email}`,
    b.note ? `📝 备注：${b.note}` : null,
    ``,
    no ? `⏱ 取消时间：${zhStamp()}` : `⏱ 提交时间：${zhStamp(b.creataIlISO)}`
  ];
  return [...it, ``, `— — — — — — —`, ``, ...zh].filter((l) => l !== null).join("\n");
}
async function notifyTelegram(b, tipo = "nuova") {
  const tg = CFG.telegram || {};
  try {
    // Collegamento tramite Cloudflare (consigliato: il token resta segreto)
    if (WORKER && !DEMO) {
      const idToken = await backend.token();
      const r = await fetch(WORKER + "/prenotazione", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken, tipo, id: b.id, nome: b.nome, persone: b.persone, data: b.data, ora: b.ora, telefono: b.telefono, note: b.note })
      });
      return r.ok;
    }
    // Collegamento diretto al bot
    if (tg.botToken && tg.chatId) {
      const body = new URLSearchParams({ chat_id: tg.chatId, text: messageText(b, tipo), disable_web_page_preview: "true" });
      await fetch(`https://api.telegram.org/bot${tg.botToken}/sendMessage`, { method: "POST", mode: "no-cors", body });
      return true;
    }
    return !!DEMO;
  } catch (e) { console.error(e); return false; }
}

/* Annullamento: chiede conferma nella pagina, poi annulla e avvisa su Telegram */
function askCancel(btn, b) {
  const box = btn.closest(".bactions");
  box.innerHTML = `<p class="hint">Vuoi davvero annullare questo tavolo?</p>
    <div class="row-actions"><button class="btn btn-sm btn-danger" data-yes>Sì, annulla</button><button class="btn btn-ghost btn-sm" data-no>No, tienilo</button></div>`;
  box.querySelector("[data-no]").onclick = () => renderAccount();
  box.querySelector("[data-yes]").onclick = async (e) => {
    if ((b.quandoMs || bookingMs(b)) - Date.now() <= ORA_LIMITE) {
      toast("Manca meno di un'ora: per annullare chiama il ristorante.");
      return renderAccount();
    }
    e.target.disabled = true; e.target.textContent = "Annullo…";
    try {
      await backend.cancel(b.id);
      await notifyTelegram(b, "annullata");
      toast("Prenotazione annullata. Il ristorante è stato avvisato.");
    } catch (ex) {
      toast(ex?.code === "permission-denied" ? "Non si può più annullare online: chiama il ristorante." : "Non sono riuscito ad annullare. Riprova.");
    }
    renderAccount();
  };
}

/* Promozioni e social */
const ICONS = {
  tiktok: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.4 2.6 2.2 4.4 5 4.6"/></svg>`,
  instagram: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".9" class="fill"/></svg>`,
  facebook: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.5V4.4a20 20 0 0 0-2.3-.1c-2.3 0-3.8 1.4-3.8 3.9v2.3H9v3h2.5V21"/></svg>`
};
const socialIcone = () => { const S = R.social || {}, u = { tiktok: ["TikTok", `https://www.tiktok.com/@${S.tiktok}`], instagram: ["Instagram", `https://www.instagram.com/${S.instagram}/`], facebook: ["Facebook", `https://www.facebook.com/${S.facebook}`] };
  return `<div class="social-ico notranslate">${Object.keys(u).filter((k) => S[k]).map((k) => `<a href="${u[k][1]}" target="_blank" rel="noopener">${ICONS[k]}<span>${u[k][0]}</span></a>`).join("")}</div>`; };
/* Eventi e promozioni: li gestisce lo staff dalla pagina Gestore. Se il servizio non risponde si usano quelli di config.js */
let EVENTI = null;
/* Conta ogni volta che il sito viene aperto, senza nome e senza cookie.
   Prima volta di questo telefono = "nuovo" (giallo); tutte le volte dopo = "tornato" (blu). */
/* Conta ogni apertura del sito.
   Chi ha accettato i cookie: sappiamo se è nuovo (giallo) o tornato (blu).
   Chi non ha accettato: la visita conta lo stesso, ma in forma anonima (grigio), senza salvare nulla sul telefono. */
let visitaInSospeso = false;
function contaVisita(subito) {
  if (!WORKER || DEMO || /gestore/.test(location.pathname) || ANTEPRIMA) return;
  let consenso = null; try { consenso = localStorage.getItem("yugo-consenso"); } catch { /* ok */ }
  if (!consenso && !subito) { // prima visita: aspetta la scelta sui cookie (o che chiuda la pagina)
    visitaInSospeso = true; return;
  }
  visitaInSospeso = false;
  let lingua = ""; try { lingua = localStorage.getItem("yugo-lingua") || ""; } catch { /* ok */ }
  lingua = lingua || (navigator.language || "it").slice(0, 2);
  let ritorno = false, anonimo = consenso !== "si";
  if (!anonimo) {
    try {
      ritorno = !!localStorage.getItem("yugo-visita");
      localStorage.setItem("yugo-visita", isoDate(new Date()));
    } catch { anonimo = true; }
  }
  const dati = JSON.stringify({ lingua, ritorno, anonimo });
  if (document.visibilityState === "hidden" && navigator.sendBeacon && navigator.sendBeacon(WORKER + "/visita", dati)) return; // il sito si sta chiudendo
  fetch(WORKER + "/visita", { method: "POST", headers: { "Content-Type": "application/json" }, body: dati, keepalive: true }).catch(() => {});
}
// chi chiude o lascia il sito senza scegliere viene contato in forma anonima
window.addEventListener("pagehide", () => { if (visitaInSospeso) contaVisita(true); });
document.addEventListener("visibilitychange", () => { if (document.hidden && visitaInSospeso) contaVisita(true); });
/* ------------------------------------------------------------------ */
/* Prima visita: solo una riga sui cookie. Il giro guidato è in Account  */
/* ------------------------------------------------------------------ */
const CONSENSO = "yugo-consenso"; // "si" = accetta anche il contatore anonimo delle visite, "no" = solo cookie tecnici
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ok */ } };
// aspetta che spariscano la scelta della lingua e l'animazione d'ingresso
function dopoIngresso(fn) {
  const t = setInterval(() => {
    if (document.getElementById("lang-pick") || document.querySelector(".fx-intro:not(.out)")) return;
    clearInterval(t); setTimeout(fn, 500);
  }, 300);
}
const ICO = {
  cookie: '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 12.6A8.5 8.5 0 1 1 11.4 3.5a3 3 0 0 0 3.6 3.6 3 3 0 0 0 3.6 3.6 3 3 0 0 0 1.9 1.9Z"></path><circle cx="8.5" cy="10" r="1"></circle><circle cx="14.5" cy="15" r="1"></circle><circle cx="9" cy="15.5" r="1"></circle></svg>',
  menu: '<svg viewBox="0 0 24 24" width="46" height="46" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 12.5h17a8.5 8.5 0 0 1-17 0Z"></path><path d="M9 21h6"></path><path d="M14 3.5l5 7M17 3l3.5 6"></path></svg>',
  prenota: '<svg viewBox="0 0 24 24" width="46" height="46" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"></rect><path d="M3.5 10h17M8 3v4M16 3v4M9 14.5l2 2 4-4"></path></svg>',
  asporto: '<svg viewBox="0 0 24 24" width="46" height="46" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8h14l-1.2 12.1a1 1 0 0 1-1 .9H7.2a1 1 0 0 1-1-.9Z"></path><path d="M9 8V6.5a3 3 0 0 1 6 0V8"></path></svg>',
  promo: '<svg viewBox="0 0 24 24" width="46" height="46" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="9" width="17" height="11.5" rx="1.5"></rect><path d="M3.5 13h17M12 9v11.5"></path><path d="M12 9c-1.5-3.5-5.5-4-5.5-1.5S10 9 12 9Zm0 0c1.5-3.5 5.5-4 5.5-1.5S14 9 12 9Z"></path></svg>',
  account: '<svg viewBox="0 0 24 24" width="46" height="46" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="8.5" r="3.5"></circle><path d="M3.5 20a6.5 6.5 0 0 1 13 0"></path><path d="M18.5 9.5a2.5 2.5 0 0 1 2.5 2.5c0 2 1 2.5 1 2.5h-7s1-.5 1-2.5a2.5 2.5 0 0 1 2.5-2.5ZM17.5 17h2"></path></svg>'
};
function mostraCookie(forza) {
  if (!forza && lsGet(CONSENSO)) return;
  if ($("#cookie-bar")) return;
  const d = document.createElement("div");
  d.id = "cookie-bar"; d.className = "cookie-bar"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "Cookie e privacy");
  d.innerHTML = `<p><span>Usiamo solo cookie tecnici. Possiamo ricordare se sei già passato di qui?</span> <a href="privacy.html">Privacy</a></p>
    <div class="cookie-btns"><button type="button" class="btn btn-ghost btn-sm" data-ck="no">No</button><button type="button" class="btn btn-gold btn-sm" data-ck="si">Sì</button></div>`;
  document.body.appendChild(d);
  requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add("on")));
  d.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ck]"); if (!b) return;
    lsSet(CONSENSO, b.dataset.ck);
    d.classList.remove("on"); setTimeout(() => d.remove(), 400);
    if (visitaInSospeso) contaVisita(true);
  });
}
const TOUR = [
  { go: "home", ico: '<img src="logo-word.webp" alt="" width="120" height="49">', t: "Benvenuto da Yugo", d: "Sushi all you can eat a Sestri Levante. Ti mostriamo il sito in pochi secondi." },
  { go: "menu", ico: ICO.menu, t: "Il menu giusto, da solo", d: "A pranzo e a cena vedi il menu del momento. Cerca per categoria o fatti consigliare." },
  { go: "prenota", ico: ICO.prenota, t: "Prenota in 10 secondi", d: "Scegli giorno, ora e persone: il ristorante riceve subito la tua richiesta." },
  { go: "menu", ico: ICO.asporto, t: "Ordina da asporto", d: "Scegli i piatti o un menu F1–F4, il giorno e l'ora, e passi a ritirare." },
  { go: "ordina", ico: ICO.promo, t: "Ordina e segui l'ordine", d: "Scegli i piatti, scrivi nome e telefono e invii: senza account. Poi vedi quando lo prepariamo e quando arriva." },
  { go: "account", ico: ICO.account, t: "Il tuo account", d: "Prenotazioni e ordini in un posto, notifiche se cambia qualcosa e Yugo come app sul telefono." }
];
function avviaTour() {
  if ($("#tour")) return;
  let i = 0;
  const o = document.createElement("div");
  o.id = "tour"; o.className = "tour"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-label", "Tour del sito");
  document.body.appendChild(o); document.body.classList.add("tour-open");
  const chiudi = () => {
    document.querySelectorAll(".tour-hl").forEach((x) => x.classList.remove("tour-hl"));
    document.body.classList.remove("tour-open"); o.classList.remove("on"); setTimeout(() => o.remove(), 350);
  };
  const disegna = () => {
    const s = TOUR[i], ultima = i === TOUR.length - 1;
    document.querySelectorAll(".tour-hl").forEach((x) => x.classList.remove("tour-hl"));
    const tab = document.querySelector(`.tabbar [data-go="${s.go}"]`); if (tab) tab.classList.add("tour-hl");
    o.innerHTML = `<div class="tour-card">
        <button type="button" class="tour-skip" data-t="skip">Salta</button>
        <div class="tour-slide" key="${i}">
          <div class="tour-ico">${s.ico}</div>
          <h2>${esc(s.t)}</h2>
          <p>${esc(s.d)}</p>
        </div>
        <div class="tour-dots" aria-hidden="true">${TOUR.map((_, k) => `<span class="${k === i ? "on" : ""}"></span>`).join("")}</div>
        <button type="button" class="btn btn-gold btn-block" data-t="next">${ultima ? "Inizia" : "Avanti"}</button>
      </div>`;
  };
  o.addEventListener("click", (e) => {
    const b = e.target.closest("[data-t]"); if (!b) return;
    if (b.dataset.t === "skip" || i === TOUR.length - 1) return chiudi();
    i++; disegna();
  });
  disegna(); requestAnimationFrame(() => requestAnimationFrame(() => o.classList.add("on")));
}
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-tour]")) { e.preventDefault(); avviaTour(); }
  if (e.target.closest("[data-cookie]")) { e.preventDefault(); mostraCookie(true); }
});
// Se il sito resta aperto in background (succede spesso su iPhone) e lo riapri dopo almeno 30 minuti, conta di nuovo
let nascostoDa = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { nascostoDa = Date.now(); return; }
  if (nascostoDa && Date.now() - nascostoDa > 30 * 60 * 1000) contaVisita();
  nascostoDa = 0;
});
function caricaEventi() {
  if (!WORKER || DEMO) return;
  fetch(WORKER + "/eventi").then((r) => r.json()).then((d) => {
    if (!d || !Array.isArray(d.eventi)) return;
    EVENTI = d.eventi.map((e) => ({ etichetta: e.etichetta || "Evento", titolo: e.nome, descrizione: e.descrizione || "", sconto: e.sconto || "", dal: e.dal, al: e.al }));
    renderPromo();
  }).catch(() => {});
}
function promoAttive() {
  const oggi = isoDate(new Date());
  const tutte = [...(R.promozioni || []), ...(EVENTI || [])].filter((p, i, a) => a.findIndex((q) => q.titolo === p.titolo) === i);
  return tutte.filter((p) => (!p.dal || p.dal <= oggi) && (!p.al || p.al >= oggi));
}
/* Le offerte attive stanno direttamente in home, sotto i due pulsanti grandi */
function renderPromo() {
  const list = promoAttive();
  const box = $("#home-offerte"); if (!box) return;
  box.hidden = !list.length;
  box.innerHTML = list.length ? `<h2 class="offerte-tit">Offerte di adesso</h2>
    <div class="offerte-scroll">${list.map((p) => `<article class="offerta">
      <span class="promo-tag">${esc(p.etichetta || "Promo")}</span>
      <h3>${esc(p.titolo)}</h3>
      ${p.descrizione ? `<p>${esc(p.descrizione)}</p>` : ""}
      ${p.sconto ? `<p class="promo-sconto"><b>Sconto</b> <span translate="no">${esc(p.sconto)}</span></p>` : ""}
      ${p.al ? `<p class="hint">Fino a ${esc(fmtData(p.al))}</p>` : ""}
    </article>`).join("")}</div>` : "";
}

/* ------------------------------------------------------------------ */
/* Invita amici: link personale, barra, premi e coupon                 */
/* ------------------------------------------------------------------ */
/* Su yugosestri.com il server è lo stesso del sito; dal vecchio indirizzo si usa quello scritto in config.js */
const SU_DOMINIO = /(^|\.)yugosestri\.com$/.test(location.hostname);
const WORKER = SU_DOMINIO ? location.origin : ((CFG.telegram && CFG.telegram.worker) || "").replace(/\/$/, "");
/* Pagamento online: il server dice se è acceso. Finché è in prova lo vede solo chi apre il sito con ?provapagamenti=1 */
let PAGA = null;
const PROVA_PAGA = (() => { try { if (/[?&]provapagamenti=1/.test(location.search)) sessionStorage.setItem("yugo-provapaga", "1"); return sessionStorage.getItem("yugo-provapaga") === "1"; } catch { return false; } })();
if (SU_DOMINIO && !DEMO) fetch(WORKER + "/pagamenti/stato").then((r) => r.json()).then((d) => {
  if (!d.attivo || (d.prova && !PROVA_PAGA)) return;
  PAGA = d; if (!$("#carrello").hidden && $("#o-send")) disegnaCarrello();
}).catch(() => {});
/* I nomi da mostrare sotto «Adesso, online»: quelli in più li dice il server, solo se su Stripe sono accesi */
const NOMI_PAGA = { paypal: "PayPal", satispay: "Satispay", revolut_pay: "Revolut", amazon_pay: "Amazon Pay" };
const modiPaga = () => `<div class="paga-modi"><span>Carta</span>${["Apple Pay", "Google Pay", ...((PAGA && PAGA.metodi) || []).map((m) => NOMI_PAGA[m]).filter(Boolean)].map((x) => `<span class="notranslate">${x}</span>`).join("")}</div>`;
const SITO = location.origin + location.pathname.replace(/[^/]*$/, "");
const linkInvito = (c) => `${SITO}invito/${c}`;
/* Testo del premio di un coupon (il livello 9 dà due buoni: cena gratis + sconto) */
const premioCoupon = (c) => c.livello >= 9 && c.tipo === "cena" ? "una cena gratis per una persona"
  : c.livello >= 9 && c.tipo === "sconto" ? "−15% per una persona" : premioDi(c.livello);
const condizioneDi = (liv) => { const C = (CFG.promoInviti && CFG.promoInviti.condizioni) || []; return C[Math.min(liv - 1, C.length - 1)] || ""; };
const condizioneCoupon = (c) => c.livello >= 9 && c.tipo === "sconto" ? "Spesa minima 35 €" : condizioneDi(c.livello);
const regoleCoupon = () => { const R2 = (CFG.promoInviti && CFG.promoInviti.regole) || []; return R2.length ? `<div class="regole"><h3>Regole dei coupon</h3><ul>${R2.map((r) => `<li>${esc(r)}</li>`).join("")}</ul></div>` : ""; };
const premioDi = (liv) => { const P = (CFG.promoInviti && CFG.promoInviti.premi) || []; return P.length ? P[Math.min(liv - 1, P.length - 1)] : "un premio da Yugo"; };
async function api(path, body) {
  if (!WORKER) throw new Error("Servizio non ancora attivo.");
  let r;
  try { r = await fetch(WORKER + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) }); }
  catch { throw new Error("Connessione assente o servizio non raggiungibile. Riprova tra poco."); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.errore || "Qualcosa non ha funzionato. Riprova."); e.status = r.status; throw e; }
  return d;
}

/* Conferma email: codice di 6 cifre se il worker è pronto, altrimenti il link di Firebase */
let OTP = null;
const otpPronto = (WORKER ? fetch(WORKER + "/otp/stato").then((r) => r.json()).then((d) => !!d.attivo) : Promise.resolve(false))
  .catch(() => false).then((v) => (OTP = v));
async function inviaVerifica() {
  if (DEMO) return;
  await otpPronto;
  if (OTP) return api("/otp/invia", { idToken: await backend.token(), lang: (window.YUGO_I18N && window.YUGO_I18N.lang) || "it" });
  return backend.resend();
}
async function emailConfermata() {
  user = await backend.reload();
  if (!user.verified) return false;
  toast("Email confermata!");
  renderBooking(); renderAccount(); renderInvite();
  return true;
}
function verifyBox(box) {
  if (!box) return;
  if (OTP === null) { box.innerHTML = `<p class="muted">Caricamento…</p>`; otpPronto.then(() => verifyBox(box)); return; }
  if (!OTP) {
    box.innerHTML = `<div class="notice">
        <p><strong>Conferma la tua email.</strong> Ti abbiamo mandato un link a ${esc(user.email)}. Aprilo (se non lo vedi guarda in Spam), poi torna qui e tocca «Ho confermato».</p>
        <div class="row-actions"><button class="btn" data-v="ok">Ho confermato</button><button class="btn btn-ghost" data-v="again">Rinvia email</button></div>
      </div>`;
    box.querySelector('[data-v="ok"]').onclick = async () => { if (!(await emailConfermata())) toast("Email non ancora confermata. Controlla anche nello spam."); };
    box.querySelector('[data-v="again"]').onclick = async () => { try { await backend.resend(); toast("Email inviata di nuovo."); } catch (e) { toast(errMsg(e)); } };
    return;
  }
  box.innerHTML = `<div class="notice otp">
      <p><strong>Conferma la tua email.</strong> Ti abbiamo mandato un codice di 6 cifre a ${esc(user.email)} (se non lo vedi guarda in Spam).</p>
      <form class="otp-row" novalidate>
        <input class="input otp-in" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" aria-label="Codice di 6 cifre">
        <button class="btn" type="submit">Conferma</button>
      </form>
      <p class="error" hidden></p>
      <button type="button" class="linkbtn" data-v="again">Mandami un nuovo codice</button>
    </div>`;
  const inp = box.querySelector(".otp-in"), err = box.querySelector(".error"), form = box.querySelector("form");
  const mostra = (m) => { err.textContent = m; err.hidden = !m; };
  inp.addEventListener("input", () => { inp.value = inp.value.replace(/\D/g, "").slice(0, 6); if (inp.value.length === 6) form.requestSubmit(); });
  form.addEventListener("submit", async (e) => {
    e.preventDefault(); mostra("");
    if (inp.value.length !== 6) return mostra("Scrivi le 6 cifre del codice.");
    const b = form.querySelector("button"); b.disabled = true;
    try { await api("/otp/verifica", { idToken: await backend.token(), codice: inp.value }); await emailConfermata(); }
    catch (ex) { mostra(ex.code ? errMsg(ex) : ex.message); inp.value = ""; inp.focus(); }
    b.disabled = false;
  });
  box.querySelector('[data-v="again"]').onclick = async () => {
    try { await inviaVerifica(); toast("Nuovo codice inviato."); } catch (ex) { mostra(ex.code ? errMsg(ex) : ex.message); }
  };
}

async function renderInvite() {
  const area = $("#invite-area"); if (!area) return;
  area.hidden = !WORKER; if (!WORKER) return;
  if (!backend || user === undefined) { area.innerHTML = `<p class="muted">Caricamento…</p>`; return; }
  if (!user) { area.innerHTML = `<article class="block invite"><span class="promo-tag">Seguici e vinci</span><p>Accedi o registrati qui sopra: poi scrivi il tuo Instagram e TikTok e riempi la barra dei premi.</p></article>`; return; }
  if (!area.innerHTML.trim()) area.innerHTML = `<p class="muted">Caricamento…</p>`;
  try { drawInvite(area, await api("/promo/me", { idToken: await backend.token() })); }
  catch (e) { area.innerHTML = `<article class="block invite"><p class="error">${esc(e.message)}</p></article>`; }
}

/* I tuoi social: ogni profilo Instagram o TikTok che ci segue vale 1 punto nella barra */
function socialBox(me) {
  const S = R.social || {};
  const so = Array.isArray(me.social) ? me.social
    : Object.entries(me.social || {}).map(([pf, x]) => (typeof x === "object" ? { pf, ...x } : { pf, us: x, stato: "ok" }));
  const nomePf = (pf) => (pf === "tiktok" ? "TikTok" : "Instagram"), icona = (pf) => (pf === "tiktok" ? "🎵" : "📸");
  const stato = (x) => x.stato === "ok" ? `<span class="so-st ok">✅ +1 punto</span>`
    : x.stato === "no" ? `<span class="so-st no">❌ Non ci segue</span>` : `<span class="so-st att">⏳ In verifica</span>`;
  const lista = so.length ? `<ul class="so-list">${so.map((x) => `<li>
      <span class="so-ic" aria-hidden="true">${icona(x.pf)}</span>
      <span class="so-nome"><b class="notranslate">@${esc(x.us)}</b><small>${nomePf(x.pf)}</small></span>
      ${stato(x)}
      ${x.stato !== "ok" ? `<button type="button" class="so-x" data-togli="${esc(x.pf + ":" + x.us)}" aria-label="Togli">✕</button>` : ""}
    </li>`).join("")}</ul>
    ${so.some((x) => x.stato === "attesa") ? `<p class="hint">⏳ In verifica: aspetta che lo controlliamo, può durare fino a un giorno.</p>` : ""}` : "";
  return `<article class="block invite" id="so-box">
    <span class="promo-tag">Seguici</span>
    <h2>Seguici sui social: riempi la barra</h2>
    <p>Ogni profilo Instagram o TikTok che ci segue vale 1 punto.</p>
    <div class="so-apri">
      <a class="btn btn-ghost btn-sm" href="https://www.instagram.com/${esc(S.instagram || "")}/" target="_blank" rel="noopener">📸 Apri Instagram</a>
      <a class="btn btn-ghost btn-sm" href="https://www.tiktok.com/@${esc(S.tiktok || "")}" target="_blank" rel="noopener">🎵 Apri TikTok</a>
    </div>
    ${lista}
    <form class="form so-form" id="so-form" novalidate>
      <div class="field"><label for="so-instagram">📸 Nome utente Instagram</label><input class="input" id="so-instagram" autocomplete="off" autocapitalize="none" placeholder="@iltuonome"></div>
      <div class="field"><label for="so-tiktok">🎵 Nome utente TikTok</label><input class="input" id="so-tiktok" autocomplete="off" autocapitalize="none" placeholder="@iltuonome"></div>
      <p class="hint">Lascia vuoto quello che non usi. Puoi aggiungere anche altri profili.</p>
      <p class="error" id="so-err" hidden></p>
      <button class="btn btn-gold btn-block" type="submit" id="so-go">Ho seguito: aggiungi</button>
    </form>
    <p class="hint">Controlliamo noi che ci segui: il punto arriva appena è verificato, di solito entro un giorno.</p>
  </article>`;
}
function bindSocial(area) {
  area.querySelectorAll("[data-togli]").forEach((b) => b.addEventListener("click", async () => {
    b.disabled = true;
    try { drawInvite(area, await api("/promo/social", { idToken: await backend.token(), rimuovi: b.dataset.togli })); }
    catch (ex) { toast(ex.message); b.disabled = false; }
  }));
  const f = $("#so-form"); if (!f) return;
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = $("#so-err"), btn = $("#so-go"); err.hidden = true;
    const pul = (id) => ($(id) ? $(id).value : "").trim().replace(/^@+/, "").toLowerCase();
    const instagram = pul("#so-instagram"), tiktok = pul("#so-tiktok");
    const ok = (u) => !u || /^[a-z0-9._]{2,30}$/.test(u);
    if ((!instagram && !tiktok) || !ok(instagram) || !ok(tiktok)) { err.textContent = "Scrivi il tuo nome utente, per esempio @mario.rossi"; err.hidden = false; return; }
    btn.disabled = true;
    try {
      drawInvite(area, await api("/promo/social", { idToken: await backend.token(), instagram, tiktok, nome: (user.nome || "").split(" ")[0] }));
      toast("Inviato! Lo controlliamo entro un giorno.");
    } catch (ex) { err.textContent = ex.message; err.hidden = false; btn.disabled = false; }
  });
}

function drawInvite(area, me, nuovo) {
  if (!me.iscritto) {
    area.innerHTML = socialBox(me) + `<article class="block">
      <h2>I premi</h2>
      <ol class="steps-path">${me.livelli.map((t, i) => `<li><span>${t} punti</span> <span>${esc(premioDi(i + 1))}</span></li>`).join("")}</ol>
      ${regoleCoupon()}
    </article>`;
    bindSocial(area);
    return;
  }
  const pct = Math.round((me.progresso / me.target) * 100);
  const link = linkInvito(me.codice);
  const liv = me.livello, tot = me.livelli.length;
  area.innerHTML = socialBox(me) + `<article class="block invite">
      <span class="promo-tag">La tua barra</span>
      <h2>Il tuo codice <span class="inv-code">${esc(me.codice)}</span></h2>
      <div class="inv-link"><input class="input" id="inv-link" readonly value="${esc(link)}"><button class="btn btn-ghost btn-sm" id="inv-copy" type="button">Copia</button></div>
      ${navigator.share ? `<button class="btn btn-block" id="inv-share" type="button">Condividi il tuo link</button>` : ""}
      <div class="lvl-head"><span>Livello ${Math.min(liv, tot)}${liv > tot ? "+" : ""} di ${tot}</span><span class="lvl-num">${me.progresso}/${me.target}</span></div>
      <div class="bar${me.pronto ? " full" : ""}" role="progressbar" aria-valuemin="0" aria-valuemax="${me.target}" aria-valuenow="${me.progresso}"><span style="--w:${pct}%"></span></div>
      <p class="hint">${me.pronto ? "Barra piena! Richiedi il tuo premio." : `Ancora <b>${me.target - me.progresso}</b> ${me.target - me.progresso === 1 ? "punto" : "punti"} per sbloccare: <b>${esc(premioDi(liv))}</b>`}</p>
      ${me.attesa ? `<p class="hint">⏳ ${me.attesa} ${me.attesa === 1 ? "amico in attesa" : "amici in attesa"} di conferma dal ristorante</p>` : ""}
      ${me.pronto ? `<button class="btn btn-gold btn-block fx-pulse" id="inv-claim" type="button">🎁 Richiedi premio</button>` : ""}
      <ol class="steps-path">${me.livelli.map((t, i) => `<li class="${i < liv - 1 ? "done" : i === liv - 1 ? "now" : ""}">${t}</li>`).join("")}</ol>
    </article>
    <article class="block">
      <h2>I tuoi coupon</h2>
      ${me.coupon.length ? `<div class="coupons">${me.coupon.map((c) => `<div class="coupon c-${esc(c.tipo || "omaggio")} ${c.stato === "usato" ? "used" : ""} ${[].concat(nuovo || []).includes(c.codice) ? "fx-stamp" : ""}">
          <span class="c-tipo">${c.tipo === "cena" ? "🍣 Buono cena gratis" : c.tipo === "sconto" ? "％ Buono sconto" : "🎁 Omaggio"}</span>
          <span class="c-code">${esc(c.codice)}</span>
          <span class="c-info">Livello ${c.livello} · ${esc(premioCoupon(c))}</span>
          <span class="c-uno">Vale per 1 persona${condizioneCoupon(c) ? ` · ${esc(condizioneCoupon(c))}` : ""}</span>
          <span class="c-giorni">Solo dal lunedì al giovedì, festivi esclusi</span>
          <span class="c-state">${c.stato === "usato" ? "Usato ✅" : "Valido · mostralo alla cassa"}</span>
        </div>`).join("")}</div>` : `<p class="muted">Ancora nessuno. Riempi la barra per il primo coupon.</p>`}
    </article>
    <article class="block">
      <h2>Come funziona</h2>
      <ol class="how">
        <li>Ci segui su Instagram e TikTok: 1 punto ciascuno, dopo la nostra verifica.</li>
        <li>Manda il tuo link agli amici: ogni amico che ci segue vale 1 punto.</li>
        <li>Loro ci seguono su TikTok e Instagram e scrivono il loro username.</li>
        <li>Il ristorante controlla e conferma: ogni amico conta una volta sola.</li>
        <li>Quando completi un livello, gli amici di quel livello non contano più: la barra riparte da zero.</li>
        <li>Ogni premio vale per una sola persona: una bibita, un dolce, uno sconto sul conto di una persona, una cena per una persona.</li>
        <li>Barra piena: tocca «Richiedi premio» e mostra il codice alla cassa.</li>
      </ol>
      ${regoleCoupon()}
    </article>`;
  bindSocial(area);
  $("#inv-copy").onclick = async () => {
    try { await navigator.clipboard.writeText(link); toast("Link copiato."); }
    catch { const i = $("#inv-link"); i.select(); toast("Tieni premuto sul link per copiarlo."); }
  };
  if ($("#inv-share")) $("#inv-share").onclick = () => navigator.share({ title: "Yugo Sestri Levante", text: "Seguimi su Yugo e aiutami a vincere un premio! 🍣", url: link }).catch(() => {});
  if ($("#inv-claim")) $("#inv-claim").onclick = async (e) => {
    e.target.disabled = true; e.target.textContent = "Genero il coupon…";
    try {
      const r = await api("/promo/premio", { idToken: await backend.token() });
      const nuovi = r.nuoviCoupon || [r.nuovoCoupon];
      drawInvite(area, r, nuovi);
      toast(nuovi.length > 1 ? `Hai sbloccato ${nuovi.length} coupon! Mostrali alla cassa.` : `Coupon ${nuovi[0]} sbloccato! Mostralo alla cassa.`);
      area.querySelector(".coupons")?.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (ex) { toast(ex.message); renderInvite(); }
  };
}

/* Pagina per l'amico invitato: /invito/CODICE */
const INVITO = (new URLSearchParams(location.search).get("invito") || (location.hash.match(/^#invito-([A-Za-z0-9]+)$/) || [])[1] || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
async function renderLanding(code) {
  const area = $("#invito-area");
  area.innerHTML = `<p class="muted">Caricamento…</p>`;
  let info;
  try { info = await api("/promo/invito", { codice: code }); }
  catch (e) {
    area.innerHTML = `<div class="view-head"><h1>Invito non valido</h1><p class="muted">${esc(e.message)} Controlla il link che ti hanno mandato.</p></div>
      <a href="#home" data-go="home" class="btn">Scopri Yugo</a>`;
    return;
  }
  const S = R.social || {};
  const fatti = store.get("yugo-seguito", {});
  let piattaforma = "instagram";
  area.innerHTML = `<div class="view-head"><span class="promo-tag">Invito</span><h1>${esc(info.nome)} ti invita da Yugo</h1>
      <p class="muted">Seguici su TikTok e Instagram, poi scrivi il tuo username: aiuti ${esc(info.nome)} a vincere un premio.</p></div>
    <div class="card">
      <span class="label">1 · Seguici</span>
      <div class="social">
        <a class="social-btn follow" data-follow="tiktok" href="https://www.tiktok.com/@${esc(S.tiktok || "")}" target="_blank" rel="noopener">${ICONS.tiktok}<span><b>Segui su TikTok</b><small>@${esc(S.tiktok || "")}</small></span><i class="tick" aria-hidden="true">✓</i></a>
        <a class="social-btn follow" data-follow="instagram" href="https://www.instagram.com/${esc(S.instagram || "")}/" target="_blank" rel="noopener">${ICONS.instagram}<span><b>Segui su Instagram</b><small>@${esc(S.instagram || "")}</small></span><i class="tick" aria-hidden="true">✓</i></a>
      </div>
      <form class="form" id="inv-form" novalidate>
        <span class="label">2 · Scrivi il tuo username</span>
        <div class="tabs2" role="radiogroup" aria-label="App">
          <button type="button" role="radio" data-p="instagram" aria-selected="true">Instagram</button>
          <button type="button" role="radio" data-p="tiktok" aria-selected="false">TikTok</button>
        </div>
        <div class="field"><label for="inv-user">Username</label>
          <input class="input" id="inv-user" placeholder="@giulia_23" autocapitalize="none" autocomplete="off" autocorrect="off" spellcheck="false"></div>
        <p class="error" id="inv-err" hidden></p>
        <button class="btn btn-gold btn-block" id="inv-send" type="submit">Invia</button>
        <p class="hint" id="inv-hint"></p>
      </form>
    </div>`;
  const aggiorna = () => {
    $$("[data-follow]").forEach((a) => a.classList.toggle("done", !!fatti[a.dataset.follow]));
    const ok = fatti.tiktok && fatti.instagram;
    $("#inv-send").disabled = !ok;
    $("#inv-hint").textContent = ok ? "" : "Prima tocca i due pulsanti «Segui» qui sopra.";
  };
  $$("[data-follow]").forEach((a) => a.addEventListener("click", () => { fatti[a.dataset.follow] = true; store.set("yugo-seguito", fatti); setTimeout(aggiorna, 400); }));
  $$("#inv-form [data-p]").forEach((b) => b.onclick = () => { piattaforma = b.dataset.p; $$("#inv-form [data-p]").forEach((x) => x.setAttribute("aria-selected", String(x === b))); });
  aggiorna();
  $("#inv-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = $("#inv-err"), btn = $("#inv-send"); err.hidden = true;
    const username = $("#inv-user").value.trim().replace(/^@+/, "");
    if (!username) { err.textContent = "Scrivi il tuo username."; err.hidden = false; return; }
    btn.disabled = true; btn.textContent = "Invio…";
    try {
      await api("/promo/follow", { codice: code, username, piattaforma });
      area.innerHTML = `<div class="ticket fx-stamp"><div class="ticket-top">
          <span class="ok">Inviato</span><h2>Grazie @${esc(username.toLowerCase())}!</h2>
          <p class="muted">Il ristorante controlla tra poco che ci segui: quando conferma, il punto va a ${esc(info.nome)}.</p></div></div>
        <div class="row-actions" style="margin-top:14px">
          <a class="btn" href="#prenota" data-go="prenota">Prenota un tavolo</a>
          <a class="btn btn-ghost" href="#promo" data-go="promo">Invita anche tu i tuoi amici</a>
        </div>`;
    } catch (ex) { err.textContent = ex.message; err.hidden = false; btn.disabled = false; btn.textContent = "Invia"; }
  });
}

/* ------------------------------------------------------------------ */
/* Navigazione                                                         */
/* ------------------------------------------------------------------ */
const VIEWS = ["home", "menu", "prenota", "promo", "account", "invito"];
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
let vistaOra = "home", ultimoGiro = 0;
/* Dito sulla barra in basso: la scheda si accende subito, la pagina si disegna un attimo dopo.
   Se si cambia in fretta si disegna solo l'ultima: così il telefono non resta indietro */
const schedaDi = (view) => (view === "promo" || view === "invito" ? "account" : view === "ordina" && !ORD ? "menu" : view);
function accendiScheda(view) {
  $$(".tab").forEach((t) => { const si = t.dataset.go === schedaDi(view); if (si !== (t.getAttribute("aria-current") === "page")) { if (si) t.setAttribute("aria-current", "page"); else t.removeAttribute("aria-current"); } });
}
function vaiScheda(view) {
  const mio = ++ultimoGiro; let fatto = false;
  accendiScheda(view); vistaOra = view === "ordina" && !ORD ? "menu" : view;
  const via = () => { if (fatto || mio !== ultimoGiro) return; fatto = true; go(view); };
  requestAnimationFrame(() => setTimeout(via, 0)); setTimeout(via, 120);
}
function go(view, push = true) {
  ultimoGiro++;
  /* «Menu» = menu del ristorante · «Ordina» = menu da casa, già pronto per ordinare */
  const daCasa = view === "ordina" && !!ORD;
  if (view === "ordina" || view === "menu") { cambiaModo(daCasa ? "casa" : "ristorante"); view = "menu"; }
  const allaPromo = view === "promo"; if (allaPromo) view = "account";
  if (!VIEWS.includes(view)) view = "home";
  VIEWS.forEach((v) => { const el = $("#view-" + v); if (el.hidden !== (v !== view)) el.hidden = v !== view; });
  accendiScheda(daCasa ? "ordina" : view);
  if (view === "prenota") renderBooking(true);
  if (view === "account") renderAccount();
  if (view === "account" || view === "promo") renderInvite();
  if (view === "home") { requestAnimationFrame(drawWaves); disegnaTracker(); }
  vistaOra = daCasa ? "ordina" : view;
  if (typeof aggiornaBarra === "function") aggiornaBarra();
  if (allaPromo) setTimeout(() => $("#invite-area")?.scrollIntoView({ behavior: "smooth", block: "start" }), 400);
  if (push) { try { history.replaceState(history.state, "", (view === "invito" ? location.search : location.pathname) + "#" + vistaOra); } catch { /* frame senza history */ } }
  window.scrollTo({ top: 0 });
}
document.addEventListener("click", (e) => {
  const a = e.target.closest("[data-go]");
  if (!a) return;
  e.preventDefault();
  if (a.classList.contains("tab")) vaiScheda(a.dataset.go); else go(a.dataset.go);
});

/* Tasto «indietro» di Android e gesto di ritorno dell'iPhone: prima chiude la finestra aperta (carrello, consigli…),
   poi torna alla pagina di partenza, e solo dopo esce dal sito. Livelli: 0 = pagina di partenza, 1 = altra pagina, 2 = finestra aperta */
const CHIUDI = "[data-close], [data-x], [data-natan-close], [data-rec='x'], [data-t='skip']";
const finestraAperta = () => $$(".sheet, .tour").filter((f) => !f.hidden && f.querySelector(CHIUDI)).pop();
let livello = 0, partenza = null;
try { livello = (history.state && history.state.yugo) || 0; partenza = (history.state && history.state.da) || null; } catch { /* frame senza history */ }
const segnaPasso = () => {
  if (partenza === null) partenza = vistaOra;
  setTimeout(() => {
    const serve = finestraAperta() ? 2 : vistaOra !== partenza ? 1 : 0;
    if (serve > livello) { livello = serve; try { history.pushState({ yugo: serve, da: partenza }, ""); } catch { /* ok */ } }
  }, 60);
};
document.addEventListener("click", (e) => { if (e.isTrusted) segnaPasso(); }, true);
window.yugoVai = (view) => { segnaPasso(); vaiScheda(view); };   // la usa anim.js quando si scorre il dito sulla barra
window.addEventListener("popstate", (e) => {
  const prima = livello; livello = (e.state && e.state.yugo) || 0;
  const f = finestraAperta();
  if (f) { f.querySelector(CHIUDI).click(); try { history.replaceState(history.state, "", location.pathname + location.search + "#" + vistaOra); } catch { /* ok */ } return; }
  if (livello > prima) return go(location.hash.slice(1).split("?")[0] || "home", false);   // freccia «avanti»
  if (partenza !== null && vistaOra !== partenza && !livello) return go(partenza);
  if (livello < prima) history.back();   // la finestra era già stata chiusa a mano: questo passo non serve più
});
/* Mentre si scrive la barra in basso si toglie: su molti Android salirebbe sopra la tastiera e coprirebbe il campo */
for (const ev of ["focusin", "focusout"]) document.addEventListener(ev, (e) => {
  const campo = ev === "focusin" && e.target.matches && e.target.matches("textarea, input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit])");
  document.body.classList.toggle("scrive", !!campo && matchMedia("(pointer: coarse)").matches);
});

let toastTimer;
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
}

/* ------------------------------------------------------------------ */
/* Home e Menu                                                         */
/* ------------------------------------------------------------------ */
/* «Aperto ora · chiude alle 23:00», con le eccezioni dei giorni di festa */
function statoOra() {
  const m = (x) => { const [h, n] = x.trim().split(":").map(Number); return h * 60 + n; };
  const fasce = (g) => { const d = new Date(); d.setDate(d.getDate() + g); const o = orarioDi(isoDate(d)); return /chius/i.test(o) ? [] : o.split("·").map((f) => f.split("–").map((x) => x.trim())); };
  const ora = oraRoma().min, oggi = fasce(0), dentro = oggi.find(([a, b]) => ora >= m(a) && ora < m(b)), dopo = oggi.find(([a]) => ora < m(a));
  if (dentro) return { aperto: true, testo: `Aperto ora · chiude alle ${dentro[1]}` };
  if (dopo) return { testo: `Chiuso · apre alle ${dopo[0]}` };
  for (let g = 1; g < 9; g++) { const f = fasce(g)[0]; if (f) { const d = new Date(); d.setDate(d.getDate() + g); return { testo: g === 1 ? `Chiuso · apre domani alle ${f[0]}` : `Chiuso · apre ${(R.orari[(d.getDay() + 6) % 7] || {}).giorno} alle ${f[0]}` }; } }
  return { testo: "Chiuso" };
}
function disegnaStato() { const st = statoOra(); $("#home-stato").innerHTML = `<i class="${st.aperto ? "si" : ""}" aria-hidden="true"></i><span>${esc(st.testo)}</span>`; }
/* Stelle in cima: la media vera dei voti dati al sito (la calcola il server, almeno 5 voti). Si aggiorna ogni 10 minuti */
let votoQuando = 0;
async function disegnaVoto() {
  if (DEMO || !WORKER || Date.now() - votoQuando < 10 * 60e3) return;
  votoQuando = Date.now();
  const d = await fetch(WORKER + "/voti").then((r) => r.json()).catch(() => null), el = $("#home-voto");
  if (!d || !d.media || !el) return;
  el.innerHTML = `<i class="stelle" style="--v:${d.media * 20}%" aria-hidden="true">★★★★★</i><b>${String(d.media).replace(".", ",")}</b><span>${d.voti} voti al sito</span>`;
  el.hidden = false;
}
/* Un menu Family come pulsante: F1 · 4 piatti + 1 bibita · € 20,00 */
const famBottone = (f, attr, scelto) => `<button type="button" class="fam-b" ${attr}="${f.i}"${scelto == null ? "" : ` role="tab" aria-selected="${scelto}"`}><b class="notranslate">${esc(f.nome)}</b><em>€ ${euro(f.prezzo)}</em><span>${f.piatti} piatti + ${f.bibite} ${f.bibite === 1 ? "bibita" : "bibite"}</span></button>`;
function renderHome() {
  disegnaVoto();
  $("#hero-slogan").textContent = R.slogan || "";
  $("#home-ordina-sub").hidden = !SOSPESA;
  if (SOSPESA) $("#home-ordina-sub").textContent = "Solo asporto";
  const c = R.allYouCanEat, pr = R.allYouCanEatPranzo;
  $("#home-prezzi").innerHTML = (pr ? `<div><small>Pranzo</small><b>€ ${euro(pr.prezzo)}</b>${pr.prezzoWeekend ? `<span>Sabato, domenica e festivi € ${euro(pr.prezzoWeekend)}</span>` : ""}</div>` : "")
    + (c ? `<div><small>Cena</small><b>€ ${euro(c.prezzo)}</b><span>Con i piatti speciali</span></div>` : "");
  $("#home-prezzi-note").innerHTML = [pr && pr.bambini ? `Bambini sotto i 130 cm: pranzo € ${euro(pr.bambini)}, cena € ${euro(c.bambini)}` : "", "Esclusi coperto (€ 2,00), bevande, dolci e caffè"].filter(Boolean).map((r) => `<span>${esc(r)}</span>`).join("<br>");
  disegnaStato();
  $("#home-oggi").innerHTML = `<b>Oggi</b> <span>${esc(orarioDi(isoDate(new Date())))}</span>`;
  const todayIdx = (new Date().getDay() + 6) % 7; // lunedì = 0
  $("#home-hours").innerHTML = (R.orari || []).map((o0, i) => {
    // questa settimana: il giorno con un'eccezione mostra l'orario giusto
    const d = new Date(); d.setDate(d.getDate() + ((i - todayIdx + 7) % 7)); const g = isoDate(d);
    const o = { giorno: o0.giorno, ore: orarioDi(g) };
    const cls = [i === todayIdx ? "today" : "", /chius/i.test(o.ore) ? "closed" : ""].join(" ").trim();
    return `<dt class="${cls}">${esc(o.giorno)}${i === todayIdx ? " · oggi" : ""}</dt><dd class="${cls}">${o.ore.split("·").map((x) => esc(x.trim())).join("<br>")}</dd>`;
  }).join("");
  avvisoRosso();
  $("#home-address").innerHTML = `${esc(R.indirizzo || "")}<br><span class="notranslate">Tel. ${esc(R.telefono || "")}</span>`;
  $("#home-maps").href = "https://maps.apple.com/?q=" + encodeURIComponent(`${R.nome} ${R.indirizzo}`);
  const tel = (R.telefono || "").replace(/[^\d+]/g, "");
  $("#home-phone").href = "tel:" + tel;
}

/* ------------------------------------------------------------------ */
/* Notifiche sul telefono: il ristorante ti avvisa se annulla o sposta  */
/* ------------------------------------------------------------------ */
const pushOk = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && !!WORKER && !DEMO;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = () => window.navigator.standalone || window.matchMedia("(display-mode: standalone)").matches;
const b64ToU8 = (s) => Uint8Array.from(atob((s + "===".slice((s.length + 3) % 4)).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
async function attivaNotifiche(prova) {
  if (!pushOk()) throw new Error(isIOS() && !standalone() ? "Su iPhone aggiungi prima Yugo alla schermata Home, poi apri l'app e attiva le notifiche." : "Questo telefono non supporta le notifiche.");
  const ord = store.get("yugo-ultimo-ordine", null);
  if (!user && !(ord && ord.numero && ord.telefono)) throw new Error("Accedi per attivare le notifiche.");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Notifiche non permesse: puoi attivarle dalle impostazioni del telefono.");
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const { chiave } = await fetch(WORKER + "/push/chiave").then((r) => r.json());
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(chiave) });
  }
  if (user) await api("/push/iscrivi", { idToken: await backend.token(), sub: sub.toJSON(), prova: !!prova });
  else await api("/push/ordine", { numero: ord.numero, telefono: ord.telefono, sub: sub.toJSON(), prova: !!prova });   // ospite: legata al suo ordine
  return true;
}
async function notificheAttive() {
  if (!pushOk() || Notification.permission !== "granted") return false;
  const reg = await navigator.serviceWorker.getRegistration(); if (!reg) return false;
  const sub = await reg.pushManager.getSubscription(); if (!sub) return false;
  if (user) backend.token().then((t) => api("/push/iscrivi", { idToken: t, sub: sub.toJSON() })).catch(() => {}); // la collega all'account giusto
  return true;
}
const bottoneNotifiche = () => pushOk() && Notification.permission !== "granted"
  ? `<button class="btn btn-ghost btn-block" type="button" data-notif>🔔 Avvisami se cambia qualcosa</button>` : "";
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-notif]"); if (!b) return;
  b.disabled = true;
  try { await attivaNotifiche(true); toast("Notifiche attive: ti avvisiamo se cambia qualcosa."); b.remove(); if (!$("#view-account").hidden) renderAccount(); }
  catch (ex) { toast(ex.message); b.disabled = false; }
});

/* «Voglia di sushi»: promemoria facoltativo e spento di base. Si propone solo in un riquadro dopo un ordine (mai una finestra che si apre)
   e si accende o spegne dalla pagina Account. Chi dice di no non se lo vede più chiedere. */
const vogliaDetto = () => store.get("yugo-voglia", "");   // "si" · "no" · "" = mai chiesto
const iscrizionePush = async () => { const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : null; return reg && reg.pushManager ? reg.pushManager.getSubscription() : null; };
async function vogliaCambia(si) {
  if (si) await attivaNotifiche(false);   // chiede il permesso al telefono, se manca
  const sub = await iscrizionePush();
  if (sub) await api("/push/voglia", { endpoint: sub.endpoint, si, lang: (window.YUGO_I18N && window.YUGO_I18N.lang) || "it" });
  else if (si) throw new Error("Attiva prima le notifiche su questo telefono.");
  store.set("yugo-voglia", si ? "si" : "no");
}
const vogliaRiquadro = () => pushOk() && Notification.permission !== "denied" && !vogliaDetto()
  ? `<div class="voglia"><b>🍣 Te lo ricordiamo noi?</b><p>Se passa una settimana senza ordinare ti mandiamo un messaggio. Al massimo uno a settimana, e lo togli quando vuoi.</p>
      <div><button type="button" class="btn btn-gold btn-sm" data-voglia="si">Sì, ricordamelo</button><button type="button" class="btn btn-ghost btn-sm" data-voglia="no">No, grazie</button></div></div>` : "";
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-voglia]"); if (!b) return;
  const v = b.dataset.voglia, si = v === "cambia" ? b.getAttribute("aria-checked") !== "true" : v === "si";
  b.disabled = true;
  try {
    await vogliaCambia(si);
    toast(si ? "Fatto: al massimo un messaggio a settimana." : v === "no" ? "Va bene, non te lo chiediamo più." : "Spento: niente più promemoria.");
    const r = b.closest(".voglia"); if (r) r.remove();
    disegnaVoglia();
  } catch (ex) { toast(ex.message); }
  b.disabled = false;
});
/* Interruttore nella pagina Account (anche senza account, se il telefono ha già un ordine o le notifiche) */
async function disegnaVoglia() {
  const box = $("#voglia-box"); if (!box) return;
  const ord = store.get("yugo-ultimo-ordine", null);
  if (!pushOk() || Notification.permission === "denied" || !(user || (ord && ord.numero) || vogliaDetto() === "si")) { box.hidden = true; return; }
  const scrivi = (si) => { box.hidden = false; box.innerHTML = `<button type="button" class="interr" role="switch" aria-checked="${si}" data-voglia="cambia"><span><b>🍣 Promemoria «voglia di sushi»</b><small>Se passa una settimana senza ordinare ti mandiamo un messaggio. Al massimo uno a settimana, e lo togli quando vuoi.</small></span><i aria-hidden="true"></i></button>`; };
  scrivi(vogliaDetto() === "si");
  // il server sa la verità: si può spegnere anche dalla notifica
  const sub = await iscrizionePush().catch(() => null); if (!sub) { if (vogliaDetto() === "si") { store.set("yugo-voglia", ""); scrivi(false); } return; }
  const r = await api("/push/voglia", { endpoint: sub.endpoint }).catch(() => null);
  if (r && r.ok && r.si !== (vogliaDetto() === "si")) { store.set("yugo-voglia", r.si ? "si" : vogliaDetto() ? "no" : ""); scrivi(r.si); }
}

/* Toglie gli asterischi dal testo dei piatti */
const pul = (s) => String(s ?? "").replace(/\*/g, "").replace(/\s{2,}/g, " ").replace(/\s+([,.])/g, "$1").trim();

/* Quale menu si vede: "ristorante" (scheda Menu) o "casa" (scheda Ordina) */
let MODO = "ristorante";
/* Pranzo o cena? Dalle 00:00 alle 16:00 (ora italiana) menu del pranzo, poi quello della cena. */
function oraRoma() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { min: (+p.hour % 24) * 60 + +p.minute, weekend: p.weekday === "Sat" || p.weekday === "Sun" };
}
const servizio = () => {
  const [h, m] = String(R.cambioMenu || "16:00").split(":").map(Number);
  return oraRoma().min <= h * 60 + m ? "pranzo" : "cena";
};
const aPranzo = () => !!R.allYouCanEatPranzo && servizio() === "pranzo";
const menuAttivo = () => {
  if (!(MODO === "ristorante" && R.menuRistorante && R.menuRistorante.length)) {
    const f = famAtt(), no = new Set(f && f.i === 0 ? R.familyNonF1 || [] : []); // con il Family F1 niente sashimi, carpaccio e special roll
    return (R.menu || []).filter((c) => !c.soloRistorante) // piatti special e dim sum non vanno da asporto
      .map((c) => no.size ? { ...c, piatti: c.piatti.filter((p) => !no.has(p.n)) } : c).filter((c) => c.piatti.length);
  }
  if (!aPranzo()) return R.menuRistorante;
  const no = new Set(R.nonAPranzo || []), max1 = new Set(R.max1Pranzo || []);
  return R.menuRistorante
    .map((c) => ({ ...c, piatti: c.piatti.filter((p) => p.n == null || !no.has(p.n)).map((p) => max1.has(p.n) ? { ...p, max1: true } : p) }))
    .filter((c) => c.piatti.length);
};
const ayceAttivo = () => {
  if (!aPranzo()) return R.allYouCanEat || null;
  const a = R.allYouCanEatPranzo;
  return { ...a, prezzo: oraRoma().weekend && a.prezzoWeekend ? a.prezzoWeekend : a.prezzo };
};
const aycePrezzo = () => (ayceAttivo() && ayceAttivo().prezzo) || null;
function ayceHTML() {
  const a = ayceAttivo(); if (!a) return "";
  return `<details class="ayce-d"><summary class="ayce-head"><span><b>${esc(a.titolo)}</b><small>${esc(a.quando || "")}</small></span><span class="ayce-price">€ ${euro(a.prezzo)}</span></summary>
    <ul class="ayce-list">${(a.righe || []).map((r) => `<li>${esc(r)}</li>`).join("")}</ul></details>`;
}
let menuReset = () => {};

function cambiaModo(m) {
  if (MODO !== m) { MODO = m; menuReset(); }
  mostraModo();
}
function mostraModo() {
  const casa = MODO === "casa", f = (l) => l.map(([a, b]) => `${a}–${b}`).join(" e ");
  $("#menu-tit").textContent = casa ? "Ordina a casa" : "Menu";
  $("#menu-note").textContent = casa ? (SOSPESA ? "Solo ritiro al ristorante" : `Consegna (minimo € ${ORD.minimo}) o ritiro`)
    : (aPranzo() ? R.notaMenuPranzo : R.notaMenuCena) || R.notaMenuRistorante || "";
  $("#menu-altro").innerHTML = casa ? `<span>Mangi da noi?</span> <a href="#menu" data-go="menu">Vedi il menu del ristorante</a>` : ORD ? `<span>Vuoi mangiare a casa?</span> <a href="#ordina" data-go="ordina">Ordina a casa</a>` : "";
  let pdf = $("#menu-pdf");
  if (!pdf && R.menuPdfPranzo) { pdf = document.createElement("a"); pdf.id = "menu-pdf"; pdf.className = "menu-pdf"; pdf.target = "_blank"; pdf.rel = "noopener"; pdf.href = R.menuPdfPranzo; pdf.innerHTML = `<span aria-hidden="true">📄</span><span><b>Menu All You Can Eat pranzo</b><small>Sfoglia il menu completo con le foto (PDF)</small></span>`; }
  if (pdf) { pdf.hidden = casa; if (aPranzo()) $("#menu-ayce").after(pdf); else $("#menu-fondo").prepend(pdf); }   // solo al ristorante: a pranzo in alto, a cena in fondo
  const reg = $("#menu-regole"); reg.hidden = !casa;
  if (casa) reg.querySelector("ul").innerHTML = [`Ritiro ${f(ORD.fasce)}`, ...(R.regoleFormule || []).filter((r) => !SOSPESA || !/^(Consegna|Costo consegna)/.test(r))].map((r) => `<li>${esc(r)}</li>`).join("");
  const box = $("#menu-ayce");
  if (box) { box.hidden = casa || !ayceAttivo(); box.innerHTML = casa ? "" : ayceHTML(); }
  disegnaFamily();
}


/* ------------------------------------------------------------------ */
/* Ordine da casa: carrello, consegna o ritiro, invio su Telegram      */
/* ------------------------------------------------------------------ */
const ORD = R.ordini || null;
/* Consegne a domicilio sospese (config.js → ordini.consegnaSospesa): resta solo l'asporto */
if (ORD && (ORD.consegnaSospesaGiorni || []).includes(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }))) ORD.consegnaSospesa = true;   // solo oggi niente consegne
const SOSPESA = !!(ORD && ORD.consegnaSospesa);
/* orario del giorno (con le eccezioni) */
function orarioDi(iso) {
  const dow = (parseISO(iso).getDay() + 6) % 7, o = R.orari || [];
  if (chiusoData(iso)) return "Chiuso";
  const ore = (o[dow] || {}).ore || "";
  return /chius/i.test(ore) ? ((o.find((x) => !/chius/i.test(x.ore)) || {}).ore || ore) : ore;
}
/* avviso rosso (es. cambio del giorno di chiusura): riquadro in home */
function avvisoRosso() {
  const a = R.avvisoRosso, vivo = a && isoDate(new Date()) <= a.fino;
  let box = $("#avviso-rosso");
  if (!vivo) { if (box) box.remove(); return; }
  const html = `<span class="ar-ico" aria-hidden="true">📢</span><div><b>${esc(a.titolo)}</b><span>${esc(a.testo)}</span></div>`;
  if (!box) { box = document.createElement("div"); box.id = "avviso-rosso"; box.className = "avviso-rosso"; box.setAttribute("role", "alert"); $(".scelte").insertAdjacentElement("afterend", box); }
  box.innerHTML = html;
}
/* Chi arriva dal vecchio indirizzo (dominio.js aggiunge ?nuovo=1): glielo diciamo una volta */
function avvisoIndirizzo() {
  if (!/[?&]nuovo=1/.test(location.search)) return;
  history.replaceState(history.state, "", location.pathname + location.search.replace(/[?&]nuovo=1/, "").replace(/^&/, "?") + location.hash);
  $(".hero").insertAdjacentHTML("afterend", `<div class="avviso-rosso casa" role="status"><span class="ar-ico" aria-hidden="true">🏠</span><div><b>Il nostro nuovo indirizzo è yugosestri.com</b>
    <span>Se avevi Yugo sulla schermata Home del telefono, toglilo e aggiungilo di nuovo da qui. Se avevi un account, accedi di nuovo.</span></div></div>`);
}
const bannerSospesa = () => SOSPESA ? `<div class="sospeso" role="status"><svg class="cantiere" viewBox="0 0 64 52" width="58" height="47" aria-hidden="true"><defs><clipPath id="cant-clip"><rect x="5" y="12" width="54" height="14" rx="2"></rect></clipPath></defs><circle cx="14" cy="8" r="4" fill="#FF8A00"></circle><circle cx="50" cy="8" r="4" fill="#FF8A00"></circle><rect x="12.5" y="10" width="3" height="3" fill="#6B7280"></rect><rect x="48.5" y="10" width="3" height="3" fill="#6B7280"></rect><rect x="5" y="12" width="54" height="14" rx="2" fill="#F5B700"></rect><g clip-path="url(#cant-clip)" fill="#1F2937"><path d="M2 26 14 12h7L9 26Z"></path><path d="M16 26 28 12h7L23 26Z"></path><path d="M30 26 42 12h7L37 26Z"></path><path d="M44 26 56 12h7L51 26Z"></path></g><rect x="12" y="26" width="4" height="20" fill="#6B7280"></rect><rect x="48" y="26" width="4" height="20" fill="#6B7280"></rect><rect x="7" y="45" width="14" height="4" rx="1.5" fill="#4B5563"></rect><rect x="43" y="45" width="14" height="4" rx="1.5" fill="#4B5563"></rect></svg><div><b>Consegne a domicilio temporaneamente sospese</b><span>Puoi sempre ordinare da asporto e ritirare da noi.</span></div></div>` : "";
/* Consegne riattivate: per qualche giorno un omino smonta piano piano il cantiere e arriva lo scooter */
const RIAPERTA = !SOSPESA && ORD && ORD.consegnaRiapertaFino && isoDate(new Date()) <= ORD.consegnaRiapertaFino;
const bannerRiaperta = () => RIAPERTA ? `<div class="sospeso riaperto" role="status"><svg class="omino-anim" viewBox="0 0 120 54" width="132" height="59" aria-hidden="true"><line x1="0" y1="50.5" x2="120" y2="50.5" stroke="currentColor" stroke-opacity=".25" stroke-width="1"></line><g class="oa-trans"><g class="oa-barr"><defs><clipPath id="oa-clip"><rect x="42" y="18" width="36" height="10" rx="1.5"></rect></clipPath></defs><circle cx="48" cy="14" r="3" fill="#FF8A00"></circle><circle cx="72" cy="14" r="3" fill="#FF8A00"></circle><rect x="42" y="18" width="36" height="10" rx="1.5" fill="#F5B700"></rect><g clip-path="url(#oa-clip)" fill="#1F2937"><path d="M38 28 47 18h5l-9 10Z"></path><path d="M49 28 58 18h5l-9 10Z"></path><path d="M60 28 69 18h5l-9 10Z"></path><path d="M71 28 80 18h5l-9 10Z"></path></g><rect x="46.5" y="28" width="3" height="21" fill="#6B7280"></rect><rect x="70.5" y="28" width="3" height="21" fill="#6B7280"></rect><rect x="43" y="47" width="10" height="3" rx="1" fill="#4B5563"></rect><rect x="67" y="47" width="10" height="3" rx="1" fill="#4B5563"></rect></g><g class="oa-man"><path d="M28 13a5 5 0 0 1 10 0Z" fill="#F5B700"></path><rect x="27" y="12.4" width="12" height="1.6" rx=".8" fill="#F5B700"></rect><circle cx="33" cy="17" r="3.4" fill="#F1C9A5"></circle><rect x="30" y="21" width="6" height="13" rx="2.5" fill="#FF8A00"></rect><rect x="30" y="25" width="6" height="1.4" fill="#E5E7EB"></rect><path d="M35 23.5 42 22" stroke="#F1C9A5" stroke-width="2" stroke-linecap="round"></path><g stroke="#1E3A8A" stroke-width="2.4" stroke-linecap="round"><line class="oa-g1" x1="32" y1="33" x2="31" y2="49.5"></line><line class="oa-g2" x1="34" y1="33" x2="35" y2="49.5"></line></g></g></g><g class="oa-moto"><circle cx="46" cy="45.5" r="4.5" fill="#1F2937"></circle><circle cx="46" cy="45.5" r="1.8" fill="#9CA3AF"></circle><circle cx="72" cy="45.5" r="4.5" fill="#1F2937"></circle><circle cx="72" cy="45.5" r="1.8" fill="#9CA3AF"></circle><path d="M44 42h22l4-8h4l-3 11H46Z" fill="#D94A38"></path><path d="M69 34l-3-8h-3" stroke="#374151" stroke-width="2" fill="none" stroke-linecap="round"></path><rect x="43" y="26" width="13" height="12" rx="2" fill="#C9A55A"></rect><path d="M46.5 32h6" stroke="#03132D" stroke-width="1.4" stroke-linecap="round"></path></g></svg><div><b>Consegne a domicilio di nuovo attive!</b><span>Puoi fartelo portare a casa già oggi, oppure ordinare fino a 5 giorni prima.</span></div></div>` : "";
/* Allergeni: numeri del menu stampato (config.js → allergeni) */
const allergeniDi = (n) => (n != null && (R.allergeni || {})[n]) || [];
const allergeniRiga = (p) => { const l = allergeniDi(p.n); return l.length ? `<small class="dish-all"><span>Allergeni</span> <span class="notranslate">${l.join(" · ")}</span></small>` : ""; };
/* Asterisco dei surgelati (config.js → surgelati) */
const stella = (p) => (R.surgelati || []).includes(p.n) ? `<i class="stella" title="Può contenere ingredienti surgelati">*</i>` : "";
const allergeniNomi = (l) => l.map((x) => `<span>${esc((R.allergeniNomi || {})[x] || x)}</span>`).join(", ");
let carrello = store.get("yugo-carrello", {});
const chiave = (p) => String(p.n != null ? p.n : p.nome);
const righeCarrello = () => Object.values(carrello).filter((r) => r.q > 0);
const pezzi = () => righeCarrello().reduce((a, r) => a + r.q, 0);
const subtotale = () => Math.round(righeCarrello().reduce((a, r) => a + r.q * r.prezzo, 0) * 100) / 100;
const salvaCarrello = () => store.set("yugo-carrello", carrello);

/* Menu Family da casa: scelto F1…F4, i piatti costano 0 e se ne prendono al massimo quanti ne prevede il menu */
const FORMULE = (R.formule || []).map((f, i) => ({ ...f, i, piatti: parseInt(f.quando, 10) || 0, bibite: parseInt((String(f.quando).match(/\+\s*(\d+)\s*bibit/) || [])[1], 10) || 0 }));
let FAM = store.get("yugo-family", null);
if (FAM == null || !FORMULE[FAM]) FAM = null;
let FAMVEDI = FAM != null;   // nella pagina Ordina: false = «Piatti singoli», true = «Menu Family»
function famAtt() { return ORD && MODO === "casa" && FAM != null ? FORMULE[FAM] : null; }
function famBlocco(p, f) {
  const n = pezzi(), q = (carrello[chiave(p)] || {}).q || 0;
  if (n >= f.piatti) return `Hai già scelto tutti i piatti del menu (${f.piatti}).`;
  if ((R.familyUnaVolta || []).includes(p.n) && q >= 1) return "Questo piatto si ordina una volta sola.";
  for (const [tipo, nums] of Object.entries(R.familyLimite || {})) {
    if (!nums.includes(p.n)) continue;
    const gia = righeCarrello().filter((r) => nums.includes(r.n)).reduce((a, r) => a + r.q, 0);
    if (gia >= f.i) return `Con questo menu ${tipo} al massimo ${f.i}.`; // F2 = 1, F3 = 2, F4 = 3
  }
  return null;
}
function scegliFamily(i) {
  const nuovo = i === "" || i == null ? null : Number(i);
  if (nuovo === FAM) return;
  if (pezzi()) { carrello = {}; salvaCarrello(); toast("Hai cambiato menu: l'ordine è stato svuotato."); }
  FAM = nuovo; if (nuovo != null) FAMVEDI = true; store.set("yugo-family", FAM);
  disegnaFamily(); menuReset(); aggiornaBarra();
}
function disegnaFamily() {
  let box = $("#menu-family");
  if (!box && $("#menu-ayce")) { box = document.createElement("div"); box.id = "menu-family"; box.className = "fam-bar"; $("#menu-ayce").after(box); }
  if (!box) return;
  const vedi = !!ORD && MODO === "casa" && FORMULE.length > 0, f = famAtt(), daScegliere = vedi && FAMVEDI && !f;
  $("#menu-list").hidden = $("#menu-chips").hidden = daScegliere;
  box.hidden = !vedi; if (!vedi) { box.innerHTML = ""; return; }
  box.innerHTML = `${bannerSospesa()}${bannerRiaperta()}<div class="tabs2" role="tablist" aria-label="Come vuoi ordinare?">
      <button type="button" role="tab" data-comeordino="piatti" aria-selected="${!FAMVEDI}">Piatti singoli</button><button type="button" role="tab" data-comeordino="family" aria-selected="${FAMVEDI}">Menu Family</button></div>
    ${FAMVEDI ? `<p class="fam-testo">Prezzo fisso, bibite incluse. Quanti piatti vuoi?</p><div class="fam-griglia" role="tablist">${FORMULE.map((x) => famBottone(x, "data-fam", f === x)).join("")}</div>${f ? `<p class="fam-count"></p>` : ""}` : ""}`;
  aggiornaFam();
}
function aggiornaFam() {
  const f = famAtt(), n = pezzi(), full = !!f && n >= f.piatti;
  const el = $("#menu-family .fam-count");
  if (el && f) { el.textContent = `${n} di ${f.piatti} piatti scelti`; el.classList.toggle("full", full); }
  const l = $("#menu-list"); if (l) l.classList.toggle("famfull", full);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("#menu-family [data-fam]"); if (b) return scegliFamily(b.dataset.fam);
  const c = e.target.closest("[data-comeordino]"); if (!c) return;
  FAMVEDI = c.dataset.comeordino === "family";
  if (!FAMVEDI && FAM != null) scegliFamily(""); else disegnaFamily();
});

function qtyHTML(p) {
  const k = chiave(p), q = (carrello[k] && carrello[k].q) || 0;
  return q
    ? `<span class="qty on" data-k="${esc(k)}"><button type="button" data-d="-1" aria-label="Togli un ${esc(pul(p.nome))}">−</button><output>${q}</output><button type="button" data-d="1" aria-label="Aggiungi un ${esc(pul(p.nome))}">+</button></span>`
    : `<span class="qty" data-k="${esc(k)}"><button type="button" class="qty-add" data-d="1" aria-label="Aggiungi ${esc(pul(p.nome))} all'ordine">+</button></span>`;
}
function cambiaQta(p, d) {
  const f = famAtt();
  if (f && d > 0) { const no = famBlocco(p, f); if (no) { toast(no); return false; } }
  const k = chiave(p), r = carrello[k] || { n: p.n ?? null, nome: pul(p.nome), prezzo: f ? 0 : p.prezzo, q: 0 };
  r.q = Math.max(0, Math.min(20, r.q + d));
  if (r.q) carrello[k] = r; else delete carrello[k];
  salvaCarrello(); aggiornaBarra();
}
function aggiornaBarra() {
  const bar = $("#cart-bar"); if (!bar) return;
  const n = pezzi(), vedi = ORD && MODO === "casa" && n > 0 && !$("#view-menu").hidden;
  bar.hidden = !vedi; document.body.classList.toggle("has-cart", vedi);
  const f = famAtt();
  if (vedi) $("#cart-bar-txt").innerHTML = `<b>${n} ${n === 1 ? "piatto" : "piatti"}</b> · € ${euro(f ? f.prezzo : subtotale())}`;
  aggiornaFam();
}

/* Giorni in cui si può ordinare: oggi e i prossimi giorni (ORD.giorniAvanti), senza i giorni di chiusura */
/* giorno chiuso? (martedì di solito, con le eccezioni di una sola volta in config) */
function chiusoData(iso) {
  if ((R.chiusiExtra || []).includes(iso)) return true;
  if ((R.apertiExtra || []).includes(iso)) return false;
  return (R.giorniChiusi || []).includes(parseISO(iso).getDay());
}
function giorniOrdine() {
  const out = [], b = new Date();
  for (let i = 0; i <= (ORD.giorniAvanti ?? 5); i++) {
    const d = new Date(b.getFullYear(), b.getMonth(), b.getDate() + i);
    if (!chiusoData(isoDate(d))) out.push(isoDate(d));
  }
  return out;
}
const nomeGiorno = (iso) => {
  const oggi = new Date(), dom = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() + 1);
  if (iso === isoDate(oggi)) return "Oggi";
  if (iso === isoDate(dom)) return "Domani";
  return cap(parseISO(iso).toLocaleDateString(LOC(), { weekday: "long", day: "numeric", month: "long" }));
};
/* Orari in cui si può ordinare in quel giorno (oggi: solo da adesso + anticipo) */
function fasceGiorno(data) {
  const now = new Date(), oggi = data === isoDate(now), m = now.getHours() * 60 + now.getMinutes(), anticipo = ORD.anticipo || 40;
  const slots = [];
  const domicilio = ordDati.modo === "consegna";
  const fasce = domicilio ? (ORD.fasceConsegna || ORD.fasce || []) : (ORD.fasce || []);
  for (const [da, a] of fasce) {
    const s = toMin(da), e = toMin(a);
    if (!domicilio && oggi && m > e) continue;
    // Le fasce di domicilio indicano direttamente il primo e l'ultimo orario disponibile.
    const ultimo = domicilio ? e : e + 30;
    for (let t = s; t <= ultimo; t += 15) if (!oggi || t >= m + anticipo) slots.push(fromMin(t));
  }
  return { slots };
}

let ordDati = store.get("yugo-ordine-dati", { modo: "consegna", zona: 0, indirizzo: "", ora: "", note: "" });
/* Consegna: il costo dipende dai km in auto dal ristorante (fasce in config.js → ordini.zone) */
const zonaDaKm = (km) => { const z = ORD.zone || []; const i = z.findIndex((x) => x.fino != null && km <= x.fino); return i < 0 ? z.length - 1 : i; };
const oraDiPunta = (z, t) => ((z && z.noOre) || []).some(([a, b]) => t >= a && t < b);
const nomeZona = (z) => `${z.nome}${z.info ? ` (${z.info})` : ""} · € ${euro(z.costo)}`;
let DIST = store.get("yugo-dist3", {}), distInCorso = "";
const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const PAESI = () => (ORD.paesi || []).filter((p) => (ORD.zone || [])[p.fascia]);
function paeseNelTesto(t) {   // "Via Roma 5, Riva Trigoso" → Riva Trigoso
  const n = " " + norm(t) + " ";
  const nomi = PAESI().flatMap((p) => [p.nome, ...(p.anche || [])].map((x) => [norm(x), p])).sort((a, b) => b[0].length - a[0].length);
  const h = nomi.find(([x]) => n.includes(" " + x + " "));
  return h ? h[1] : null;
}
function viaParole(t) {       // le parole che identificano la via ("via arturo rossi 5, sestri" → arturo, rossi)
  const via = norm(String(t).split(",")[0]), paesi = new Set(PAESI().flatMap((p) => [p.nome, ...(p.anche || [])].flatMap((x) => norm(x).split(" "))));
  return via.split(" ").filter((w) => w.length >= 3 && !/^\d/.test(w) && !paesi.has(w) && !["via", "viale", "piazza", "corso", "salita", "vico", "localita", "loc", "largo", "strada", "della", "delle", "dei", "del"].includes(w));
}
/* Le vie dove consegniamo: vie.json = stradario ufficiale (ANNCSU, Agenzia Entrate-Istat) con tutti i numeri civici,
   più le vie di OpenStreetMap e le vieExtra di config.js. Così il sito sa se via e numero esistono davvero.
   Se un indirizzo vero non fosse nell'elenco, il cliente può confermarlo lo stesso: l'ordine arriva con un avviso da controllare. */
let VIE = null;
const civNorm = (t) => String(t || "").toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/^(\d+)(BIS|R|ROSSO)$/, "$1$2").replace(/ROSSO$/, "R");
function caricaVie() {
  if (!VIE) VIE = fetch("vie.json?v=2").then((r) => r.json()).then((d) => {
    const l = (d.v || []).map(([via, ci, loc, lat, lon, civ]) => {
      const v = { via, comune: d.c[ci], loc: loc || "", lat, lon, alt: civ === "o", civ: null };
      if (civ && civ !== "o" && civ !== "?") {   // "35:12,-40|35A|36:..." → numero → posizione
        v.civ = new Map(civ.split("|").map((x) => { const [n, o] = x.split(":"); const [dy, dx] = (o || "").split(",").map(Number);
          return [n, o ? { lat: lat + dy / 1e5, lon: lon + dx / 1e5 } : null]; }));
      }
      return v;
    });
    for (const v of ORD.vieExtra || []) l.push({ via: v.via, comune: v.paese, loc: "", lat: v.lat, lon: v.lon, alt: false, civ: null });
    for (const v of l) { v.n = nomeVia(v.via); v.dove = v.loc && norm(v.loc) !== norm(v.comune) ? `${v.loc} (${v.comune})` : v.comune; }
    return l;
  }).catch(() => { VIE = null; return []; });
  return VIE;
}
const vicinoA = (v) => { const P = ORD.posizione; return (v.lat - P.lat) ** 2 + ((v.lon - P.lon) * 0.72) ** 2; };
/* il numero civico scritto: l'ultimo numero prima della virgola ("via 4 novembre 12" → 12; "35/a" → 35A) */
function civicoScritto(testo) {
  const parti = String(testo).split(",");
  const trova = (parte) => {
    const m = [...parte.matchAll(/(?:^|\s)(\d+)\s*(?:\/\s*)?([a-z]{1,2}|bis|rosso)?(?=\s|$)/gi)];
    if (!m.length) return "";
    const x = m[m.length - 1];
    if (m.length === 1 && /^\s*(via|corso|piazza|viale)?\s*\d+$/i.test(parte.trim()) && parte === parti[0]) return "";
    return civNorm(x[1] + (x[2] || ""));
  };
  let n = trova(parti[0]);
  if (!n && parti[1] && /^\s*(n\.?|n°)?\s*\d+\s*(\/\s*)?([a-z]{1,2}|bis|rosso)?\s*$/i.test(parti[1])) n = civNorm(parti[1].replace(/^\s*(n\.?|n°)/i, ""));   // "Via Tosi, 35"
  return n;
}
const distanza1 = (a, b) => {   // al massimo una lettera sbagliata (errori di battitura)
  if (Math.abs(a.length - b.length) > 1) return false; if (a === b) return true;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  if (i >= Math.min(a.length, b.length) - 1) return false;   // l'ultima lettera conta (castagni ≠ castagna)
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1);
};
/* le vie dell'elenco che corrispondono a quello che ha scritto il cliente */
const NUMERI = { ii: 2, iii: 3, iv: 4, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15, xvi: 16, xvii: 17, xviii: 18, xix: 19, xx: 20, xxi: 21, xxii: 22, xxiii: 23, xxiv: 24, xxv: 25, xxvi: 26, xxvii: 27, xxviii: 28, xxix: 29, xxx: 30,
  due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12, venti: 20, ventuno: 21, ventidue: 22, ventitre: 23, ventiquattro: 24, venticinque: 25, ventisei: 26, ventisette: 27, ventotto: 28, ventinove: 29, trenta: 30 };
const numParola = (w) => (NUMERI[w] != null ? String(NUMERI[w]) : w);
const nomeVia = (t) => norm(t).split(" ").map(numParola).join(" ");
// frazioni e modi brevi di scrivere il paese → comune
const FRAZ = { "riva trigoso": "Sestri Levante", riva: "Sestri Levante", trigoso: "Sestri Levante", loto: "Sestri Levante", libiola: "Sestri Levante", "santa vittoria": "Sestri Levante", sestri: "Sestri Levante",
  "cavi di lavagna": "Lavagna", cavi: "Lavagna", "santa giulia": "Lavagna", massasco: "Casarza Ligure", bargone: "Casarza Ligure", casarza: "Casarza Ligure", "san salvatore": "Cogorno", castiglione: "Castiglione Chiavarese" };
async function trovaVie(testo, rigido) {
  const vie = await caricaVie(); if (!vie.length) return null;
  const n = " " + norm(testo) + " ";
  const num = civicoScritto(testo);
  // 1) il paese scritto dal cliente (comune, frazione o località)
  const scritti = new Set(), togli = new Set();
  for (const [k, c] of Object.entries(FRAZ)) if (n.includes(" " + k + " ")) { scritti.add(c); togli.add(k); }
  for (const v of vie) {
    const c = norm(v.comune);
    if (n.includes(" " + c + " ")) { scritti.add(v.comune); togli.add(c); }
    const l = norm(v.loc); if (l.length >= 4 && n.includes(" " + l + " ")) { scritti.add(v.comune); togli.add(l); }
  }
  // 2) le parole della via: senza numero civico, tipo (via, piazza…), paese; numeri romani e in lettere → cifre
  const TIPI = new Set(["via", "viale", "piazza", "piazzale", "corso", "salita", "vico", "vicolo", "largo", "localita", "loc", "strada", "lungomare", "passeggiata", "traversa", "frazione", "contrada", "fraz", "p", "za", "zza", "c", "so", "v", "le"]);
  const VUOTE = new Set(["di", "del", "della", "dei", "delle", "degli", "da", "e", "n", "d"]);
  let prima = " " + norm(String(testo).split(",")[0]) + " ";
  if (!String(testo).includes(",")) for (const t of [...togli].sort((x, y) => y.length - x.length)) prima = prima.split(" " + t + " ").join(" ");
  const tok = prima.trim().split(" ").filter(Boolean);
  if (num) {   // togliamo il numero civico (l'ultimo numero) e la sua lettera
    let j = -1; tok.forEach((w, i) => { if (/^\d/.test(w)) j = i; });
    if (j >= 0) tok.splice(j, /^\d+$/.test(tok[j]) && /^([a-z]|bis|rosso)$/.test(tok[j + 1] || "") ? 2 : 1);
  }
  const tipo = tok[0] && TIPI.has(tok[0]) ? ({ v: "via", c: "corso", p: "piazza", loc: "localita", fraz: "frazione" }[tok[0]] || tok[0]) : "";
  const parole = tok.filter((w) => !TIPI.has(w) && !VUOTE.has(w)).map(numParola);
  if (!parole.length) return [];
  // 3) mentre scrive: ogni parola può essere l'inizio di una parola della via; per controllare: parole intere (o una lettera sbagliata)
  const haParola = rigido ? (v, w) => v.n.split(" ").some((x) => x === w || (w.length >= 5 && distanza1(x, w)))
    : (v, w) => (" " + v.n).includes(" " + w);
  let c = vie.filter((v) => parole.every((w) => haParola(v, w)));
  const uff = c.filter((v) => !v.alt); if (uff.length) c = uff;   // prima lo stradario ufficiale
  if (scritti.size) { const nel = c.filter((v) => scritti.has(v.comune)); if (nel.length) c = nel; else if (rigido) return []; }   // nel paese scritto quella via non c'è
  const esatte = c.filter((v) => parole.every((w) => (" " + v.n + " ").includes(" " + w + " "))); if (esatte.length) c = esatte;
  if (tipo) { const t = c.filter((v) => v.n.startsWith(tipo + " ")); if (t.length) c = t; }
  return c.sort((x, y) => (num ? (y.civ && y.civ.has(num) ? 1 : 0) - (x.civ && x.civ.has(num) ? 1 : 0) : 0) || (y.n.startsWith(parole[0]) - x.n.startsWith(parole[0])) || vicinoA(x) - vicinoA(y));
}
async function suggerisciVie(testo) {
  if (!ORD.posizione || norm(testo).length < 3) return [];
  const num = civicoScritto(testo);
  const c = (await trovaVie(testo)) || [];
  const visti = new Set(), out = [];
  for (const v of c) {
    const k = v.n + "|" + v.comune; if (visti.has(k)) continue; visti.add(k);
    if (num && v.civ && !v.civ.has(num) && out.length) continue;   // con il numero: solo le vie dove quel numero c'è
    const p = num && v.civ && v.civ.get(num);
    out.push({ etichetta: `${num ? `${v.via} ${num}` : v.via}, ${v.loc || v.comune}`, via: v.via, paese: v.dove, comune: v.comune, lat: p ? p.lat : v.lat, lon: p ? p.lon : v.lon, num, civOk: !num || !v.civ || v.civ.has(num) });
    if (out.length >= 6) break;
  }
  return out;
}
async function distanzaDaPunto(s) {
  const P = ORD.posizione;
  const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${P.lon},${P.lat};${s.lon},${s.lat}?overview=false`).then((x) => x.json()).catch(() => null);
  const m = r && r.routes && r.routes[0] && r.routes[0].distance;
  const km = m != null ? m / 1000 : Math.sqrt(vicinoA(s)) * 111 * 1.35;   // senza percorso: in linea d'aria, un po' di più
  return { km: Math.round(km * 10) / 10, dove: s.etichetta, comune: s.paese, ok: true };
}
async function calcolaDistanza(ind) {
  const k = String(ind || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (k.length < 5 || !ORD.posizione) return null;
  if (DIST[k]) return DIST[k];
  const c = await trovaVie(ind, true);
  if (c == null) return { errore: true };
  if (!c.length) return { nonEsiste: true, scritto: String(ind).split(",")[0].replace(/\s+\d+\s*[a-z]?\s*$/i, "").trim() };
  const v = c[0], num = civicoScritto(ind);
  if (!num) return { senzaNumero: true, dove: `${v.via}, ${v.dove}` };
  if (v.civ && !v.civ.has(num)) {   // la via c'è ma quel numero no: proponiamo i numeri vicini
    const base = parseInt(num, 10), vicini = [...v.civ.keys()].map((x) => [x, Math.abs(parseInt(x, 10) - base)]).sort((x, y) => x[1] - y[1]).slice(0, 4).map((x) => x[0]).sort((x, y) => parseInt(x, 10) - parseInt(y, 10));
    const r = await distanzaDaPunto({ lat: v.lat, lon: v.lon, etichetta: `${v.via} ${num}, ${v.dove}`, paese: v.comune });
    return { ...r, numeroNo: true, num, via: v.via, vicini };
  }
  const p = v.civ && v.civ.get(num);
  const r = await distanzaDaPunto({ lat: p ? p.lat : v.lat, lon: p ? p.lon : v.lon, etichetta: `${v.via} ${num}, ${v.dove}`, paese: v.comune });
  if (r && !r.errore) { r.verificato = !!(v.civ && v.civ.has(num)); DIST[k] = r; store.set("yugo-dist3", DIST); }
  return r;
}
/* Sconto sugli ordini dal sito (consegna o ritiro): lo decide il bot, qui lo mostriamo */
let SCONTI = null, scontiQuando = 0;
function caricaSconti(forza) {
  if (!WORKER || DEMO || !user || !user.verified || !backend) return Promise.resolve(null);
  if (!forza && SCONTI && Date.now() - scontiQuando < 60000) return Promise.resolve(SCONTI);
  return backend.token().then((t) => api("/sconti/me", { idToken: t })).then((d) => { SCONTI = d; scontiQuando = Date.now(); return d; }).catch(() => SCONTI);
}
const percSconto = () => (user && SCONTI && SCONTI.attiva && SCONTI.prossimo) || 0;
const nomeSconto = () => SCONTI && SCONTI.prossimoTipo === "fedelta" ? "Buono fedeltà" : "Sconto primo ordine";
function apriCarrello() {
  const s = $("#carrello"); s.hidden = false; document.documentElement.classList.add("no-scroll");
  disegnaCarrello();
  const prima = percSconto();
  caricaSconti().then(() => {
    const a = document.activeElement;
    if (!s.hidden && percSconto() !== prima && !(a && a.closest && a.closest("#ord-body input, #ord-body textarea, #ord-body select")) && !$("#ord-body .ord-ok")) disegnaCarrello();
  });
}
function chiudiCarrello() { $("#carrello").hidden = true; document.documentElement.classList.remove("no-scroll"); }
document.addEventListener("click", (e) => { if (e.target.closest("#carrello [data-close]")) chiudiCarrello(); });

/* ------------------------------------------------------------------ */
/* Segui l'ordine: ricevuto → in preparazione → in viaggio / pronto    */
/* ------------------------------------------------------------------ */
const chipGiorno = (iso) => {
  const n = nomeGiorno(iso); if (n === "Oggi" || n === "Domani") return n;
  const d = parseISO(iso); return cap(d.toLocaleDateString(LOC(), { weekday: "short" }).replace(".", "")) + " " + d.getDate();
};
const promoOnline = () => { const o = isoDate(new Date()); return o >= "2026-11-11" && o <= "2026-11-22"; };
const ANIM_TRK = {
  ricevuto: `<svg viewBox="0 0 120 70" class="trk-svg" aria-hidden="true"><rect x="38" y="8" width="44" height="56" rx="5" fill="#F7F2E8"/><path d="M46 20h28M46 28h22M46 36h26" stroke="#B9B2A3" stroke-width="3" stroke-linecap="round"/><circle cx="76" cy="50" r="13" fill="#2E9E5B"/><path class="trk-check" d="M69 50l5 5 9-10" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  prep: `<svg viewBox="0 0 120 70" class="trk-svg" aria-hidden="true"><path class="trk-steam" d="M38 30c-4-5 4-8 0-14" fill="none" stroke="#C9A55A" stroke-width="2.4" stroke-linecap="round"/><path class="trk-steam s2" d="M56 30c-4-5 4-8 0-14" fill="none" stroke="#C9A55A" stroke-width="2.4" stroke-linecap="round"/><rect x="14" y="54" width="92" height="8" rx="3" fill="#9A6A3A"/><g><circle cx="38" cy="44" r="9" fill="#14202E"/><circle cx="38" cy="44" r="6.5" fill="#fff"/><circle cx="38" cy="44" r="2.8" fill="#F26B4F"/><circle cx="58" cy="44" r="9" fill="#14202E"/><circle cx="58" cy="44" r="6.5" fill="#fff"/><circle cx="58" cy="44" r="2.8" fill="#3FAE6A"/></g><g class="trk-knife"><path d="M72 30h24l-2 6H72Z" fill="#D7DEE8"/><rect x="95" y="29" width="13" height="8" rx="2" fill="#3B2A1A"/></g></svg>`,
  viaggio: `<svg viewBox="0 0 120 70" class="trk-svg" aria-hidden="true"><g class="trk-road" stroke="#C9A55A" stroke-width="2.4" stroke-linecap="round"><path d="M4 64h16M34 64h16M64 64h16M94 64h16M124 64h16"/></g><g class="trk-moto"><path d="M10 34h10M6 42h12M12 50h8" class="trk-wind" stroke="#B9B2A3" stroke-width="2" stroke-linecap="round"/><circle cx="40" cy="54" r="7" fill="#14202E"/><circle cx="40" cy="54" r="2.6" fill="#B9B2A3"/><circle cx="82" cy="54" r="7" fill="#14202E"/><circle cx="82" cy="54" r="2.6" fill="#B9B2A3"/><path d="M36 49h34l6-13h6l-5 18H40Z" fill="#D94A38"/><path d="M80 36l-4-12h-5" stroke="#374151" stroke-width="3" fill="none" stroke-linecap="round"/><rect x="34" y="26" width="22" height="18" rx="3" fill="#C9A55A"/><path d="M40 35h10" stroke="#03132D" stroke-width="2" stroke-linecap="round"/><circle cx="64" cy="24" r="6" fill="#F1C9A5"/><path d="M57 22a7 7 0 0 1 14 0Z" fill="#03132D"/><path d="M60 31h9l2 12h-9Z" fill="#1E3A8A"/></g></svg>`,
  pronto: `<svg viewBox="0 0 120 70" class="trk-svg" aria-hidden="true"><g class="trk-bag"><path d="M42 26h36l-3 38H45Z" fill="#C9A55A"/><path d="M51 26v-5a9 9 0 0 1 18 0v5" fill="none" stroke="#8A6D2F" stroke-width="3"/><text x="60" y="50" text-anchor="middle" font-size="11" font-weight="700" fill="#03132D" font-family="Josefin Sans, sans-serif">YUGO</text></g><path class="trk-spark" d="M92 18l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#F3D58A"/><path class="trk-spark s2" d="M26 30l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5Z" fill="#F3D58A"/></svg>`,
  fine: `<svg viewBox="0 0 120 70" class="trk-svg" aria-hidden="true"><ellipse cx="60" cy="58" rx="30" ry="5" fill="#0B1F45" opacity=".18"/><g class="trk-nigiri"><rect x="40" y="40" width="40" height="15" rx="7" fill="#fff"/><path d="M38 41c6-10 38-10 44 0-8 4-36 4-44 0Z" fill="#F28C6B"/><path d="M48 36l3 7M58 35l2 8M68 36l1 7" stroke="#FBD3C3" stroke-width="1.6"/></g><g class="trk-sticks" stroke="#8A6D2F" stroke-width="3" stroke-linecap="round"><path d="M96 6 66 38"/><path d="M104 12 72 41"/></g></svg>`,
  // lo chef che oggi non ne vuole sapere: braccia incrociate, scuote la testa e sbuffa
  annullato: `<svg viewBox="0 0 160 100" class="trk-svg trk-chef" aria-hidden="true"><ellipse cx="80" cy="95" rx="54" ry="4" fill="#0B1F45" opacity=".15"/><g class="chef-tavolo"><rect x="8" y="86" width="40" height="7" rx="2.5" fill="#9A6A3A"/><path d="M14 84h18l-2.5 3H14Z" fill="#D7DEE8"/><rect x="31" y="83" width="10" height="4.5" rx="1.2" fill="#3B2A1A"/></g><path d="M50 95c0-23 12-35 30-35s30 12 30 35Z" fill="#fff" stroke="#D5D0C6" stroke-width="1.5"/><path d="M71 60l9 7 9-7" fill="#D94A38"/><circle cx="80" cy="73" r="1.6" fill="#C9A55A"/><circle cx="80" cy="81" r="1.6" fill="#C9A55A"/><g class="chef-braccia"><rect x="55" y="72" width="44" height="11" rx="5.5" fill="#fff" stroke="#CFC9BD" stroke-width="1.5" transform="rotate(-7 77 77)"/><rect x="61" y="74" width="44" height="11" rx="5.5" fill="#fff" stroke="#CFC9BD" stroke-width="1.5" transform="rotate(7 83 79)"/><circle cx="58" cy="79" r="4.2" fill="#F1C9A5"/><circle cx="102" cy="80" r="4.2" fill="#F1C9A5"/></g><g class="chef-testa"><circle cx="80" cy="46" r="14" fill="#F1C9A5"/><circle cx="70" cy="22" r="7.5" fill="#fff" stroke="#D5D0C6" stroke-width="1.2"/><circle cx="80" cy="18" r="9" fill="#fff" stroke="#D5D0C6" stroke-width="1.2"/><circle cx="90" cy="22" r="7.5" fill="#fff" stroke="#D5D0C6" stroke-width="1.2"/><rect x="67" y="24" width="26" height="10" rx="2" fill="#fff" stroke="#D5D0C6" stroke-width="1.2"/><path d="M71 40.5l6 2.5M89 40.5l-6 2.5" stroke="#3B2A1A" stroke-width="2.2" stroke-linecap="round"/><path d="M72.5 47h5M82.5 47h5" stroke="#3B2A1A" stroke-width="2.2" stroke-linecap="round"/><path d="M75.5 55.5q4.5-4 9 0" fill="none" stroke="#3B2A1A" stroke-width="2" stroke-linecap="round"/><circle cx="70.5" cy="51" r="2.6" fill="#E8836B" opacity=".45"/><circle cx="89.5" cy="51" r="2.6" fill="#E8836B" opacity=".45"/></g><g class="chef-sbuffo"><path d="M56 32c-5 0-6-6-1-7 0-4 6-4 6 0 4 0 4 6 0 7Z" fill="#E6E1D7"/><path d="M104 32c5 0 6-6 1-7 0-4-6-4-6 0-4 0-4 6 0 7Z" fill="#E6E1D7"/></g><g class="chef-nuvola"><path d="M114 8h36a6 6 0 0 1 6 6v16a6 6 0 0 1-6 6h-24l-9 8 2-8h-5a6 6 0 0 1-6-6V14a6 6 0 0 1 6-6Z" fill="#fff" stroke="#D5D0C6" stroke-width="1.4"/><rect x="122" y="21" width="20" height="8" rx="4" fill="#F7F2E8" stroke="#D5D0C6"/><path d="M121 22c3-6 19-6 22 0-4 2-18 2-22 0Z" fill="#F28C6B"/><path d="M119 32 145 12" stroke="#B42318" stroke-width="3.2" stroke-linecap="round"/></g></svg>`
};
function slotMs(o) { const t = parseISO(o.data); const [h, m] = String(o.ora || "0:0").split(":").map(Number); t.setHours(h, m, 0, 0); return t.getTime(); }
function faseOrdine(o) {
  if (o.stato === "annullata_ristorante") return -1;
  const slot = slotMs(o), now = Date.now(), casa = o.modo === "consegna";
  if (now >= slot + (casa ? 10 : 20) * 60000) return 3;
  if (now >= slot - (casa ? 15 : 5) * 60000) return 2;
  if (now >= slot - 35 * 60000) return 1;
  return 0;
}
/* La scena del viaggio (ristorante → motorino → casa) sta in viaggio.js e si scarica solo se c'è un ordine */
function montaViaggi(dove, tutto) {
  dove.querySelectorAll("[data-viaggio]").forEach((h) => import("./viaggio.js?v=88").then((m) => { if (h.isConnected && !h.firstChild) m.viaggio(h, Number(h.dataset.viaggio), tutto, h.dataset.modo); }).catch(() => {}));
}
/* Riscrive un pezzo di pagina solo se è cambiato davvero: così le animazioni non ripartono ogni minuto */
function scrivi(el, html, tutto) { if (el.__h === html) return; el.__h = html; el.innerHTML = html; montaViaggi(el, tutto); }
function trackerHTML(o) {
  const f = faseOrdine(o), casa = o.modo === "consegna";
  const inizio = new Date(slotMs(o) - 35 * 60000), hhmm = `${pad(inizio.getHours())}:${pad(inizio.getMinutes())}`;
  const altroGiorno = o.data !== isoDate(new Date());
  const testi = [
    ["ricevuto", "Ordine ricevuto", altroGiorno ? `È tutto segnato per ${nomeGiorno(o.data).toLowerCase()}, alle ${o.ora}.` : `Iniziamo a prepararlo verso le ${hhmm}.`],
    ["prep", "Stiamo preparando il tuo sushi", `Lo stiamo preparando al momento, per le ${o.ora}.`],
    casa ? ["viaggio", "Il tuo ordine è in viaggio", "Il rider sta arrivando da te. Tieni il telefono vicino!"] : ["pronto", "È pronto: ti aspettiamo!", `Passa a ritirarlo in ${R.indirizzo || "ristorante"}.`],
    ["fine", "Buon appetito!", "Grazie per aver scelto Yugo. A presto!"]
  ];
  const [anim, tit, sub] = f < 0 ? ["annullato", "Ordine annullato dal ristorante", o.rimborsato ? "Ci dispiace! Ti abbiamo già rimborsato: i soldi tornano dove hai pagato in 5–10 giorni. Puoi rifare l'ordine con un altro orario oppure chiamarci."
    : "Ci dispiace! Lo chef oggi non riesce a prepararlo per quell'orario. Puoi rifarlo con un altro orario oppure chiamarci."] : testi[f];
  const passi = ["Ricevuto", "In preparazione", casa ? "In viaggio" : "Pronto"];
  return `<div class="trk${f < 0 ? " trk-no" : ""}" data-fase="${f}">
    ${f < 0 ? `<div class="trk-anim">${ANIM_TRK[anim]}</div>` : `<div class="trk-scena" data-viaggio="${f}" data-modo="${casa ? "consegna" : "ritiro"}"></div>`}
    <p class="trk-num">Ordine n. ${esc(o.numero)} · ${casa ? "consegna" : "ritiro"} alle ${esc(o.ora)}</p>
    <h3 class="trk-tit">${esc(tit)}</h3>
    <p class="trk-sub">${esc(sub)}</p>
    ${f >= 0 && o.pagato ? `<p class="trk-cons ok">✅ Già pagato online.</p>` : ""}
    ${f >= 0 && casa ? `<p class="trk-cons">🛵 La consegna (da € 1 a € 5) la paghi al rider quando arriva.</p>` : ""}
    ${f < 0 ? `<div class="trk-azioni trk-no-az">${o.righe ? `<button type="button" class="btn btn-gold btn-sm" data-riordina>🔁 Riordina con un altro orario</button>` : ""}<a class="btn btn-ghost btn-sm" href="tel:${esc((R.telefono || "").replace(/[^\d+]/g, ""))}">📞 Chiama il ristorante</a></div>` : ""}
    ${f >= 0 ? `<ol class="trk-steps">${passi.map((p, i) => `<li class="${i < f || f === 3 ? "done" : i === f ? "now" : ""}"><span></span>${esc(p)}</li>`).join("")}</ol>` : ""}
  </div>`;
}
/* ---------- Scontrino: il riepilogo dell'ordine in stile scontrino (non è uno scontrino fiscale) ---------- */
function scontrinoHTML(o, stampa) {
  const quando = new Date(o.creato || Date.now());
  const dt = quando.toLocaleDateString(LOC(), { day: "2-digit", month: "2-digit", year: "numeric" }) + " " + quando.toLocaleTimeString(LOC(), { hour: "2-digit", minute: "2-digit" });
  const casa = o.modo === "consegna";
  const righe = (o.righe || []).map((r) => {
    const tot = (Number(r.prezzo) || 0) * (Number(r.q) || 1);
    const incluso = o.famiglia && !(Number(r.prezzo) > 0);
    return `<div class="sc-riga"><span class="sc-q">${esc(r.q)}×</span><span class="sc-nome">${esc(r.nome)}${r.n != null ? ` <small>n.${esc(r.n)}</small>` : ""}</span><span class="sc-pr">${incluso ? "incl." : euro(tot)}</span></div>`;
  }).join("");
  const pezzi = (o.righe || []).reduce((a, r) => a + (Number(r.q) || 1), 0);
  const barre = [...String(o.numero).padStart(4, "0") + "YUGO"].map((c) => c.charCodeAt(0)).map((n) => `<i style="width:${1 + (n % 3)}px"></i><i class="v" style="width:${1 + ((n >> 2) % 3)}px"></i>`).join("");
  return `<div class="scontrino${stampa ? " stampa" : ""}" role="group" aria-label="Scontrino dell'ordine">
    <div class="sc-carta">
      <div class="sc-testa"><b>YUGO</b><span>sushi experience</span><small>${esc(R.indirizzo || "")}<br>Tel. ${esc(R.telefono || "")}</small></div>
      <div class="sc-sep"></div>
      <div class="sc-info"><span>Ordine n. <b>${esc(o.numero)}</b></span><span>${esc(dt)}</span></div>
      <div class="sc-info"><span>${casa ? "🛵 Consegna" : "🥡 Ritiro"}</span><span><span>${esc(nomeGiorno(o.data))}</span> · ${esc(o.ora)}</span></div>
      ${casa && o.indirizzo ? `<div class="sc-info sc-ind"><span>${esc(o.indirizzo)}${o.zona ? ", " + esc(o.zona) : ""}</span></div>` : ""}
      <div class="sc-info"><span>Cliente</span><span>${esc(o.nome || "")}</span></div>
      <div class="sc-sep"></div>
      ${righe}
      <div class="sc-sep"></div>
      <div class="sc-riga sc-som"><span></span><span class="sc-nome">Subtotale (${pezzi} ${pezzi === 1 ? "pezzo" : "pezzi"})</span><span class="sc-pr">${euro(o.sub != null ? o.sub : o.totale)}</span></div>
      ${o.sconto && o.sconto.meno ? `<div class="sc-riga sc-som sc-sconto"><span></span><span class="sc-nome"><span>${esc(o.sconto.nome)}</span> ${esc(o.sconto.perc)}%</span><span class="sc-pr">−${euro(o.sconto.meno)}</span></div>` : ""}
      ${o.creatore ? `<div class="sc-riga sc-som sc-sconto"><span></span><span class="sc-nome"><span>Codice creatore</span> <span class="notranslate">${esc(o.creatore.codice)}</span></span><span class="sc-pr">−${euro(o.creatore.meno)}</span></div>` : ""}
      ${casa ? `<div class="sc-riga sc-som"><span></span><span class="sc-nome">Consegna</span><span class="sc-pr">${o.consegna == null ? "al rider" : euro(o.consegna)}</span></div>` : ""}
      <div class="sc-totale"><span>TOTALE</span><b>€ ${euro(o.totale)}${casa && o.consegna == null ? " + consegna" : ""}</b></div>
      <p class="sc-paga">${o.pagato ? "✅ Pagato online" : `Pagamento ${casa ? "alla consegna" : "alla cassa quando ritiri"}`}</p>
      ${o.note ? `<p class="sc-note"><span>Note:</span> <span class="notranslate">${esc(o.note)}</span></p>` : ""}
      <div class="sc-sep"></div>
      <div class="sc-barre" aria-hidden="true">${barre}</div>
      <p class="sc-grazie">Grazie e buon appetito! 🍣</p>
      <p class="sc-legale">Riepilogo dell'ordine · non è uno scontrino fiscale</p>
    </div>
  </div>`;
}
function apriScontrino(o) {
  const el = document.createElement("div");
  el.className = "sheet sc-sheet"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Scontrino");
  el.innerHTML = `<div class="sheet-bg" data-x></div><div class="sheet-card sc-card"><button type="button" class="sheet-x" data-x aria-label="Chiudi">×</button>${scontrinoHTML(o, true)}</div>`;
  const chiudi = () => { el.remove(); document.documentElement.classList.remove("no-scroll"); };
  el.addEventListener("click", (e) => { if (e.target.closest("[data-x]")) chiudi(); });
  document.body.appendChild(el); document.documentElement.classList.add("no-scroll");
}
function ultimoOrdine() {
  const o = store.get("yugo-ultimo-ordine", null);
  if (!o || !o.numero || !o.data || !o.ora) return null;
  return Date.now() > slotMs(o) + 3 * 3600e3 ? null : o;
}
function disegnaTracker() {
  const o = ultimoOrdine(), home = $("#home-ordine");
  if (home) {
    home.hidden = !o;
    scrivi(home, o ? `<article class="block trk-card"><h2>Il tuo ordine</h2>${trackerHTML(o)}
      ${o.cosa && o.cosa.length ? `<p class="hint trk-cosa">${o.cosa.map(esc).join(" · ")}</p>` : ""}
      <div class="trk-azioni">${o.righe ? `<button type="button" class="btn btn-ghost btn-sm" data-scontrino>🧾 Scontrino</button>` : ""}${o.stato === "annullata_ristorante" ? "" : `<a class="btn btn-ghost btn-sm" href="tel:${esc((R.telefono || "").replace(/[^\d+]/g, ""))}">Chiama il ristorante</a>`}</div></article>` : "");
    const bs = home.querySelector("[data-scontrino]"); if (bs) bs.onclick = () => apriScontrino(o);
  }
  document.querySelectorAll("#ord-body .trk-host").forEach((h) => { if (o) scrivi(h, trackerHTML(o)); });
}
let statoChiesto = 0;
function aggiornaStatoOrdine() {
  const o = ultimoOrdine(); if (!o || !WORKER || DEMO || o.stato === "annullata_ristorante") return;
  if (Date.now() - statoChiesto < (o.modo === "consegna" && o.consegna == null ? 25000 : 80000)) return; statoChiesto = Date.now();
  api("/ordine/stato", { numero: o.numero, telefono: o.telefono }).then((r) => {
    if (!r || !r.ok) return;
    const n = { ...o, stato: r.stato, ora: r.ora || o.ora, data: r.data || o.data, ...(r.consegna != null ? { consegna: r.consegna, totale: r.totale } : {}), rimborsato: !!r.rimborsato };
    if (n.stato !== o.stato || n.rimborsato !== !!o.rimborsato || n.ora !== o.ora || n.data !== o.data || n.consegna !== o.consegna) {
      if (n.consegna != null && o.consegna == null) try { toast(`🛵 Consegna confermata: € ${euro(n.consegna)} · totale € ${euro(n.totale)}`); } catch { /* ok */ }
      store.set("yugo-ultimo-ordine", n); disegnaTracker();
      if (n.stato === "annullata_ristorante") avvisoAnnullato(n);
    }
  }).catch(() => {});
}
/* Ordine annullato: avviso sul telefono (se le notifiche sono permesse) e vibrazione */
function avvisoAnnullato(o) {
  try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch { /* ok */ }
  if (!document.hidden) { toast("Il ristorante ha annullato l'ordine: puoi rifarlo con un altro orario."); return; }
  if (!("Notification" in window) || Notification.permission !== "granted" || !navigator.serviceWorker) return;
  navigator.serviceWorker.ready.then((reg) => reg.showNotification("Ordine annullato", {
    body: `Il ristorante ha annullato l'ordine n. ${o.numero}. Tocca per rifarlo con un altro orario.`, icon: "icon-192.png", badge: "icon-192.png",
    tag: "ordine-" + o.numero, vibrate: [200, 100, 200], data: { url: "./#home" } })).catch(() => {});
}
/* Rifà l'ordine annullato: rimette i piatti nel carrello e chiede solo un nuovo orario */
function riordina() {
  const o = store.get("yugo-ultimo-ordine", null);
  if (!o || !o.righe || !ORD) return;
  const fi = o.famiglia ? FORMULE.findIndex((f) => f.nome === o.famiglia) : -1;
  FAM = fi >= 0 ? fi : null; store.set("yugo-family", FAM);
  carrello = {};
  for (const r of o.righe) {
    if (FAM != null && r.n == null && r.nome === o.famiglia) continue;      // la riga del menu Family
    carrello[chiave(r)] = { n: r.n ?? null, nome: r.nome, prezzo: FAM != null ? 0 : Number(r.prezzo) || 0, q: Number(r.q) || 1 };
  }
  salvaCarrello();
  const bib = String(o.note || "").match(/^Bibite: ([^.]*)\.\s*/);
  const zi = (ORD.zone || []).findIndex((z) => z.nome === o.zona);
  Object.assign(ordDati, { modo: o.modo === "consegna" && !ORD.consegnaSospesa ? "consegna" : "ritiro", ora: "", note: String(o.note || "").replace(/^Bibite: [^.]*\.\s*/, ""),
    telefono: o.telefono || ordDati.telefono, indirizzo: o.indirizzo || ordDati.indirizzo || "", ...(bib ? { bibita: bib[1] } : {}), ...(zi >= 0 ? { zona: zi } : {}) });
  store.set("yugo-ordine-dati", { ...ordDati, note: "" });
  go("ordina"); disegnaFamily(); aggiornaBarra(); ridisegnaQta(); apriCarrello();
  const note = $("#o-note"); if (note) note.value = ordDati.note || "";
  setTimeout(() => { const x = $("#o-ore") || $("#ord-body .notice"); if (x) x.scrollIntoView({ behavior: "smooth", block: "center" }); }, 350);
  toast("Ti abbiamo rimesso tutto nel carrello: scegli un nuovo orario e invia.");
}
document.addEventListener("click", (e) => { if (e.target.closest("[data-riordina]")) { const s = $("#carrello"); if (s && !s.hidden) chiudiCarrello(); riordina(); } });
setInterval(() => {
  const o = ultimoOrdine(), t = document.querySelector(".trk");
  if (!o) { if ($("#home-ordine") && !$("#home-ordine").hidden) disegnaTracker(); return; }
  if (!t || t.dataset.fase !== String(faseOrdine(o))) disegnaTracker();
  aggiornaStatoOrdine();
}, 30000);
setTimeout(aggiornaStatoOrdine, 1500);

function disegnaCarrello() {
  const body = $("#ord-body"), righe = righeCarrello();
  if (!righe.length) {
    body.innerHTML = `<p class="cs-kicker">Il tuo ordine</p><h2 id="ord-title">Ancora vuoto</h2>
      <p class="muted">Tocca <b>+</b> accanto ai piatti del menu per aggiungerli.</p>
      <button class="btn btn-block" type="button" data-close>Torna al menu</button>`;
    return;
  }
  if (SOSPESA) ordDati.modo = "ritiro";
  const d = ordDati, consegna = d.modo === "consegna", zone = ORD.zone || [];
  // il costo della consegna lo calcola il sito dall'indirizzo (km in auto); a mano solo se il calcolo non funziona
  // il sito controlla solo che l'indirizzo sia entro il massimo (12,5 km); il costo lo chiede il rider alla consegna
  const indT = (d.indirizzo || "").trim(), distQui = consegna && d.dist && d.dist.ind === indT ? d.dist : null;
  const maxKm = ORD.maxKm || Infinity, distTroppo = !!(distQui && distQui.km != null && distQui.km > maxKm);
  const distKm = !!(distQui && distQui.km != null) && !distTroppo, distPaese = !!(distQui && distQui.paese && zone[distQui.fascia]);
  // il cliente ha scritto solo la via: gli chiediamo se il comune trovato è giusto (sì / no)
  const distChiedi = distKm && !distQui.ok && !!distQui.comune && !norm(indT).includes(norm(distQui.comune));
  const distOk = (distKm && !distChiedi) || distPaese, distNo = !distOk && !!(distQui && (distQui.niente || distQui.errore)) || (consegna && !ORD.posizione && indT.length >= 5);
  if (distKm) d.zona = zonaDaKm(distQui.km); else if (distPaese) d.zona = distQui.fascia;
  if (!zone[d.zona]) d.zona = 0;
  const distForzato = !!(distQui && distQui.forzato);   // il cliente ha confermato un indirizzo che non è nello stradario
  const distNonEsiste = !!(distQui && distQui.nonEsiste) && !distForzato, distSenzaNum = !!(distQui && distQui.senzaNumero);
  const distNumNo = !!(distQui && distQui.numeroNo) && !distForzato && !distTroppo;
  const costoNoto = !consegna || (distKm && !distTroppo && !distNumNo) || (distForzato && !distTroppo);   // la via deve esistere (nel nostro elenco), con il numero, ed essere entro il massimo
  const zona = null, costo = 0;
  const F = famAtt(), mancano = F ? Math.max(0, F.piatti - pezzi()) : 0;
  const sub = F ? F.prezzo : subtotale(), perc = percSconto(), meno = perc ? Math.round(sub * perc) / 100 : 0;
  const menoCr = d.cr ? Math.min(d.cr.sconto || 0, Math.round((sub - meno) * 100) / 100) : 0;   // codice creatore
  const tot = Math.round((sub - meno - menoCr + costo) * 100) / 100;
  const online = !!PAGA && d.paga !== "dopo";   // come paga: online (carta, PayPal…) oppure quando riceve l'ordine
  const giorni = giorniOrdine();
  if (!giorni.includes(d.data) || !fasceGiorno(d.data).slots.length) d.data = giorni.find((g) => fasceGiorno(g).slots.length) || "";
  const LON = ORD.lontano || null;
  const tutti = d.data ? fasceGiorno(d.data).slots : [], punta = !!(consegna && LON && distKm && distQui.km > LON.oltreKm);   // oltre 6 km: niente consegne 19–21
  const slots = punta ? tutti.filter((t) => !oraDiPunta(LON, t)) : tutti, chiusoOggi = false, soloPunta = punta && tutti.length && !slots.length;
  if (!slots.includes(d.ora)) d.ora = slots[0] || "";
  const chiuso = !slots.length;
  const sottoMinimo = consegna && sub < (ORD.minimo || 0);
  const testoInvia = online ? `Ordina e paga adesso · € ${euro(tot)}` : consegna ? `Ordina e paga alla consegna · € ${euro(tot)}` : `Ordina e paga al ritiro · € ${euro(tot)}`;
  const n = pezzi();
  const fam = F ? null : (R.formule || []).map((f) => ({ f, k: parseInt(f.quando, 10) })).find(({ f, k }) => k === n && sub > f.prezzo && !/F1/.test(f.nome));
  body.innerHTML = `<p class="cs-kicker">Il tuo ordine</p><h2 id="ord-title">${F ? `${esc(F.nome)} · € ${euro(F.prezzo)}` : `${n} ${n === 1 ? "piatto" : "piatti"}`}</h2>
    ${F ? `<p class="hint">${n} di ${F.piatti} piatti scelti</p>` : ""}
    <ul class="cs-list ord-list">${righe.map((r) => `<li data-k="${esc(String(r.n != null ? r.n : r.nome))}"><span class="dish-n">${r.n != null ? esc(r.n) : ""}</span>
      <span><b>${esc(r.nome)}</b><small>${F ? "incluso" : `€ ${euro(r.prezzo)} l'uno`}</small></span>
      <span class="qty on"><button type="button" data-d="-1" aria-label="Togli uno">−</button><output>${r.q}</output><button type="button" data-d="1" aria-label="Aggiungi uno">+</button></span></li>`).join("")}</ul>
    ${fam ? `<p class="hint">💡 Hai ${n} piatti: con il <b>${esc(fam.f.nome)}</b> li paghi <b>€ ${euro(fam.f.prezzo)}</b> e c'è la bibita. Scrivilo nelle note.</p>` : ""}
    ${SOSPESA ? bannerSospesa() : `<div class="tabs2" role="tablist" aria-label="Consegna o ritiro">
      <button role="tab" type="button" data-modo-ord="consegna" aria-selected="${consegna}">🛵 Consegna</button>
      <button role="tab" type="button" data-modo-ord="ritiro" aria-selected="${!consegna}">🥡 Ritiro</button>
    </div>`}
    ${consegna ? `<div class="field od-campo"><label for="o-ind">Indirizzo</label><input class="input" id="o-ind" autocomplete="off" placeholder="Scrivi qui via e numero civico" value="${esc(d.indirizzo || "")}"><div class="od-sugg notranslate" id="o-sugg" role="listbox" hidden></div></div>
      <div class="ord-dist${distTroppo ? " no" : ""}" id="o-dist" aria-live="polite">${distTroppo
          ? `<p class="od-domanda">😔 <span>Sei a circa ${String(distQui.km).replace(".", ",")} km: consegniamo fino a ${String(maxKm).replace(".", ",")} km dal ristorante.</span></p>
            <div class="od-sino"><button type="button" class="btn btn-gold btn-sm" data-modo-ord="ritiro">🥡 Passo a ritirarlo</button></div>`
          : distNonEsiste
          ? `<p class="od-domanda">❌ <span>Non troviamo «${esc(distQui.scritto || indT)}» tra le vie dove consegniamo. Controlla come si scrive e scegli la via dall'elenco che compare mentre scrivi.</span></p>
            <div class="od-sino"><button type="button" class="btn btn-ghost btn-sm" data-forza>✔️ La via è giusta</button><button type="button" class="btn btn-ghost btn-sm" data-modo-ord="ritiro">🥡 Passo a ritirarlo</button></div>`
          : distNumNo
          ? `<p class="od-domanda">⚠️ <span>In ${esc(distQui.via)} non risulta il numero ${esc(distQui.num)}.</span></p>
            ${distQui.vicini && distQui.vicini.length ? `<p class="od-nota"><span>Numeri che esistono:</span> ${distQui.vicini.map((x) => `<button type="button" class="pick" data-civ="${esc(x)}">${esc(x)}</button>`).join(" ")}</p>` : ""}
            <div class="od-sino"><button type="button" class="btn btn-ghost btn-sm" data-forza>✔️ Il numero è giusto</button></div>`
          : distSenzaNum
          ? `<p class="od-domanda">✏️ <span>Scrivi anche il numero civico.</span></p><p class="od-nota notranslate">📍 ${esc(distQui.dove)}</p>`
          : `${distForzato ? `<p class="od-nota">⚠️ <span>Indirizzo da confermare: il ristorante potrebbe chiamarti.</span></p>` : distKm ? `<p class="od-nota">✅ <span>Consegniamo a:</span> <b class="notranslate">${esc(distQui.dove || indT)}</b></p>` : ""}<p>🛵 <b>La consegna la paghi al rider quando arriva</b> (da € 1 a € 5 in base ai km).</p><p class="od-nota">${esc(`Consegniamo fino a ${String(maxKm).replace(".", ",")} km dal ristorante.`)}</p>`}</div>`
      : `<p class="hint">Ritiri da noi in ${esc(R.indirizzo || "")}.</p>`}
    ${giorni.length > 1 ? `<div class="field"><span class="label">Giorno</span><div class="pick-row" id="o-giorni">${giorni.filter((g) => fasceGiorno(g).slots.length).map((g) => `<button type="button" class="pick" data-g="${g}" aria-pressed="${g === d.data}">${esc(chipGiorno(g))}</button>`).join("")}</div></div>` : ""}
    <div class="field"><span class="label">${consegna ? "A che ora lo vuoi" : "A che ora passi"}</span>
      ${chiusoOggi ? `<p class="notice">Oggi siamo chiusi: gli ordini riaprono domani.</p>`
        : soloPunta ? `<p class="notice">Per questa distanza oggi non ci sono più orari fuori dalle ore di punta: scegli un altro giorno o il ritiro.</p>`
        : punta && !chiuso ? `<p class="notice">Sei a più di ${String(LON.oltreKm).replace(".", ",")} km: dalle ${LON.noOre.map(([a, b]) => a + " alle " + b).join(" e dalle ")} non consegniamo così lontano, è l'ora più piena. Scegli un orario fuori da questa fascia, oppure chiamaci al <a href="tel:${esc((R.telefono || "").replace(/\s/g, ""))}">${esc(R.telefono || "")}</a> prima delle 19:00.</p>${`<div id="o-ore">${[["Pranzo", slots.filter((t) => t < "17:00")], ["Cena", slots.filter((t) => t >= "17:00")]].filter(([, l]) => l.length).map(([n, l]) => `<p class="pick-gr">${n}</p><div class="pick-grid">${l.map((t) => `<button type="button" class="pick" data-t="${t}" aria-pressed="${t === d.ora}">${t}</button>`).join("")}</div>`).join("")}</div>`}`
        : chiuso ? `<p class="notice">Per oggi gli ordini sono chiusi. Si ordina dalle ${esc((consegna ? (ORD.fasceConsegna || ORD.fasce || []) : (ORD.fasce || [])).map(([a, b]) => a + " alle " + b).join(" e dalle "))}.</p>`
        : `<div id="o-ore">${[["Pranzo", slots.filter((t) => t < "17:00")], ["Cena", slots.filter((t) => t >= "17:00")]].filter(([, l]) => l.length).map(([n, l]) => `<p class="pick-gr">${n}</p><div class="pick-grid">${l.map((t) => `<button type="button" class="pick" data-t="${t}" aria-pressed="${t === d.ora}">${t}</button>`).join("")}</div>`).join("")}</div>`}</div>
    <div class="field"><label for="o-nome">Nome</label><input class="input" id="o-nome" autocomplete="name" value="${esc(d.nome || (user && user.nome) || "")}"></div>
    <div class="field"><label for="o-tel">Telefono</label><input class="input" id="o-tel" type="tel" inputmode="tel" autocomplete="tel" placeholder="+39 333 123 4567" value="${esc(d.telefono || store.get("yugo-draft", {}).telefono || "")}"></div>
    ${F && F.bibite ? `<div class="field"><label>Bibite incluse (${F.bibite})</label>${Array.from({ length: F.bibite }, (_, k) => { const sc = (d.bibita || "").split(",").map((x) => x.trim())[k] || "Coca-Cola"; return `<select class="input o-bib" aria-label="Bibita ${k + 1}"${k ? ' style="margin-top:6px"' : ""}>${["Coca-Cola", "Fanta", "Sprite", "Estathè", "Acqua naturale", "Acqua frizzante"].map((x) => `<option${x === sc ? " selected" : ""}>${x}</option>`).join("")}</select>`; }).join("")}</div>` : ""}
    ${!user && promoOnline() ? `<p class="ord-risparmio">🎉 Primo ordine dal sito? Hai il 10% di sconto: lo calcoliamo quando invii.</p>` : ""}
    <div class="field"><label for="o-note">Note (facoltativo)</label><textarea class="input" id="o-note" placeholder="Allergie, menu Family, bacchette…">${esc(d.note || "")}</textarea></div>
    <div class="field"><label for="o-cod">Codice creatore (facoltativo)</label>
      <div class="cod-row"><input class="input notranslate" id="o-cod" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(d.cr ? d.cr.codice : d.codice || "")}" ${d.cr ? "readonly" : ""}>
      <button class="btn btn-ghost btn-sm" type="button" id="o-cod-ok">${d.cr ? "Togli" : "Applica"}</button></div>
      <p class="error" id="o-cod-err" hidden></p></div>
    <div class="ord-sum">
      <div><span>${F ? esc(F.nome) : "Piatti"}</span><span>€ ${euro(sub)}</span></div>
      ${d.cr ? `<div class="ord-sconto"><span>🤝 <span>Codice creatore</span> <span class="notranslate">${esc(d.cr.codice)}</span></span><span>− € ${euro(menoCr)}</span></div>` : ""}
      ${perc ? `<div class="ord-sconto"><span>🎉 ${nomeSconto()} ${perc}%</span><span>− € ${euro(meno)}</span></div>` : ""}
      ${consegna ? `<div><span>Consegna</span><span>al rider (€ 1–5)</span></div>` : ""}
      <div class="cs-total"><span>Totale</span><b>€ ${euro(tot)}${consegna ? " + consegna" : ""}</b></div>
    </div>
    ${PAGA ? `<div class="field"><span class="label">Come vuoi pagare?</span>
      <div class="tabs2" role="tablist" aria-label="Come vuoi pagare?">
        <button role="tab" type="button" data-paga="online" aria-selected="${online}">💳 Adesso, online</button>
        <button role="tab" type="button" data-paga="dopo" aria-selected="${!online}">💶 ${consegna ? "Alla consegna" : "Al ritiro"}</button>
      </div></div>` : ""}
    ${online ? modiPaga() : ""}
    <p class="hint">${online ? `<span>Paghi sulla pagina sicura di Stripe: noi non vediamo i dati della tua carta.</span>${consegna ? " <span>La consegna la paghi al rider quando arriva.</span>" : ""}${PAGA.prova ? " <b>🧪 PROVA: nessun pagamento vero.</b>" : ""}`
      : `Paghi alla ${consegna ? "consegna" : "cassa quando ritiri"}.`}${sottoMinimo ? ` <b>Per la consegna l'ordine minimo è € ${euro(ORD.minimo)}.</b>` : ""}</p>
    ${(() => { const l = [...new Set(righe.flatMap((r) => allergeniDi(r.n)))].sort((x, y) => x - y);
      return `<p class="hint ord-all">${l.length ? `⚠️ <b>Allergeni nel tuo ordine:</b> ${allergeniNomi(l)}. ` : ""}<span>Hai un'allergia? Chiamaci prima di ordinare:</span> <a class="notranslate" href="tel:${esc((R.telefono || "").replace(/\s/g, ""))}">${esc(R.telefono || "")}</a></p>`; })()}
    <p class="hint ord-cond"><span>Inviando l'ordine accetti le condizioni di vendita.</span> <a href="termini.html" target="_blank" rel="noopener">Condizioni di vendita</a> · <a href="privacy.html" target="_blank" rel="noopener">Informativa privacy</a></p>
    <p class="error" id="o-err" hidden></p>
    <div class="cs-actions">
      ${mancano ? `<button class="btn btn-gold btn-block" type="button" disabled>Scegli ancora ${mancano} ${mancano === 1 ? "piatto" : "piatti"}</button>`
        : `<button class="btn btn-gold btn-block" id="o-send" type="button" ${chiuso || sottoMinimo || !costoNoto ? "disabled" : ""}>${testoInvia}</button>`}
      ${!user ? `<p class="hint" style="text-align:center">Non serve un account: bastano nome e telefono.</p>` : ""}
      ${ORD.justEat ? `<button class="btn btn-ghost btn-block" id="o-je" type="button">Ordina su Just Eat</button>
      <p class="hint" style="text-align:center">Su Just Eat i piatti vanno aggiunti di nuovo: ti copiamo la lista da seguire.</p>` : ""}
    </div>`;

  const leggi = () => {
    if ($("#o-zona")) d.zona = Number($("#o-zona").value);
    if ($("#o-ind")) d.indirizzo = $("#o-ind").value;
    d.nome = $("#o-nome").value; d.telefono = $("#o-tel").value; d.note = $("#o-note").value;
    if (document.querySelector(".o-bib")) d.bibita = [...document.querySelectorAll(".o-bib")].map((x) => x.value).join(", ");
    if ($("#o-cod") && !d.cr) d.codice = $("#o-cod").value;
    store.set("yugo-ordine-dati", { ...d, note: "", cr: null, codice: "" });
  };
  body.querySelectorAll("[data-modo-ord]").forEach((b) => b.onclick = () => { leggi(); d.modo = b.dataset.modoOrd; disegnaCarrello(); });
  body.querySelectorAll("[data-paga]").forEach((b) => b.onclick = () => { leggi(); d.paga = b.dataset.paga; store.set("yugo-ordine-dati", { ...d, note: "", cr: null, codice: "" }); disegnaCarrello(); });
  if ($("#o-zona")) $("#o-zona").onchange = () => { leggi(); disegnaCarrello(); };
  const ridisegna = () => {   // ridisegna senza far perdere il campo in cui il cliente sta scrivendo
    const a = document.activeElement, id = a && a.id && body.contains(a) ? a.id : "", sel = id && a.selectionStart != null ? [a.selectionStart, a.selectionEnd] : null;
    leggi(); disegnaCarrello();
    const b = id && document.getElementById(id); if (b) { b.focus({ preventScroll: true }); if (sel && b.setSelectionRange) try { b.setSelectionRange(...sel); } catch { /* ok */ } }
  };
  const calcola = async () => {
    const ind = (d.indirizzo || "").trim(); if (ind.length < 5 || !ORD.posizione || distInCorso === ind) return;
    if (d.dist && d.dist.ind === ind) return;
    distInCorso = ind;
    if ($("#o-dist")) $("#o-dist").innerHTML = "<p>Controllo l'indirizzo…</p>";
    let r; try { r = await calcolaDistanza(ind); } catch { r = { errore: true }; }
    if (distInCorso === ind) distInCorso = "";
    if ($("#o-ind")) leggi();
    if ((d.indirizzo || "").trim() !== ind) return;            // nel frattempo ha cambiato indirizzo
    d.dist = r ? { ...r, ind } : null;
    if (!$("#carrello").hidden && !$("#ord-body .ord-ok")) ridisegna();
  };
  let pausa = 0, pausaSugg = 0, sugg = [], scelto = false;
  const boxSugg = $("#o-sugg");
  const chiudiSugg = () => { if (boxSugg) { boxSugg.hidden = true; boxSugg.innerHTML = ""; } };
  if ($("#o-ind")) {
    $("#o-ind").oninput = () => {
      clearTimeout(pausa); clearTimeout(pausaSugg); scelto = false;
      const t = $("#o-ind").value;
      pausaSugg = setTimeout(async () => {      // le vie vere che iniziano così, mentre scrive
        try { sugg = await suggerisciVie(t); } catch { sugg = []; }
        if (!boxSugg || $("#o-ind").value !== t || scelto) return;
        boxSugg.innerHTML = sugg.map((x, i) => `<button type="button" class="od-s" data-s="${i}">📍 <b>${esc(x.via)}${/\d/.test(x.etichetta.split(",")[0].replace(x.via, "")) ? " " + esc(x.etichetta.split(",")[0].replace(x.via, "").trim()) : ""}</b><small>${esc(x.paese)}</small></button>`).join("");
        boxSugg.hidden = !sugg.length;
      }, 350);
      pausa = setTimeout(() => { if (!scelto && !sugg.length && $("#o-nome")) { leggi(); calcola(); } }, 1500);   // controlla se è entro 12,5 km   // se non sceglie un suggerimento, calcola lo stesso
    };
    $("#o-ind").onchange = () => { clearTimeout(pausa); if ($("#o-nome")) { leggi(); calcola(); } };
  }
  if (boxSugg) boxSugg.onpointerdown = async (e) => {   // tocca una via: indirizzo esatto, niente domande
    const b = e.target.closest("[data-s]"); if (!b) return;
    e.preventDefault(); scelto = true; clearTimeout(pausa); clearTimeout(pausaSugg);
    const x = sugg[+b.dataset.s]; if (!x) return;
    $("#o-ind").value = x.etichetta; chiudiSugg(); leggi();
    const ind = x.etichetta.trim(); distInCorso = ind;
    if ($("#o-dist")) $("#o-dist").innerHTML = "<p>Controllo l'indirizzo…</p>";
    let r = null; try { r = x.num ? await calcolaDistanza(x.etichetta) : { senzaNumero: true, dove: `${x.via}, ${x.paese}` }; } catch { r = null; }
    distInCorso = "";
    if ((d.indirizzo || "").trim() !== ind) return;
    d.dist = r ? { ...r, ind } : { ind, errore: true };
    disegnaCarrello();
  };

  const boxDist = $("#o-dist");
  if (boxDist) boxDist.onclick = (e) => {
    const fz = e.target.closest("[data-forza]"), cv = e.target.closest("[data-civ]");
    if (fz) { leggi(); const ind = (d.indirizzo || "").trim(); d.dist = { ...(d.dist || {}), ind, forzato: true }; disegnaCarrello(); return; }
    if (cv) {   // tocca un numero che esiste: lo mettiamo nell'indirizzo
      leggi(); const prima = (d.indirizzo || "").split(",");
      const m = [...prima[0].matchAll(/(^|\s)(\d+)(\s*(?:\/\s*)?(?:[a-z]{1,2}|bis|rosso))?(?=\s|$)/gi)].pop();
      if (m) prima[0] = prima[0].slice(0, m.index) + m[1] + cv.dataset.civ + prima[0].slice(m.index + m[0].length);
      else if (prima[1] && /^\s*\d/.test(prima[1])) prima[1] = " " + cv.dataset.civ; else prima[0] += " " + cv.dataset.civ;
      d.indirizzo = prima.join(","); if ($("#o-ind")) $("#o-ind").value = d.indirizzo; d.dist = null; disegnaCarrello(); calcola(); return;
    }
    const b = e.target.closest("[data-paese]"), c = e.target.closest("[data-paese-cambia]"), si = e.target.closest("[data-comune-si]");
    if (!b && !c && !si) return;
    leggi(); const ind = (d.indirizzo || "").trim();
    if (si) { if (d.dist && d.dist.ind === ind) d.dist = { ...d.dist, ok: true }; disegnaCarrello(); return; }
    const p = b && PAESI().find((x) => x.nome === b.dataset.paese);
    d.dist = p ? { ind, paese: p.nome, fascia: p.fascia, scelto: true } : { ind, niente: true, scelta: true };
    disegnaCarrello();
  };     // indirizzo già scritto (o ordine rifatto): calcola subito
  if ($("#o-giorni")) $("#o-giorni").onclick = (e) => { const b = e.target.closest("[data-g]"); if (!b) return; leggi(); d.data = b.dataset.g; d.ora = ""; disegnaCarrello(); };
  if ($("#o-ore")) $("#o-ore").onclick = (e) => { const b = e.target.closest("[data-t]"); if (!b) return; d.ora = b.dataset.t; $$("#o-ore .pick").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); };
  body.querySelector(".ord-list").onclick = (e) => {
    const btn = e.target.closest("[data-d]"); if (!btn) return;
    const li = btn.closest("li"), r = carrello[li.dataset.k]; if (!r) return;
    leggi(); cambiaQta(r, Number(btn.dataset.d)); disegnaCarrello(); ridisegnaQta();
  };
  $("#o-cod-ok").onclick = async () => {
    leggi();
    const e = $("#o-cod-err"); e.hidden = true;
    if (d.cr) { d.cr = null; d.codice = ""; return disegnaCarrello(); }
    const k = (d.codice || "").trim();
    if (!k) { e.textContent = "Scrivi il codice."; e.hidden = false; return; }
    $("#o-cod-ok").disabled = true;
    try { const r = await api("/collab/verifica", { codice: k, data: d.data }); d.cr = { codice: r.codice, sconto: r.sconto }; disegnaCarrello(); }
    catch (x) { e.textContent = x.message; e.hidden = false; $("#o-cod-ok").disabled = false; }
  };
  if ($("#o-je")) $("#o-je").onclick = async () => {
    leggi();
    const lista = righeCarrello().map((r) => `${r.q}× ${r.nome}${r.n != null ? ` (n. ${r.n})` : ""}`).join("\n");
    try { await navigator.clipboard.writeText(lista); toast("Lista copiata: su Just Eat aggiungi gli stessi piatti."); } catch { toast("Su Just Eat aggiungi gli stessi piatti della lista."); }
    window.open(ORD.justEat, "_blank", "noopener");
  };
  if ($("#o-send")) $("#o-send").onclick = async () => {
    leggi();
    const err = $("#o-err"), btn = $("#o-send"); err.hidden = true;
    const fail = (m) => { err.textContent = m; err.hidden = false; };
    if (!d.nome.trim()) return fail("Scrivi il tuo nome.");
    if (d.telefono.replace(/\D/g, "").length < 8) return fail("Serve un numero di telefono: ti chiamiamo se c'è un problema.");
    if (!d.ora) return fail("Scegli l'ora.");
    if (consegna && d.indirizzo.trim().length < 5) return fail("Scrivi l'indirizzo di consegna.");
    if (!costoNoto) { if (!distQui && !distInCorso) calcola();
      return fail(distTroppo ? `Consegniamo fino a ${maxKm} km dal ristorante: puoi scegliere il ritiro.` : distNonEsiste ? "Questa via non c'è tra quelle dove consegniamo: controlla l'indirizzo." : distNumNo ? "Controlla il numero civico qui sopra." : distSenzaNum ? "Scrivi anche il numero civico." : distInCorso ? "Un attimo: stiamo controllando l'indirizzo." : "Scegli la tua via dall'elenco sotto il campo Indirizzo."); }
    btn.disabled = true; btn.textContent = "Invio…";
    try {
      const sosp = store.get("yugo-pagamento", null);   // una pagina di pagamento lasciata a metà: la chiudiamo, così non può pagare due volte
      if (sosp) {
        const r = await api("/ordine/nonpagato", { id: sosp.id }).catch(() => ({}));
        store.set("yugo-pagamento", null);
        if (r.stato === "pagato") return ordineFatto(r, r.ordine);
      }
      // se il cliente non ha scritto il paese, lo aggiungiamo noi (serve al rider e a Google Maps)
      const paeseInd = distQui ? (distQui.paese || distQui.comune || String(distQui.dove || "").split(",").slice(1).join(",").trim()) : "";
      const indirizzoPieno = consegna && paeseInd && !norm(d.indirizzo).includes(norm(paeseInd)) ? `${d.indirizzo.trim()}, ${paeseInd}` : d.indirizzo;
      const ordine = { modo: d.modo, zona: "", indirizzo: consegna ? indirizzoPieno : "", ora: d.ora, data: d.data,
        ...(consegna && d.dist && d.dist.km != null && d.dist.ind === d.indirizzo.trim() ? { km: d.dist.km, trovato: d.dist.dove } : {}),
        ...(consegna && d.dist && d.dist.paese && d.dist.ind === d.indirizzo.trim() ? { paese: d.dist.paese } : {}),
        nome: d.nome, telefono: d.telefono, ...(d.cr ? { codice: d.cr.codice } : {}),
        note: (consegna && distForzato ? (distQui.numeroNo ? "⚠️ NUMERO CIVICO NON TROVATO nello stradario: verificare con il cliente. " : "⚠️ VIA NON TROVATA nello stradario: verificare con il cliente. ") : "") + (F && F.bibite ? `Bibite: ${(d.bibita || "").trim() || "Coca-Cola"}. ` : "") + d.note,
        righe: (F ? [{ n: null, nome: F.nome, prezzo: F.prezzo, q: 1 }] : []).concat(righeCarrello().map(({ n, nome, prezzo, q }) => ({ n, nome, prezzo: F ? 0 : prezzo, q }))) };
      const res = DEMO ? { ok: true, numero: Math.floor(Math.random() * 90) + 10 } : await api("/ordine", { idToken: user && backend ? await backend.token().catch(() => "") : "", lang: (window.YUGO_I18N && window.YUGO_I18N.lang) || "it", ...ordine, ...(online ? { paga: "online", totale: tot } : {}) });
      if (res.online) {   // si paga sulla pagina di Stripe: il carrello resta pieno finché il pagamento non è riuscito
        if (!/^https:\/\/checkout\.stripe\.com\//.test(res.url)) throw new Error("Il pagamento online non risponde: riprova tra poco o paga quando ricevi l'ordine.");
        store.set("yugo-pagamento", { id: res.id, quando: Date.now() });
        btn.textContent = "Apro la pagina di pagamento…"; location.href = res.url; return;
      }
      ordineFatto(res, { ...ordine, sub, creatore: res.creatore });
    } catch (ex) { fail(ex.message); btn.disabled = false; btn.textContent = testoInvia; }
  };
}
/* Ordine arrivato al ristorante: svuota il carrello, salva il riepilogo e mostra il grazie */
function ordineFatto(res, o) {
  const F = FORMULE.find((f) => o.righe.some((r) => r.n == null && r.nome === f.nome)), consegna = o.modo === "consegna", d = ordDati;
  carrello = {}; salvaCarrello(); aggiornaBarra(); ridisegnaQta(); d.cr = null; d.codice = "";
  SCONTI = null; caricaSconti(true);
  if (F) { FAM = null; store.set("yugo-family", null); disegnaFamily(); menuReset(); }
  const primo = String(o.nome || "").trim().split(" ")[0];
  const traccia = { numero: res.numero, telefono: o.telefono, data: o.data || isoDate(new Date()), ora: o.ora, modo: o.modo, nome: primo, creato: Date.now(),
    cosa: o.righe.map((r) => `${r.q}× ${r.nome}`).slice(0, 6), totale: res.totale != null ? res.totale : o.sub,
    // per lo scontrino
    righe: o.righe, famiglia: F ? F.nome : "", sub: o.sub, consegna: consegna ? null : 0, zona: "", indirizzo: consegna ? o.indirizzo : "",
    sconto: res.sconto ? { nome: res.sconto.tipo === "fedelta" ? "Buono fedeltà" : "Sconto primo ordine", perc: res.sconto.perc, meno: res.sconto.meno } : null, note: o.note || "",
    creatore: res.creatore && res.creatore.meno ? res.creatore : null, pagato: res.pagato || 0 };
  store.set("yugo-ultimo-ordine", traccia);
  if (pushOk() && Notification.permission === "granted") attivaNotifiche(false).catch(() => {});   // già permesse: le colleghiamo anche a questo ordine
  $("#ord-body").innerHTML = `<div class="ord-ok">
    <p class="cs-kicker">Ordine n. ${esc(res.numero)} inviato</p><h2 id="ord-title">Grazie ${esc(primo)}!</h2>
    ${res.pagato ? `<p class="ord-risparmio">✅ Pagamento riuscito: € ${euro(res.pagato)}</p>` : ""}${res.prova ? `<p class="hint"><b>🧪 PROVA: nessun pagamento vero.</b></p>` : ""}
    <div class="trk-host"></div>
    ${scontrinoHTML(traccia, true)}
    <p class="muted">Se c'è un problema ti chiamiamo al ${esc(o.telefono)}.</p>
    <p class="hint">Puoi seguire l'ordine anche dalla home.</p>
    ${res.sconto ? `<p class="ord-risparmio">🎉 Sconto del ${res.sconto.perc}% applicato: hai risparmiato € ${euro(res.sconto.meno)}.</p>` : ""}
    ${res.nuovoBuono ? `<p class="ord-risparmio">🎁 Hai raggiunto ${res.servono} ordini: al prossimo ordine dal sito hai il ${res.nuovoBuono}% di sconto!</p>` : ""}
    <p class="hint">Per modifiche chiama il ${esc(R.telefono || "")}.</p>
    ${bottoneNotifiche()}
    ${vogliaRiquadro()}
    <button class="btn btn-block" type="button" data-close>Chiudi</button></div>`;
  scrivi($("#ord-body .trk-host"), trackerHTML(traccia), true);
  const foglio = $("#carrello .sheet-card"); if (foglio) foglio.scrollTop = 0;   // si riparte dall'alto: si vede subito il viaggio dell'ordine
  disegnaTracker();
}
/* Ritorno dalla pagina di pagamento. Chiediamo sempre al server se i soldi sono arrivati: l'indirizzo della pagina non basta.
   Funziona anche se il cliente ha chiuso il telefono: la volta dopo che apre il sito trova il suo ordine. */
let pagInCorso = false;
async function controllaPagamento(torna) {   // torna: "pagato", "nonpagato" oppure niente (controllo silenzioso)
  const sosp = store.get("yugo-pagamento", null);
  const q = new URLSearchParams(location.search), id = q.get("pagato") || q.get("nonpagato") || (sosp && Date.now() - sosp.quando < 864e5 ? sosp.id : "");
  if (q.get("pagato") || q.get("nonpagato")) { torna = q.get("pagato") ? "pagato" : "nonpagato"; history.replaceState(history.state, "", location.pathname + location.hash); }
  if (!id || !SU_DOMINIO || pagInCorso) return;
  pagInCorso = true;
  const apri = (html) => { $("#ord-body").innerHTML = `<div class="ord-ok">${html}</div>`; $("#carrello").hidden = false; document.documentElement.classList.add("no-scroll"); };
  const tel = `<a class="btn btn-ghost btn-block" href="tel:${esc((R.telefono || "").replace(/\s/g, ""))}">Chiama il ristorante</a>`;
  try {
    if (torna === "pagato") apri(`<p class="cs-kicker">Pagamento</p><h2 id="ord-title">Un attimo…</h2><p class="muted">Stiamo controllando il pagamento. Non chiudere la pagina.</p>`);
    for (let i = 0; i < (torna === "pagato" ? 20 : 1); i++) {
      const r = await api(torna === "nonpagato" ? "/ordine/nonpagato" : "/ordine/pagato", { id }).catch((e) => (e.status === 404 ? { stato: "scaduto" } : { stato: "incorso" }));
      if (r.stato === "pagato") { store.set("yugo-pagamento", null); $("#carrello").hidden = false; document.documentElement.classList.add("no-scroll"); return ordineFatto(r, r.ordine); }
      if (r.stato === "scaduto") {
        store.set("yugo-pagamento", null);
        if (torna) { apriCarrello(); toast("Pagamento non fatto: il tuo ordine è ancora qui."); }
        return;
      }
      if (torna === "nonpagato") { apriCarrello(); return; }
      if (torna !== "pagato") return;
      await new Promise((ok) => setTimeout(ok, 2000));
    }
    apri(`<p class="cs-kicker">Pagamento</p><h2 id="ord-title">Ci vuole un po' più del solito</h2><p class="muted">Se hai pagato, l'ordine arriva da solo al ristorante entro un minuto: non rifarlo. Riapri il sito tra poco e lo trovi qui.</p>${tel}<button class="btn btn-block" type="button" data-close>Chiudi</button>`);
  } finally { pagInCorso = false; }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && store.get("yugo-pagamento", null)) controllaPagamento(); });
window.addEventListener("pageshow", (e) => { if (e.persisted && store.get("yugo-pagamento", null)) controllaPagamento("nonpagato"); });   // freccia indietro dalla pagina di Stripe
function ridisegnaQta() {
  document.querySelectorAll("#menu-list .qty[data-k]").forEach((el) => {
    const p = el.closest(".dish") && el.closest(".dish").__p; if (p) el.outerHTML = qtyHTML(p);
  });
}

function renderMenu() {
  const chips = $("#menu-chips");
  let cats = [];
  /* Il menu si disegna a pezzi: subito le prime categorie, il resto un attimo dopo. Così la pagina si apre all'istante anche sui telefoni lenti */
  let disegno = 0;
  const draw = (sel) => {
    const shop = !!ORD && MODO === "casa", lista = $("#menu-list"), mio = ++disegno;
    lista.classList.toggle("shop", shop);
    const una = (c, i) => `
      <section class="menu-cat"><h2>${esc(c.categoria)}</h2>
        ${c.piatti.map((p, j) => c.extra ? `<div class="dish">${p.n != null ? `<span class="dish-n">${esc(p.n)}</span>` : `<span></span>`}<span class="dish-name">${esc(pul(p.nome))}</span><span class="dish-price">${p.prezzo != null ? "€ " + euro(p.prezzo) : ""}</span>${p.desc ? `<span class="dish-sub">${esc(pul(p.desc))}</span>` : ""}</div>` : `<div class="dish${p.desc ? " has-desc" : ""}">${p.n != null ? `<span class="dish-n">${esc(p.n)}</span>` : `<span></span>`}<span class="dish-name">${esc(pul(p.nome))}${stella(p)}${p.max1 ? `<small class="dish-max">max 1 a persona</small>` : ""}${allergeniRiga(p)}</span><span class="dish-price">${p.prezzo != null && !famAtt() ? "€ " + euro(p.prezzo) : ""}</span>${shop && p.prezzo != null ? qtyHTML(p) : ""}${p.desc ? `<button type="button" class="dish-more" aria-expanded="false" aria-controls="dd-${i}-${j}"><span>Ingredienti</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button><div class="dish-desc" id="dd-${i}-${j}"><div>${esc(pul(p.desc))}</div></div>` : ""}</div>`).join("")}
      </section>`;
    const coda = cats.map((c, i) => i).filter((i) => sel === "all" || String(i) === sel);
    const pezzo = (minimo) => {   // disegna le prossime categorie finché ci sono almeno «minimo» piatti
      const l = []; let n = 0; while (coda.length && n < minimo) { const i = coda.shift(); l.push(i); n += cats[i].piatti.length; }
      const prima = lista.childElementCount; lista.insertAdjacentHTML("beforeend", l.map((i) => una(cats[i], i)).join(""));
      l.forEach((i, q) => lista.children[prima + q].querySelectorAll(".dish").forEach((el, j) => { el.__p = cats[i].piatti[j]; }));   // ogni riga ricorda il suo piatto: serve al carrello
    };
    lista.textContent = ""; pezzo(12);
    const avanti = () => { if (mio !== disegno || !coda.length) return; pezzo(14); setTimeout(avanti, 30); };
    setTimeout(avanti, 420);
    aggiornaBarra();
  };
  menuReset = () => {
    cats = menuAttivo();
    chips.innerHTML = `<button class="chip" role="tab" aria-selected="true" data-cat="all" id="chip-all">Tutto</button>` +
      cats.map((c, i) => `<button class="chip" role="tab" aria-selected="false" data-cat="${i}" id="chip-${i}">${esc(c.categoria)}</button>`).join("");
    draw("all");
  };
  chips.addEventListener("click", (e) => {
    const b = e.target.closest(".chip"); if (!b) return;
    chips.querySelectorAll("[role=tab]").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    draw(b.dataset.cat);
    b.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    const y = $("#menu-list").getBoundingClientRect().top + scrollY - chips.offsetHeight - document.querySelector(".topbar").offsetHeight - 8;
    if (scrollY > y) window.scrollTo({ top: y, behavior: "smooth" });   // se si era più in basso, torna all'inizio della categoria
  });
  $("#cart-bar").addEventListener("click", apriCarrello);
  $("#ai-open").addEventListener("click", apriConsiglio);
  menuReset();
  mostraModo();
  // Alle 16:00 (e a mezzanotte) il menu passa da solo da pranzo a cena e viceversa
  let ultimoServizio = servizio();
  const controllaServizio = () => {
    disegnaStato(); disegnaVoto();
    const s = servizio(); if (s === ultimoServizio) return;
    ultimoServizio = s; renderHome(); mostraModo(); menuReset();
  };
  setInterval(controllaServizio, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) controllaServizio(); });
  // Freccetta "Ingredienti": tocca il piatto per aprire o chiudere la descrizione
  $("#menu-list").addEventListener("click", (e) => {
    const qb = e.target.closest(".qty [data-d]");
    if (qb) {
      const dish = qb.closest(".dish"), p = dish && dish.__p; if (!p) return;
      cambiaQta(p, Number(qb.dataset.d));
      const nuovo = qtyHTML(p); qb.closest(".qty").outerHTML = nuovo;
      if (Number(qb.dataset.d) > 0) { const q = dish.querySelector(".qty"); q.classList.add("pop"); }
      return;
    }
    const al = e.target.closest(".dish-all");
    if (al) { const p = al.closest(".dish").__p; if (p) return toast(allergeniDi(p.n).map((x) => (R.allergeniNomi || {})[x] || x).join(", ")); }
    const d = e.target.closest(".dish.has-desc"); if (!d) return;
    const b = d.querySelector(".dish-more"), open = b.getAttribute("aria-expanded") !== "true";
    b.setAttribute("aria-expanded", String(open)); d.classList.toggle("open", open);
  });
}

/* ------------------------------------------------------------------ */
/* "Non sai cosa prendere?": poche domande e una proposta di menu      */
/* ------------------------------------------------------------------ */
const RX = {
  carne: /pollo|manzo|carne|suino|salsiccia|prosciutto|\btori\b/i,
  pesce: /salmon|salmone|tonno|tuna|gamber|branzino|granchio|surimi|calamar|polip|seppi|totani|di mare|scampi|merluzzo|ikura|tobiko|\bebi\b|ebiten|\bsake\b|maguro|tekka|crab|amaebi|sashimi|fish|tartare|carpaccio/i,
  veg: /verdur|vegetar|tofu|edamame|wakame|avocado|patat|insalata|riso bianco|pane|miso|philadelphia|mais/i,
  piccante: /spicy|piccant|chili/i,
  crudoPesce: /salmon|salmone|tonno|tuna|branzino|sashimi|tartare|carpaccio|maguro|\bsake\b|tekka|amaebi|crudo/i,
  cotto: /cott|fritt|tempura|grigliat|ebiten|surimi|vapore|saltat|wok|brodo/i
};
const CAT_CRUDO = /nighiri|hosso|hakozushi|uramaki|black roll|gunkan|temaki|tataki|sashimi|tartare|carpaccio|special/i;
const CAT_INIZIO = /antipasti|dim sum|fritti|stuzzichini|zuppe/i;
const CAT_SPECIALE = /piatti special|special roll/i;

function catalogo() {
  const out = [];
  menuAttivo().forEach((c, ci) => !c.extra && c.piatti.forEach((p) => {
    if (p.prezzo == null) return;
    const t = `${p.nome} ${p.desc || ""}`;
    const carne = RX.carne.test(t), pesce = RX.pesce.test(t);
    const crudo = CAT_CRUDO.test(c.categoria) && RX.crudoPesce.test(t) && !RX.cotto.test(t);
    out.push({ ...p, cat: c.categoria, ci, carne, pesce, veg: !carne && !pesce && RX.veg.test(t), crudo,
      piccante: RX.piccante.test(t), inizio: CAT_INIZIO.test(c.categoria), speciale: CAT_SPECIALE.test(c.categoria),
      contorno: /contorni|primi/i.test(c.categoria) && p.prezzo <= 5 });
  }));
  return out;
}

const DOMANDE = [
  { k: "crudo", t: "Ti piace il pesce crudo?", s: "Sashimi, tartare, nighiri…", o: [["si", "Sì, adoro il crudo"], ["no", "No, solo cotto"], ["tutto", "Mi va bene tutto"]] },
  { k: "tipo", t: "Cosa preferisci?", o: [["pesce", "Pesce"], ["carne", "Carne"], ["veg", "Vegetariano"], ["tutto", "Un po' di tutto"]] },
  { k: "piccante", t: "E il piccante?", o: [["si", "Sì, mi piace"], ["no", "Niente piccante"], ["tutto", "Indifferente"]] },
  { k: "persone", t: "Quanti siete?", numero: true },
  { k: "budget", t: "Quanto volete spendere a testa?", o: [[10, "Circa € 10"], [15, "Circa € 15"], [20, "Circa € 20"], [30, "€ 30 o più"]] }
];
let scelte = {};

function apriConsiglio() {
  scelte = { persone: 2 };
  const s = $("#consiglio"); s.hidden = false; document.documentElement.classList.add("no-scroll");
  domanda(0);
}
function chiudiConsiglio() { $("#consiglio").hidden = true; document.documentElement.classList.remove("no-scroll"); }
document.addEventListener("click", (e) => { if (e.target.closest("#consiglio [data-close]")) chiudiConsiglio(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#consiglio").hidden) chiudiConsiglio(); });

function domanda(i) {
  const d = DOMANDE[i], body = $("#cs-body");
  const passi = DOMANDE.map((_, j) => `<span class="${j < i ? "done" : j === i ? "now" : ""}"></span>`).join("");
  body.innerHTML = `<div class="cs-steps" aria-hidden="true">${passi}</div>
    <p class="cs-kicker">Domanda ${i + 1} di ${DOMANDE.length}</p>
    <h2 id="cs-title">${esc(d.t)}</h2>${d.s ? `<p class="muted">${esc(d.s)}</p>` : ""}
    ${d.numero ? `<div class="stepper cs-stepper" role="group" aria-label="Persone">
        <button type="button" id="cs-minus" aria-label="Una persona in meno">−</button><output id="cs-num">${scelte.persone}</output>
        <button type="button" id="cs-plus" aria-label="Una persona in più">+</button></div>
        <button class="btn btn-gold btn-block" id="cs-next" type="button">Avanti</button>`
      : `<div class="cs-options">${d.o.map(([v, l]) => `<button type="button" class="cs-opt" data-v="${v}">${esc(l)}</button>`).join("")}</div>`}
    ${i > 0 ? `<button type="button" class="linkbtn cs-back" id="cs-back">Indietro</button>` : ""}`;
  body.querySelector(".cs-opt, #cs-next")?.focus();
  if (d.numero) {
    const out = $("#cs-num");
    $("#cs-minus").onclick = () => { scelte.persone = Math.max(1, scelte.persone - 1); out.textContent = scelte.persone; };
    $("#cs-plus").onclick = () => { scelte.persone = Math.min(12, scelte.persone + 1); out.textContent = scelte.persone; };
    $("#cs-next").onclick = () => domanda(i + 1);
  } else {
    body.querySelectorAll(".cs-opt").forEach((b) => b.onclick = () => {
      scelte[d.k] = d.k === "budget" ? Number(b.dataset.v) : b.dataset.v;
      i + 1 < DOMANDE.length ? domanda(i + 1) : proposta();
    });
  }
  if ($("#cs-back")) $("#cs-back").onclick = () => domanda(i - 1);
}

function proposta() {
  const { crudo, tipo, piccante, persone, budget } = scelte;
  let pool = catalogo().filter((p) => {
    if (tipo === "pesce" && !((p.pesce && !p.carne) || p.veg)) return false;
    if (tipo === "carne" && !((p.carne && !p.pesce) || p.veg)) return false;
    if (tipo === "veg" && !p.veg) return false;
    if (crudo === "no" && p.crudo) return false;
    if (piccante === "no" && p.piccante) return false;
    return true;
  });
  const peso = (p) => {
    let w = 1;
    if (crudo === "si" && p.crudo) w *= 4;
    if (piccante === "si" && p.piccante) w *= 2.5;
    if (tipo === "pesce" && p.pesce) w *= 2;
    if (tipo === "carne" && p.carne) w *= 3;
    if (p.contorno && tipo !== "veg") w *= .35;
    if (budget >= 20 && p.prezzo >= 9) w *= 1.6;
    if (budget <= 10 && p.prezzo > 8) w *= .3;
    return w;
  };
  const totale = persone * budget, maxPiatti = persone * 3 + 1;
  const ordina = (arr) => arr.map((p) => ({ p, k: Math.pow(Math.random(), 1 / peso(p)) })).sort((a, b) => b.k - a.k).map((x) => x.p);
  const scelti = []; let somma = 0;
  const prova = (p) => { if (scelti.includes(p) || somma + p.prezzo > totale || scelti.length >= maxPiatti) return false; scelti.push(p); somma += p.prezzo; return true; };
  const inizi = ordina(pool.filter((p) => p.inizio));
  if (inizi.length && (persone >= 2 || budget >= 15)) prova(inizi[0]);
  if (persone >= 4 && inizi[1]) prova(inizi[1]);
  const perCat = {};
  for (const p of ordina(pool.filter((p) => !p.inizio))) {
    if ((perCat[p.ci] || 0) >= Math.max(1, Math.ceil(persone / 2))) continue;
    if (prova(p)) perCat[p.ci] = (perCat[p.ci] || 0) + 1;
  }
  for (const p of ordina(pool)) prova(p);
  scelti.sort((a, b) => a.ci - b.ci || (a.n || 0) - (b.n || 0));

  const body = $("#cs-body");
  if (!scelti.length) {
    body.innerHTML = `<h2 id="cs-title">Nessuna proposta</h2><p class="muted">Con queste scelte non troviamo piatti nel budget. Prova ad alzare la cifra o a cambiare qualche risposta.</p>
      <button class="btn btn-block" id="cs-again" type="button">Ricomincia</button>`;
    $("#cs-again").onclick = apriConsiglio; return;
  }
  const famiglie = [{ n: "F2", piatti: 6, prezzo: 30, spec: 1 }, { n: "F3", piatti: 8, prezzo: 40, spec: 2 }, { n: "F4", piatti: 12, prezzo: 60, spec: 3 }];
  const nSpec = scelti.filter((p) => p.speciale).length;
  const fam = famiglie.find((f) => scelti.length === f.piatti && nSpec <= f.spec && somma > f.prezzo);
  body.innerHTML = `<p class="cs-kicker">La nostra proposta</p>
    <h2 id="cs-title">Per ${persone} ${persone === 1 ? "persona" : "persone"}</h2>
    <ul class="cs-list">${scelti.map((p) => `<li><span class="dish-n">${p.n != null ? esc(p.n) : ""}</span><span><b>${esc(pul(p.nome))}</b><small>${esc(p.cat)}</small></span><span class="cs-price">€ ${euro(p.prezzo)}</span></li>`).join("")}</ul>
    <div class="cs-total"><span>Totale</span><b>€ ${euro(somma)}</b></div>
    <p class="hint">Circa € ${euro(somma / persone)} a testa${MODO === "ristorante"
      ? (aycePrezzo() && somma / persone >= aycePrezzo() * 0.67 ? ` · ${aPranzo() ? "A pranzo" : "A cena"} con l'<b>All You Can Eat</b> paghi <b>€ ${euro(aycePrezzo())}</b> a testa e mangi quanto vuoi` : "")
      : (fam ? ` · Con il <b>menu Family ${fam.n}</b> (${fam.piatti} piatti) lo paghi <b>€ ${fam.prezzo}</b> e c'è anche la bibita` : "")}.</p>
    <p class="hint">${MODO === "ristorante" && !(R.menuRistorante && R.menuRistorante.length) ? "Prezzi del menu da asporto: al tavolo possono cambiare. " : ""}Per allergie e intolleranze chiedi sempre al personale.</p>
    <div class="cs-actions">
      ${ORD && MODO === "casa" ? `<button class="btn btn-gold btn-block" id="cs-cart" type="button">🛒 Aggiungi tutto all'ordine</button>` : ""}
      <button class="btn ${ORD && MODO === "casa" ? "btn-ghost" : "btn-gold"} btn-block" id="cs-shuffle" type="button">Un'altra proposta</button>
      <a class="btn btn-ghost btn-block" href="#prenota" data-go="prenota" data-close>Prenota un tavolo</a>
      <button type="button" class="linkbtn" id="cs-restart">Rispondi di nuovo</button>
    </div>`;
  $("#cs-shuffle").onclick = proposta;
  if ($("#cs-cart")) $("#cs-cart").onclick = () => {
    scelti.forEach((p) => cambiaQta(p, 1));
    ridisegnaQta(); chiudiConsiglio();
    toast(`${scelti.length} piatti aggiunti all'ordine.`);
  };
  $("#cs-restart").onclick = apriConsiglio;
}

/* ------------------------------------------------------------------ */
/* Prenotazione                                                        */
/* ------------------------------------------------------------------ */
function slotsFor(dateStr) {
  const d = parseISO(dateStr);
  const dow = d.getDay();
  if (chiusoData(dateStr)) return null;
  const now = new Date();
  const isToday = isoDate(now) === dateStr;
  const minNow = now.getHours() * 60 + now.getMinutes() + 30;
  return (R.servizi || []).filter((s) => !s.soloGiorni || s.soloGiorni.includes(dow)).map((s) => {
    const times = [];
    for (let m = toMin(s.da); m <= toMin(s.a); m += 15) if (!isToday || m >= minNow) times.push(fromMin(m));
    return { nome: s.nome, times };
  }).filter((g) => g.times.length);
}

function firstOpenDate() {
  const d = new Date();
  for (let i = 0; i < 14; i++) { const s = isoDate(d); const sl = slotsFor(s); if (sl && sl.length) return s; d.setDate(d.getDate() + 1); }
  return isoDate(new Date());
}

function needLogin(area, msg) {
  area.innerHTML = `<div class="card">
      <h2>${msg}</h2>
      <p class="muted">Per prenotare serve un account con la tua email. Ci vuole un minuto e la prossima volta sei già dentro.</p>
      <a href="#account" data-go="account" class="btn btn-block">Registrati o accedi</a>
    </div>`;
}

let bookFirma = "";
function renderBooking(seServe) {
  const area = $("#book-area");
  const firma = [user && user.uid, user && user.verified, user === undefined, !!lastBooking, !!backend, isoDate(new Date()), Math.floor(Date.now() / 300000)].join("|");
  if (seServe === true && firma === bookFirma && $("#book-form") && !$("#b-submit").textContent.includes("…")) return;
  bookFirma = firma;
  if (!backend) { area.innerHTML = `<p class="muted">Caricamento…</p>`; return; }
  if (lastBooking) return renderConfirmation(area, lastBooking);
  if (user === undefined) { area.innerHTML = `<p class="muted">Caricamento…</p>`; return; }
  const conAccount = !!(user && user.verified); // senza account (o email non confermata) si prenota con nome e telefono

  const draft = store.get("yugo-draft", {});
  const today = new Date();
  const maxD = new Date(); maxD.setDate(maxD.getDate() + (R.giorniPrenotabili || 60));
  const max = R.maxPersone || 12;
  let persone = Math.min(draft.persone || 2, max);

  area.innerHTML = `<form class="form card" id="book-form" novalidate>
      <div class="field">
        <label for="b-nome">Nome</label>
        <input class="input" id="b-nome" autocomplete="name" required value="${esc((user && user.nome) || draft.nome || "")}">
      </div>
      <div class="field">
        <span class="label" id="b-persone-label">Quante persone</span>
        <div class="stepper" role="group" aria-labelledby="b-persone-label">
          <button type="button" id="b-minus" aria-label="Una persona in meno">−</button>
          <output id="b-persone" aria-live="polite"></output>
          <button type="button" id="b-plus" aria-label="Una persona in più">+</button>
        </div>
        <div class="tavolo prima" id="b-tavolo" aria-hidden="true"><div class="tv-piano"></div>${Array.from({ length: max }, (_, i) => `<i class="tv-posto ${i % 2 ? "su" : "giu"}" style="--i:${i}"><b></b><u></u></i>`).join("")}</div>
        <p class="hint" id="b-big" hidden>Per gruppi di più di ${max} persone chiama il ristorante: ${esc(R.telefono || "")}</p>
      </div>
      <div class="field">
        <span class="label">Giorno</span>
        <div class="pick-row" id="b-giorni"></div>
        <input class="input" type="date" id="b-data" required min="${isoDate(today)}" max="${isoDate(maxD)}" value="${esc(draft.data && draft.data >= isoDate(today) ? draft.data : firstOpenDate())}" hidden>
      </div>
      <div class="field">
        <span class="label">Ora di arrivo</span>
        <div id="b-ore"></div>
        <input type="hidden" id="b-ora">
      </div>
      <p class="error" id="b-closed" hidden></p>
      <div class="field">
        <label for="b-tel">Telefono${conAccount ? "" : " (per confermarti il tavolo)"}</label>
        <input class="input" type="tel" id="b-tel" autocomplete="tel" inputmode="tel" placeholder="+39 333 123 4567" value="${esc(draft.telefono || "")}">
        ${conAccount ? `<p class="hint">Serve solo se il ristorante deve contattarti.</p>` : ""}
      </div>
      <div class="field">
        <label for="b-note">Note (facoltativo)</label>
        <textarea class="input" id="b-note" placeholder="Allergie, seggiolone, tavolo fuori…">${esc(draft.note || "")}</textarea>
      </div>
      <p class="error" id="b-err" hidden></p>
      <button class="btn btn-block" id="b-submit" type="submit">Invia prenotazione</button>
      <p class="hint">${conAccount ? `Prenoti come ${esc(user.email)}` : "Non serve un account: bastano nome e telefono."}</p>
    </form>`;

  const out = $("#b-persone"), minus = $("#b-minus"), plus = $("#b-plus");
  /* il tavolo visto dall'alto: una sedia e un piatto per ogni persona, e si allunga quando serve */
  const tavolo = $("#b-tavolo"), posti = $$(".tv-posto", tavolo);
  const drawTavolo = () => {
    const n = Math.min(persone, max), col = Math.max(1, Math.ceil(n / 2));
    tavolo.style.setProperty("--col", col);
    posti.forEach((p, i) => { const c = Math.floor(i / 2); p.style.setProperty("--x", c - (Math.max(col, c + 1) - 1) / 2); p.classList.toggle("on", i < n); });
  };
  const drawPersone = () => { drawTavolo(); out.textContent = persone; minus.disabled = persone <= 1; plus.disabled = persone > max; $("#b-big").hidden = persone <= max; $("#b-submit").disabled = persone > max || !$("#b-ora").value; };
  const cambia = (d) => { persone = Math.min(max + 1, Math.max(1, persone + d)); tavolo.classList.remove("prima"); out.classList.remove("salta"); void out.offsetWidth; out.classList.add("salta"); drawPersone(); saveDraft(); };
  minus.onclick = () => cambia(-1);
  plus.onclick = () => cambia(1);

  /* Giorni: i prossimi giorni aperti come pulsanti, più "Altro giorno" con il calendario */
  const giorniB = []; { const d0 = new Date(); for (let i = 0; i < 21 && giorniB.length < 6; i++) { const d = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + i), iso = isoDate(d), g = slotsFor(iso); if (g && g.some((x) => x.times.length)) giorniB.push(iso); } }
  const drawGiorni = () => {
    const v = $("#b-data").value, altro = v && !giorniB.includes(v);
    const box = $("#b-giorni"), b = $$(".pick", box);
    if (b.length) { b.forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.g === "altro" ? altro : x.dataset.g === v))); b[b.length - 1].textContent = altro ? chipGiorno(v) : "Altro giorno"; return; }
    box.innerHTML = giorniB.map((g, i) => `<button type="button" class="pick entra" style="--i:${i}" data-g="${g}" aria-pressed="${g === v}">${esc(chipGiorno(g))}</button>`).join("")
      + `<button type="button" class="pick entra" style="--i:${giorniB.length}" data-g="altro" aria-pressed="${altro}">${altro ? esc(chipGiorno(v)) : "Altro giorno"}</button>`;
  };
  $("#b-giorni").onclick = (e) => {
    const b = e.target.closest("[data-g]"); if (!b) return;
    if (b.dataset.g === "altro") { const i = $("#b-data"); i.hidden = false; try { i.showPicker(); } catch { i.focus(); } return; }
    $("#b-data").value = b.dataset.g; $("#b-data").hidden = true; drawGiorni(); fillTimes(); saveDraft();
  };
  const fillTimes = () => {
    const sel = $("#b-ora"), box = $("#b-ore"); const val = $("#b-data").value; const prev = sel.value || draft.ora;
    const groups = val ? slotsFor(val) : [];
    const closed = $("#b-closed");
    if (groups === null) { sel.value = ""; box.innerHTML = ""; closed.textContent = `Il ${fmtData(val)} siamo chiusi. Scegli un altro giorno.`; closed.hidden = false; }
    else if (!groups.some((g) => g.times.length)) { sel.value = ""; box.innerHTML = ""; closed.textContent = "Per questo giorno non ci sono più orari disponibili."; closed.hidden = false; }
    else {
      closed.hidden = true;
      let pick = prev;
      if (!groups.some((g) => g.times.includes(prev))) {
        const dinner = groups.find((g) => /cena/i.test(g.nome) && g.times.length) || groups.find((g) => g.times.length);
        pick = dinner.times.includes("20:00") ? "20:00" : dinner.times[0];
      }
      sel.value = pick;
      box.innerHTML = groups.filter((g) => g.times.length).map((g) => `<p class="pick-gr">${esc(g.nome)}</p><div class="pick-grid">${g.times.map((t, i) => `<button type="button" class="pick entra" style="--i:${i}" data-t="${t}" aria-pressed="${t === pick}">${t}</button>`).join("")}</div>`).join("");
    }
    drawPersone();
  };
  $("#b-ore").onclick = (e) => {
    const b = e.target.closest("[data-t]"); if (!b) return;
    $("#b-ora").value = b.dataset.t; $$("#b-ore .pick").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); drawPersone(); saveDraft();
  };
  const saveDraft = () => store.set("yugo-draft", { persone, nome: $("#b-nome").value, data: $("#b-data").value, ora: $("#b-ora").value, telefono: $("#b-tel").value, note: $("#b-note").value });
  $("#b-data").addEventListener("change", () => { drawGiorni(); fillTimes(); saveDraft(); });
  ["#b-nome", "#b-tel", "#b-note"].forEach((s) => $(s).addEventListener("change", saveDraft));
  drawGiorni(); fillTimes();

  $("#book-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = $("#b-err"); err.hidden = true;
    const nome = $("#b-nome").value.trim();
    const data = $("#b-data").value, ora = $("#b-ora").value;
    if (!nome) { err.textContent = "Scrivi il nome a cui intestare il tavolo."; err.hidden = false; return; }
    if (!data || !ora) { err.textContent = "Scegli giorno e ora di arrivo."; err.hidden = false; return; }
    if (!conAccount && $("#b-tel").value.replace(/\D/g, "").length < 8) { err.textContent = "Scrivi il tuo numero di telefono: ci serve per confermarti il tavolo."; err.hidden = false; return; }
    const btn = $("#b-submit"); btn.disabled = true; btn.textContent = "Invio in corso…";
    const b = {
      uid: conAccount ? user.uid : "", nome, email: conAccount ? user.email : "", persone, data, ora,
      telefono: $("#b-tel").value.trim(), note: $("#b-note").value.trim(),
      creataIl: nowStamp(), creataIlISO: new Date().toISOString(), stato: "confermata"
    };
    try {
      b.quandoMs = bookingMs(b);
      if (conAccount) {
        b.id = await backend.save(b);
        b.notificato = await notifyTelegram(b);
      } else {
        /* Senza account: la richiesta va direttamente al ristorante */
        if (!DEMO) await api("/prenotazione", { nome: b.nome, persone: b.persone, data: b.data, ora: b.ora, telefono: b.telefono, note: b.note, lang: (window.YUGO_I18N && window.YUGO_I18N.lang) || "it" });
        b.notificato = true;
      }
      lastBooking = b;
      store.set("yugo-draft", { telefono: b.telefono, nome: b.nome });
      renderBooking();
      window.scrollTo({ top: 0 });
    } catch (ex) {
      err.textContent = ex.code || !ex.message ? errMsg(ex) : ex.message; err.hidden = false;
      btn.disabled = false; btn.textContent = "Invia prenotazione";
    }
  });
}

function renderConfirmation(area, b) {
  area.innerHTML = `<div class="ticket">
      <div class="ticket-top">
        <span class="ok">Richiesta inviata</span>
        <h2>${esc(cap(fmtData(b.data)))}, ore ${esc(b.ora)}</h2>
        <p class="muted">Tavolo per ${b.persone} a nome ${esc(b.nome)}. Se c'è un problema ti contattiamo${b.telefono ? " al " + esc(b.telefono) : " via email"}.</p>
      </div>
      <dl>
        <dt>Persone</dt><dd>${b.persone}</dd>
        <dt>Arrivo</dt><dd>${esc(b.ora)}</dd>
        <dt>Richiesta fatta</dt><dd>${esc(b.creataIl)}</dd>
        ${b.email ? `<dt>Email</dt><dd>${esc(b.email)}</dd>` : ""}
      </dl>
      ${!b.notificato ? `<p class="error" style="padding:0 18px 16px">La prenotazione è salvata, ma l'avviso al ristorante potrebbe non essere arrivato. Per sicurezza chiama ${esc(R.telefono || "")}.</p>` : ""}
    </div>
    ${bottoneNotifiche() ? `<div style="margin-top:14px">${bottoneNotifiche()}</div>` : ""}
    <div class="row-actions" style="margin-top:14px">
      <button class="btn" id="btn-new">Nuova prenotazione</button>
      ${b.email ? `<a class="btn btn-ghost" href="#account" data-go="account">Le mie prenotazioni</a>` : `<a class="btn btn-ghost" href="#ordina" data-go="ordina">Ordina a casa</a>`}
    </div>
    ${!b.email ? `<p class="hint" style="margin-top:12px">Per annullare o cambiare chiama il ${esc(R.telefono || "")}.</p>` : ""}`;
  $("#btn-new").onclick = () => { lastBooking = null; renderBooking(); };
}

/* ------------------------------------------------------------------ */
/* Account                                                             */
/* ------------------------------------------------------------------ */
let authMode = "register";
function renderAccount() {
  const area = $("#account-area");
  if (!backend) { area.innerHTML = `<p class="muted">Caricamento…</p>`; return; }
  if (user === undefined) { area.innerHTML = `<p class="muted">Caricamento…</p>`; return; }
  if (!user) return renderAuth(area);

  const inv = $("#invite-area"); if (inv && area.contains(inv)) area.after(inv);
  area.innerHTML = `
    <div class="view-head"><h1>Ciao ${esc(user.nome || "")}</h1><p class="muted">${esc(user.email)}</p></div>
    ${!user.verified ? `<div class="vbox" id="acc-verify" style="margin-bottom:14px"></div>` : ""}
    <div class="stack acc" style="margin-top:0">
      <article class="block" id="notif-box" hidden></article>
      <div id="voglia-box" hidden></div>
      <article class="block">
        <h2>Le mie prenotazioni e ordini</h2>
        <h3 class="acc-sub">📅 Prenotazioni</h3>
        <div id="my-list" class="blist"><p class="muted">Caricamento…</p></div>
        <div id="my-ord-box" hidden><h3 class="acc-sub">🛵 Ordini</h3><div id="my-ord" class="blist"></div></div>
      </article>
      <article class="block sconti-box" id="sconti-box" hidden></article>
      <div id="inv-slot"></div>
      ${installBlock()}
      <article class="block acc-altro">
        <h2>Altro</h2>
        <button type="button" class="acc-row" data-tour>✨ Guarda il tour del sito</button>
        <button type="button" class="acc-row" data-cookie>🍪 Preferenze cookie</button>
        <a class="acc-row" href="gestore.html">🔒 Gestore</a>
        <button type="button" class="acc-row" id="btn-logout">Esci dall'account</button>
      </article>
      <p class="legal"><a href="termini.html">Condizioni di vendita</a> · <a href="privacy.html">Informativa privacy</a> · Per cancellare l'account chiama il ${esc(R.telefono || "")}.</p>
    </div>`;
  if (inv) $("#inv-slot").replaceWith(inv);
  $("#btn-logout").onclick = async () => { await backend.logout(); lastBooking = null; toast("Sei uscito."); };
  if (!user.verified) verifyBox($("#acc-verify"));
  disegnaNotifiche(); disegnaVoglia();
  caricaSconti(true).then(disegnaSconti);
  const dalRist = WORKER && !DEMO ? backend.token().then((t) => api("/miei", { idToken: t })).catch(() => ({ prenot: [], ordini: [] })) : Promise.resolve({ prenot: [], ordini: [] });
  dalRist.then((d) => disegnaOrdini(d.ordini || []));
  Promise.all([backend.mine(user.uid), dalRist]).then(([list, dr]) => {
    const perDoc = new Map((dr.prenot || []).map((x) => [x.doc, x]));
    list.forEach((b) => {
      const x = perDoc.get(b.id); if (!x) return;
      if (x.stato === "annullata_ristorante") { b.stato = "annullata"; b.daRistorante = true; }
      else if (x.oraPrima && x.ora && x.ora !== b.ora) { b.oraPrima = b.ora; b.ora = x.ora; delete b.quandoMs; }
      else if (x.oraPrima && x.ora && x.oraPrima !== x.ora) b.oraPrima = x.oraPrima;
    });
    const el = $("#my-list"); if (!el) return;
    if (!list.length) { el.innerHTML = `<p class="muted">Nessuna prenotazione per ora.</p><a href="#prenota" data-go="prenota" class="btn">Prenota un tavolo</a>`; return; }
    const todayS = isoDate(new Date());
    list.sort((a, b) => (b.data + b.ora).localeCompare(a.data + a.ora));
    const now = Date.now();
    const telLink = (R.telefono || "").replace(/[^\d+]/g, "");
    el.innerHTML = list.map((b) => {
      const d = parseISO(b.data);
      const t = b.quandoMs || bookingMs(b);
      const annullata = b.stato === "annullata";
      const passata = t < now;
      const puoi = !annullata && !passata && t - now > ORA_LIMITE;
      const tardi = !annullata && !passata && !puoi;
      return `<div class="bitem ${passata || annullata ? "past" : ""}">
        <div class="bdate"><b>${d.getDate()}</b><span>${d.toLocaleDateString(LOC(), { month: "short" })}</span></div>
        <div class="binfo"><strong>${esc(cap(d.toLocaleDateString(LOC(), { weekday: "long" })))} · ore ${b.oraPrima && !annullata ? `<s class="ora-vecchia">${esc(b.oraPrima)}</s> <span class="ora-nuova">${esc(b.ora)}</span>` : esc(b.ora)}</strong>${annullata ? ` <span class="tag-off">${b.daRistorante ? "Annullata dal ristorante" : "Annullata"}</span>` : ""}${b.oraPrima && !annullata ? ` <span class="tag-off">Orario cambiato dal ristorante</span>` : ""}<br><span class="muted">${b.persone} ${b.persone === 1 ? "persona" : "persone"} · a nome ${esc(b.nome)}</span>
          ${puoi ? `<div class="bactions"><button class="btn btn-ghost btn-sm" data-cancel="${esc(b.id)}">Annulla prenotazione</button></div>` : ""}
          ${annullata || passata ? `<div class="bactions"><button class="btn btn-ghost btn-sm" data-del="${esc(b.id)}">Elimina dalla lista</button></div>` : ""}
          ${tardi ? `<p class="hint tardi">Manca meno di un'ora: per annullare chiama il ristorante al <a href="tel:${telLink}">${esc(R.telefono || "")}</a>.</p>` : ""}
        </div>
      </div>`;
    }).join("");
    el.querySelectorAll("[data-cancel]").forEach((btn) => btn.addEventListener("click", () => askCancel(btn, list.find((x) => x.id === btn.dataset.cancel))));
    el.querySelectorAll("[data-del]").forEach((btn) => btn.addEventListener("click", async () => {
      const item = btn.closest(".bitem"); btn.disabled = true;
      try {
        const b0 = list.find((x) => x.id === btn.dataset.del);
        if (b0 && b0.daRistorante) await backend.cancel(b0.id).catch(() => {}); // prima la segno annullata anche su Firebase
        await backend.remove(btn.dataset.del);
        item.classList.add("bye"); setTimeout(() => { item.remove(); if (!el.querySelector(".bitem")) renderAccount(); }, 350);
        toast("Prenotazione eliminata dalla lista.");
      } catch { btn.disabled = false; toast("Non sono riuscito a eliminarla. Riprova."); }
    }));
  }).catch(() => { const el = $("#my-list"); if (el) el.innerHTML = `<p class="muted">Non riesco a caricare le prenotazioni. Riprova più tardi.</p>`; });
}

function disegnaSconti(d) {
  const box = $("#sconti-box"); if (!box) return;
  const f = d && d.fedelta;
  if (!d || (!d.attiva && !f)) { box.hidden = true; return; }
  const b = d.benvenuto, valido = b && b.stato === "valido";
  const pieni = f ? Math.min(f.ordini, f.servono) : 0;
  box.hidden = false;
  box.innerHTML = `<span class="promo-tag">Promo</span><h2>I tuoi sconti</h2>
    ${d.online ? `<p>🛵 Primo ordine da casa: ${d.online}% di sconto, si applica da solo.</p>` : ""}
    ${f ? (f.buono === "valido" ? `<div class="coupon c-benvenuto"><span class="c-tipo">🎁 Buono fedeltà ${f.perc}%</span><span class="c-info">Hai un buono del ${f.perc}%: si applica da solo al prossimo ordine dal sito.</span></div>`
      : f.buono === "usato" ? `<p>✅ Buono fedeltà del ${f.perc}% già usato.</p>`
      : `<p>⭐ Carta fedeltà: ${pieni} di ${f.servono} ordini dal sito.</p><div class="fed-timbri" aria-hidden="true">${Array.from({ length: f.servono }, (_, i) => `<span class="${i < pieni ? "on" : ""}">🍣</span>`).join("")}</div>
        <p class="hint">Dopo ${f.servono} ordini ricevi un buono del ${f.perc}% che si applica da solo all'ordine successivo.</p>`) : ""}
    ${valido ? `<div class="coupon c-benvenuto"><span class="c-tipo">🎉 Sconto di benvenuto ${d.percBenvenuto}%</span><span class="c-code" translate="no">${esc(b.codice)}</span>
      <span class="c-info">Mostra questo codice alla cassa: vale solo al ristorante.</span></div>` : ""}`;
}

/* Ordini da casa nell'account: annullati dal ristorante o con orario cambiato */
function disegnaOrdini(ordini) {
  const box = $("#my-ord-box"), el = $("#my-ord"); if (!box || !el) return;
  box.hidden = !ordini.length; if (!ordini.length) return;
  const oggi = isoDate(new Date());
  el.innerHTML = ordini.map((o) => {
    const ann = o.stato === "annullata_ristorante", cambiato = !ann && o.oraPrima && o.oraPrima !== o.ora;
    const d = o.data ? parseISO(o.data) : new Date(o.creato), vecchio = (o.data || isoDate(d)) < oggi;
    return `<div class="bitem ${ann || vecchio ? "past" : ""}">
      <div class="bdate"><b>${d.getDate()}</b><span>${d.toLocaleDateString(LOC(), { month: "short" })}</span></div>
      <div class="binfo"><strong>Ordine n. ${esc(o.id)}${o.ora ? ` · ore ${cambiato ? `<s class="ora-vecchia">${esc(o.oraPrima)}</s> <span class="ora-nuova">${esc(o.ora)}</span>` : esc(o.ora)}` : ""}</strong>
        ${ann ? ` <span class="tag-off">Annullato dal ristorante</span>` : ""}${cambiato ? ` <span class="tag-off">Orario cambiato dal ristorante</span>` : ""}
        <br><span class="muted">€ ${euro(o.totale || 0)}</span>${o.pagato ? ` <span class="muted">· ${o.rimborso ? "Rimborsato" : "Pagato online"}</span>` : ""}
        ${ann || vecchio ? `<div class="bactions"><button class="btn btn-ghost btn-sm" data-del-ord="${esc(o.id)}">Elimina dalla lista</button></div>` : ""}
      </div></div>`;
  }).join("");
  el.querySelectorAll("[data-del-ord]").forEach((btn) => btn.addEventListener("click", async () => {
    const item = btn.closest(".bitem"); btn.disabled = true;
    try {
      await api("/ordine/nascondi", { idToken: await backend.token(), id: btn.dataset.delOrd });
      item.classList.add("bye"); setTimeout(() => { item.remove(); if (!el.querySelector(".bitem")) box.hidden = true; }, 350);
      toast("Ordine eliminato dalla lista.");
    } catch { btn.disabled = false; toast("Non sono riuscito a eliminarlo. Riprova."); }
  }));
}
async function disegnaNotifiche() {
  const box = $("#notif-box"); if (!box) return;
  if (!WORKER || DEMO) return;
  const attive = await notificheAttive().catch(() => false);
  box.hidden = false;
  box.innerHTML = `<h2>Notifiche</h2>${attive
    ? `<p class="muted">🔔 Attive su questo telefono: ti avvisiamo se il ristorante cambia l'orario o annulla una prenotazione o un ordine.</p>`
    : pushOk() ? `<p class="muted">Ricevi un avviso sul telefono, anche a schermo spento, se il ristorante cambia l'orario o annulla.</p><button class="btn btn-gold btn-block" type="button" data-notif>🔔 Attiva le notifiche</button>`
    : isIOS() && !standalone() ? `<p class="muted">Su iPhone le notifiche funzionano con Yugo aggiunto alla schermata Home: aggiungilo (qui sotto), apri l'app da lì e torna in questa pagina.</p>`
    : `<p class="muted">Questo browser non supporta le notifiche.</p>`}`;
}

function installBlock() {
  const standalone = window.navigator.standalone || window.matchMedia("(display-mode: standalone)").matches;
  if (standalone) return "";
  return `<article class="block install"><h2>Yugo come app</h2>
    <p class="muted">Aggiungi Yugo alla schermata Home: si apre a schermo intero, come un'app.</p>
    <ol>
      <li><strong>iPhone:</strong> apri il sito in Safari, tocca il tasto Condividi (il quadrato con la freccia) e scegli <strong>Aggiungi alla schermata Home</strong>.</li>
      <li><strong>Android:</strong> in Chrome tocca i tre puntini e scegli <strong>Installa app</strong> o <strong>Aggiungi a schermata Home</strong>.</li>
    </ol></article>`;
}

function renderAuth(area) {
  const reg = authMode === "register";
  area.innerHTML = `
    <div class="view-head"><h1>${reg ? "Crea il tuo account" : "Accedi"}</h1>
      <p class="muted">${reg ? "Ti registri una volta sola con la tua email, poi prenoti in pochi tocchi." : "Bentornato da Yugo."}</p></div>
    <div class="card">
      <div class="tabs2" role="tablist">
        <button role="tab" id="t-reg" aria-selected="${reg}">Registrati</button>
        <button role="tab" id="t-log" aria-selected="${!reg}">Accedi</button>
      </div>
      <form class="form" id="auth-form" novalidate>
        ${reg ? `<div class="field"><label for="a-nome">Nome e cognome</label><input class="input" id="a-nome" autocomplete="name" required></div>` : ""}
        <div class="field"><label for="a-email">Email</label><input class="input" type="email" id="a-email" autocomplete="email" inputmode="email" required></div>
        <div class="field"><label for="a-pw">Password</label><input class="input" type="password" id="a-pw" autocomplete="${reg ? "new-password" : "current-password"}" minlength="6" required>
          ${reg ? `<p class="hint">Almeno 6 caratteri.</p>` : ""}</div>
        <p class="error" id="a-err" hidden></p>
        <button class="btn btn-block" type="submit" id="a-submit">${reg ? "Crea account" : "Accedi"}</button>
        ${reg ? `<p class="hint">Ti mandiamo un'email per confermare l'indirizzo.</p><p class="hint">Creando l'account confermi di aver letto l'<a href="privacy.html">informativa privacy</a>.</p>` : `<button type="button" class="linkbtn" id="a-forgot">Password dimenticata?</button>`}
      </form>
    </div>
    <div id="voglia-box" style="margin-top:14px" hidden></div>
    <div style="margin-top:14px">${installBlock()}</div>`;
  disegnaVoglia();
  $("#t-reg").onclick = () => { authMode = "register"; renderAccount(); };
  $("#t-log").onclick = () => { authMode = "login"; renderAccount(); };
  const showErr = (m) => { const e = $("#a-err"); e.className = "error"; e.textContent = m; e.hidden = false; };
  if (!reg) $("#a-forgot").onclick = async () => {
    const email = $("#a-email").value.trim();
    if (!email) return showErr("Scrivi la tua email qui sopra, poi tocca di nuovo «Password dimenticata?».");
    try {
      await backend.reset(email);
      const ok = $("#a-err"); ok.classList.remove("error"); ok.classList.add("hint");
      ok.innerHTML = `Ti abbiamo mandato un'email a <strong>${esc(email)}</strong> per cambiare password. Arriva in 1-2 minuti da <em>noreply@yugo-sestri.firebaseapp.com</em>: se non la vedi, guarda in <strong>Spam</strong> o <strong>Promozioni</strong>.`;
      ok.hidden = false;
    } catch (e) { showErr(errMsg(e)); }
  };
  $("#auth-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("#a-err").hidden = true;
    const email = $("#a-email").value.trim(), pw = $("#a-pw").value;
    const nome = reg ? $("#a-nome").value.trim() : "";
    if (reg && !nome) return showErr("Scrivi nome e cognome.");
    if (!/^\S+@\S+\.\S+$/.test(email)) return showErr("L'indirizzo email non è valido.");
    if (pw.length < 6) return showErr("La password deve avere almeno 6 caratteri.");
    const btn = $("#a-submit"); btn.disabled = true;
    try {
      user = reg ? await backend.register(nome, email, pw) : await backend.login(email, pw);
      if (reg) await inviaVerifica().catch(() => {});
      toast(reg ? (DEMO ? "Account creato." : "Account creato. Controlla la tua email per confermarla.") : `Ciao ${user.nome || ""}!`);
      go("prenota");
    } catch (ex) { showErr(errMsg(ex)); btn.disabled = false; }
  });
}

/* ------------------------------------------------------------------ */
/* Avvio                                                               */
/* ------------------------------------------------------------------ */
/* Onde di puntini dorati, come nel logo */
function drawWaves() {
  if (window.YugoFX) return window.YugoFX.resize();
  const c = $("#waves"); if (!c) return;
  const r = c.getBoundingClientRect(); const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (!r.width) return;
  c.width = r.width * dpr; c.height = r.height * dpr;
  const g = c.getContext("2d"); g.scale(dpr, dpr); g.clearRect(0, 0, r.width, r.height);
  const gold = getComputedStyle(document.documentElement).getPropertyValue("--gold").trim() || "#C9A55A";
  g.fillStyle = gold;
  const lines = 16;
  for (let k = 0; k < lines; k++) {
    const t = k / (lines - 1);
    g.globalAlpha = 0.18 + 0.5 * (1 - Math.abs(t - 0.5) * 2) * 0.6;
    for (let x = -10; x < r.width + 10; x += 7) {
      const u = x / r.width;
      const y = r.height * (0.62 + 0.28 * t) + Math.sin(u * 5.2 + t * 2.4) * (18 + 26 * t) - u * r.height * 0.18;
      g.beginPath(); g.arc(x, y, 1.1, 0, Math.PI * 2); g.fill();
    }
  }
}
window.addEventListener("resize", () => { clearTimeout(drawWaves.t); drawWaves.t = setTimeout(drawWaves, 150); });

async function start() {
  renderHome();
  mostraAnteprima();
  renderMenu();
  renderPromo();
  caricaEventi();
  contaVisita();
  /* Natan tolto: avviaNatan(); */
  avviaRecensione();
  if (!ANTEPRIMA) {   // la domanda sui cookie arriva quando il cliente ha iniziato a usare il sito, così non copre i pulsanti
    let fatto = false; const chiedi = () => { if (fatto) return; fatto = true; dopoIngresso(() => mostraCookie()); };
    window.addEventListener("scroll", () => { if (scrollY > 260) chiedi(); }, { passive: true });
    document.addEventListener("click", (e) => { if (e.target.closest("[data-go]")) setTimeout(chiedi, 1500); });
    setTimeout(chiedi, 25000);
  }
  requestAnimationFrame(drawWaves);
  const initial = (location.hash || "").replace("#", "");
  if (INVITO) { go("invito", false); renderLanding(INVITO); }
  else go((VIEWS.includes(initial) || initial === "ordina") && initial !== "invito" ? initial : "home", false);
  avvisoIndirizzo();
  controllaPagamento().catch(() => {});
  try {
    backend = DEMO ? demoBackend() : await firebaseBackend(CFG.firebase);
  } catch (e) {
    console.error(e);
    backend = null;
    toast("Connessione assente: prenotazioni non disponibili.");
    return;
  }
  backend.onUser((u) => {
    user = u;
    const current = VIEWS.find((v) => !$("#view-" + v).hidden);
    if (current === "prenota") renderBooking();
    if (current === "account") renderAccount();
    if (current === "promo" || current === "account") renderInvite();
  });
  if ("serviceWorker" in navigator && location.protocol === "https:" && !document.body.classList.contains("embed")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}
/* ---------- Recensione del sito ----------
   Dopo 5 minuti sul sito (con la pagina aperta e niente finestre in mezzo) chiediamo un parere:
   5 domande a tocco con le faccine, oppure un commento libero, oppure «No, grazie» (e il sushi piange un po').
   Si chiede una volta sola; chi dice di no lo rivediamo tra 60 giorni. Anonima: niente nomi né telefoni. */
const REC_CHIAVE = "yugo-recensione", REC_DOPO = 5 * 60 * 1000;
const REC_DOMANDE = [["facile", "È facile usare il sito?"], ["trovato", "Hai trovato quello che cercavi?"], ["grafica", "Ti piace com'è fatto?"], ["veloce", "Il sito è veloce?"], ["consiglio", "Lo consiglieresti a un amico?"]];
const REC_FACCE = [["😣", "Per niente"], ["🙁", "Poco"], ["😐", "Così così"], ["🙂", "Sì"], ["😍", "Tantissimo"]];
function sushiSvg(triste) {
  return `<svg class="rec-sushi${triste ? " triste" : ""}" viewBox="0 0 120 100" aria-hidden="true">
    <ellipse cx="60" cy="90" rx="40" ry="5" fill="rgb(0 0 0 / .25)"/>
    <rect x="18" y="46" width="84" height="40" rx="18" fill="#f7f3ea" stroke="#e2dccd" stroke-width="2"/>
    <circle cx="34" cy="66" r="2" fill="#e2dccd"/><circle cx="80" cy="74" r="2" fill="#e2dccd"/><circle cx="58" cy="78" r="2" fill="#e2dccd"/>
    <path d="M12 52 Q14 30 40 30 L84 28 Q110 28 108 50 Q104 58 60 58 Q16 60 12 52 Z" fill="#f2884b"/>
    <path d="M30 34 Q40 44 34 56 M50 31 Q60 43 54 57 M70 30 Q80 42 74 57 M90 31 Q99 40 94 54" stroke="#ffd2b0" stroke-width="4" fill="none" stroke-linecap="round"/>
    <g class="rec-viso">
      ${triste ? `<path d="M41 66 q5 -4 10 0 M69 66 q5 -4 10 0" stroke="#3a2a22" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M52 80 q8 -7 16 0" stroke="#3a2a22" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path class="rec-lacrima" d="M44 70 q-3 6 0 9 q3 -3 0 -9 Z" fill="#6ec3ff"/><path class="rec-lacrima l2" d="M76 70 q-3 6 0 9 q3 -3 0 -9 Z" fill="#6ec3ff"/>`
      : `<circle cx="46" cy="67" r="4" fill="#3a2a22"/><circle cx="74" cy="67" r="4" fill="#3a2a22"/><circle cx="47.5" cy="65.5" r="1.3" fill="#fff"/><circle cx="75.5" cy="65.5" r="1.3" fill="#fff"/>
        <path d="M52 74 q8 8 16 0" stroke="#3a2a22" stroke-width="3" fill="none" stroke-linecap="round"/>
        <ellipse cx="36" cy="75" rx="5" ry="3" fill="#ffb3b3" opacity=".7"/><ellipse cx="84" cy="75" rx="5" ry="3" fill="#ffb3b3" opacity=".7"/>`}
    </g></svg>`;
}
function recLeggi() { try { return JSON.parse(localStorage.getItem(REC_CHIAVE) || "null"); } catch { return null; } }
function recSalva(stato) { try { localStorage.setItem(REC_CHIAVE, JSON.stringify({ stato, t: Date.now() })); } catch { /* ok */ } }
function avviaRecensione() {
  if (ANTEPRIMA || document.body.classList.contains("embed") || !WORKER) return;
  const r = recLeggi();
  if (r && (r.stato === "fatta" || (r.stato === "no" && Date.now() - r.t < 60 * 864e5))) return;
  let inizio = 0; try { inizio = +sessionStorage.getItem("yugo-arrivo") || 0; if (!inizio) { inizio = Date.now(); sessionStorage.setItem("yugo-arrivo", String(inizio)); } } catch { inizio = Date.now(); }
  const t = setInterval(() => {
    if (Date.now() - inizio < REC_DOPO || document.visibilityState !== "visible") return;
    if (document.querySelector(".sheet:not([hidden]), dialog[open], #lang-pick, .cookie-bar:not([hidden])")) return;   // non disturbare chi sta ordinando o prenotando
    if (/^#?(ordina|prenota)$/.test(location.hash) && document.querySelector("#cart-bar:not([hidden])")) return;
    clearInterval(t); apriRecensione();
  }, 15000);
}
function apriRecensione() {
  const el = document.createElement("div");
  el.className = "sheet rec-sheet"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Recensione del sito");
  const risposte = {}; let passo = 0;
  const chiudi = () => { el.remove(); document.documentElement.classList.remove("no-scroll"); };
  const invia = async (testo) => {
    recSalva("fatta");
    mostra(`<div class="rec-centro">${sushiSvg(false)}<h2>Grazie! 🍣</h2><p class="muted">Il tuo parere ci aiuta a migliorare il sito.</p></div>`);
    setTimeout(chiudi, 2200);
    try { await fetch(WORKER + "/recensione", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ risposte, testo: testo || "", lingua: (window.YUGO_I18N && window.YUGO_I18N.lang) || "it" }) }); } catch { /* pazienza */ }
  };
  const mostra = (html) => { el.querySelector(".rec-corpo").innerHTML = html; };
  const inizio = () => mostra(`<div class="rec-centro">${sushiSvg(false)}<h2>Ti piace il sito di Yugo?</h2><p class="muted">Ci aiuti a migliorarlo? Bastano 20 secondi, ed è anonimo.</p></div>
      <div class="rec-azioni"><button type="button" class="btn btn-gold" data-rec="quiz">⭐ Rispondi a 5 domande</button>
      <button type="button" class="btn btn-ghost" data-rec="scrivi">✍️ Scrivi cosa ne pensi</button>
      <button type="button" class="rec-no" data-rec="no">No, grazie</button></div>`);
  const domanda = () => {
    const [k, t] = REC_DOMANDE[passo];
    mostra(`<div class="rec-passi">${REC_DOMANDE.map((_, i) => `<i class="${i < passo ? "ok" : i === passo ? "on" : ""}"></i>`).join("")}</div>
      <h2 class="rec-dom">${esc(t)}</h2>
      <div class="rec-facce">${REC_FACCE.map(([f, l], i) => `<button type="button" data-voto="${i + 1}" aria-label="${esc(l)}"><span>${f}</span><small>${esc(l)}</small></button>`).join("")}</div>
      <button type="button" class="rec-no" data-rec="salta">Salta questa domanda</button>`);
  };
  const scrivi = (dopoQuiz) => mostra(`<h2>${dopoQuiz ? "Vuoi aggiungere qualcosa?" : "Cosa ti è sembrato il sito?"}</h2>
      <textarea class="rec-testo" rows="4" maxlength="800" placeholder="${dopoQuiz ? "Facoltativo: cosa ti è piaciuto, cosa cambieresti…" : "Scrivi qui cosa ti è piaciuto e cosa cambieresti…"}"></textarea>
      <div class="rec-azioni"><button type="button" class="btn btn-gold" data-rec="invia">Invia</button></div>`);
  const triste = () => mostra(`<div class="rec-centro">${sushiSvg(true)}<h2>Sei sicuro? 🥺</h2><p class="muted">Il sushi ci resta un po' male…</p></div>
      <div class="rec-azioni"><button type="button" class="btn btn-gold" data-rec="ok">Va bene, ti aiuto</button><button type="button" class="rec-no" data-rec="sicuro">Sì, sono sicuro</button></div>`);
  el.innerHTML = `<div class="sheet-bg"></div><div class="sheet-card rec-card"><button type="button" class="sheet-x" data-rec="x" aria-label="Chiudi">×</button><div class="rec-corpo"></div></div>`;
  el.addEventListener("click", (e) => {
    const v = e.target.closest("[data-voto]");
    if (v) { risposte[REC_DOMANDE[passo][0]] = +v.dataset.voto; v.classList.add("on"); setTimeout(() => { passo++; passo < REC_DOMANDE.length ? domanda() : scrivi(true); }, 250); return; }
    const b = e.target.closest("[data-rec]"); const a = b ? b.dataset.rec : e.target.classList.contains("sheet-bg") ? "x" : "";
    if (a === "quiz") { passo = 0; domanda(); }
    else if (a === "salta") { passo++; passo < REC_DOMANDE.length ? domanda() : scrivi(true); }
    else if (a === "scrivi") scrivi(false);
    else if (a === "invia") { const t = (el.querySelector(".rec-testo") || {}).value || ""; if (!Object.keys(risposte).length && !t.trim()) { toast("Scrivi qualcosa o rispondi a una domanda."); return; } invia(t.trim()); }
    else if (a === "no" || a === "x") triste();
    else if (a === "ok") inizio();
    else if (a === "sicuro") { recSalva("no"); mostra(`<div class="rec-centro"><h2>Va bene, grazie lo stesso! 🍣</h2></div>`); setTimeout(chiudi, 1400); }
  });
  document.body.appendChild(el); document.documentElement.classList.add("no-scroll");
  inizio();
}

/* ---------- Anteprima dal Gestore: una proposta di Natan mostrata in cima alla home, solo su questo telefono ---------- */
const ANTEPRIMA = /[?&]anteprima=1/.test(location.search);
function pulisciHtml(h) {
  const d = new DOMParser().parseFromString(`<div>${h}</div>`, "text/html");
  d.querySelectorAll("script,iframe,object,embed,link,meta,style,form,base,frame,frameset").forEach((e) => e.remove());
  d.querySelectorAll("*").forEach((e) => [...e.attributes].forEach((a) => { if (/^on/i.test(a.name) || /^\s*(javascript|data):/i.test(a.value)) e.removeAttribute(a.name); }));
  return d.body.firstElementChild.innerHTML;
}
function mostraAnteprima() {
  if (!ANTEPRIMA) return;
  let h = ""; try { h = localStorage.getItem("yugo-anteprima") || ""; } catch { /* ok */ }
  const home = $("#view-home"); if (!h || !home) return;
  const box = document.createElement("div");
  box.className = "anteprima-box";
  box.innerHTML = `<p class="anteprima-tag">👁 Anteprima di Natan · solo su questo telefono</p>${pulisciHtml(h)}`;
  home.prepend(box);
}

/* ---------- Natan: l'assistente di Yugo ----------
   Niente intelligenza artificiale e niente server: il cliente sceglie una domanda tra i pulsanti
   e Natan risponde con i dati del sito (config.js e offerte del Gestore). Gratis e sempre acceso. */
const prezzoN = (n) => typeof n === "number" ? n.toLocaleString("it-IT", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) : String(n ?? "");
const NATAN_MENU = [
  ["consiglio", "Cosa mi consigli?"], ["aperto", "Siete aperti adesso?"], ["orari", "Orari"],
  ["ayce", "Prezzi All You Can Eat"], ["offerte", "Offerte di adesso"], ["consegna", "Consegna e asporto"],
  ["prenota", "Prenotare un tavolo"], ["veg", "Piatti vegetariani"], ["cotto", "Piatti senza crudo"],
  ["allergie", "Allergie e intolleranze"], ["dove", "Dove siete?"], ["chiama", "Parlare con il ristorante"]
];
let natanLog = [], natanBottoni = null;
const giornoRoma = () => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", weekday: "short" }).format(new Date()));
const minuti = (h) => { const [a, b] = h.split(":").map(Number); return a * 60 + b; };
const tel = () => `<a href="tel:${esc(String(R.telefono || "").replace(/\s/g, ""))}">${esc(R.telefono || "")}</a>`;
const lista = (righe) => `<ul>${righe.map((r) => `<li>${r}</li>`).join("")}</ul>`;
const piattiLista = (arr) => lista(arr.slice(0, 10).map((p) => `${p.n != null ? `n. ${p.n} ` : ""}${esc(p.nome)} – € ${euro(p.prezzo)}`));

/* ogni risposta: testo (HTML già sicuro) + pulsanti per continuare */
function natanRisposta(k) {
  const altre = [["menu", "Altre domande"]];
  switch (k) {
    case "consiglio": return { t: `<p>Rispondi a 5 domande veloci (crudo, carne o pesce, piccante, quanti siete e budget) e ti preparo una proposta di piatti.</p>`,
      b: [["quiz", "Inizia le 5 domande"], ...altre] };
    case "aperto": {
      const g = giornoRoma(), adesso = oraRoma().min, chiuso = chiusoData(isoDate(new Date()));
      const fasce = String(orarioDi(isoDate(new Date())) || "").match(/\d{1,2}:\d{2}\s*–\s*\d{1,2}:\d{2}/g) || [];
      const ora = fasce.map((f) => f.split(/\s*–\s*/).map(minuti)).find(([a, b]) => adesso >= a && adesso < b);
      const prossima = fasce.map((f) => f.split(/\s*–\s*/)).find(([a]) => minuti(a) > adesso);
      let t;
      if (chiuso) t = (R.chiusiExtra || []).includes(isoDate(new Date())) ? "Oggi siamo chiusi. Puoi prenotare o ordinare per i prossimi giorni." : "Oggi siamo chiusi (il martedì è il nostro giorno di riposo). Puoi prenotare o ordinare per i prossimi giorni.";
      else if (ora) t = `Sì, adesso siamo aperti! Chiudiamo alle ${fasce.find((f) => minuti(f.split(/\s*–\s*/)[0]) === ora[0]).split(/\s*–\s*/)[1]}.`;
      else if (prossima) t = `Adesso siamo chiusi. Oggi riapriamo alle ${prossima[0]}.`;
      else t = "Per oggi abbiamo chiuso. Domani ti aspettiamo!";
      return { t: `<p>${t}</p>`, b: [["orari", "Tutti gli orari"], ["prenota", "Prenotare un tavolo"], ...altre] };
    }
    case "orari": return { t: `<p>I nostri orari:</p>${lista((R.orari || []).map((o) => `<b>${esc(o.giorno)}</b> ${esc(o.ore)}`))}`,
      b: [["aperto", "Siete aperti adesso?"], ["consegna", "Consegna e asporto"], ...altre] };
    case "ayce": {
      const c = R.allYouCanEat, p = R.allYouCanEatPranzo, r = [];
      const bimbi = (a) => ((a && a.righe) || []).find((x) => /bambini/i.test(x));
      if (p) r.push(`<b>Pranzo</b>: € ${euro(p.prezzo)}${p.prezzoWeekend ? ` · <span>sabato, domenica e festivi</span> € ${euro(p.prezzoWeekend)}` : ""}${bimbi(p) ? `<br><small>${esc(bimbi(p))}</small>` : ""}`);
      if (c) r.push(`<b>Cena</b>: € ${euro(c.prezzo)}${bimbi(c) ? `<br><small>${esc(bimbi(c))}</small>` : ""}`);
      return { t: `<p>All You Can Eat al ristorante, tutti i giorni tranne il martedì:</p>${lista(r)}<p class="natan-pic">Esclusi coperto (€ 2,00), bevande, dolci e caffè.</p>`,
        b: [["prenota", "Prenotare un tavolo"], ["offerte", "Offerte di adesso"], ...altre] };
    }
    case "offerte": {
      const l = promoAttive();
      return { t: l.length ? `<p>Ecco le offerte di adesso:</p>${lista(l.map((p) => `<b>${esc(p.titolo)}</b>${p.descrizione ? ` – ${esc(p.descrizione)}` : ""}${p.sconto ? ` (${esc(p.sconto)})` : ""}${p.al ? ` · fino al ${esc(p.al.split("-").reverse().join("/"))}` : ""}`))}`
        : `<p>In questo momento non ci sono offerte attive. Seguici su Instagram e TikTok per sapere le prossime!</p>`,
        b: [["invita", "Regalo per chi ci segue"], ...altre] };
    }
    case "invita": return { t: `<p>Seguici su Instagram e TikTok e scrivi i tuoi nomi utente in Account: ogni social vale 1 punto nella barra. Poi invita gli amici per arrivare ai premi più grandi!</p>`, b: [["vai-promo", "Ricevi il regalo"], ...altre] };
    case "consegna": {
      if (!ORD) return { t: `<p>Per asporto e consegna chiamaci:</p><p>${tel()}</p>`, b: altre };
      const r = [];
      r.push(ORD.consegnaSospesa ? "In questo momento le consegne sono sospese: puoi ordinare e passare a ritirare." : `Costo della consegna, in base alla distanza in auto dal ristorante:<br>${(ORD.zone || []).map((z) => esc(nomeZona(z))).join("<br>")}${(ORD.zone || []).some((z) => z.noOre) ? `<br>${esc(`Oltre 8 km consegniamo solo fuori dalle ore di punta: non dalle 12:30 alle 14:00 e non dalle 19:30 alle 21:30.`)}` : ""}${ORD.maxKm ? `<br>${esc(`Consegniamo fino a ${String(ORD.maxKm).replace(".", ",")} km dal ristorante.`)}` : ""}<br>Il costo esatto della consegna te lo confermiamo noi subito dopo l'ordine.`);
      r.push(`Orari:<br>${(ORD.fasce || []).map((f) => f.join("–")).join(" · ")}`);
      r.push(`Ordine minimo per la consegna € ${euro(ORD.minimo)}`);
      r.push("Si paga alla consegna o al ritiro. Non serve un account: bastano nome e telefono.");
      return { t: lista(r), b: [["vai-ordina", "Ordina adesso"], ["family", "Menu Family F1–F4"], ...altre] };
    }
    case "family": return { t: `${lista((R.formule || []).map((f) => `<b>${esc(f.nome)} € ${euro(f.prezzo)}</b> – ${esc(f.quando)}`))}<p class="natan-pic">${(R.regoleFormule || []).slice(0, 3).map(esc).join(" · ")}</p>`,
      b: [["vai-ordina", "Ordina adesso"], ...altre] };
    case "prenota": {
      const sv = (R.servizi || []).map((x) => `<b>${esc(x.nome)}</b> ${x.da}–${x.a}`);
      return { t: `<p>Si prenota in 30 secondi dal pulsante Prenota: bastano nome e telefono.</p>${lista(sv)}<p>Per gruppi di più di ${R.maxPersone || 12} persone chiamaci: ${tel()}</p>`,
        b: [["vai-prenota", "Prenota adesso"], ...altre] };
    }
    case "veg": { const l = catalogo().filter((p) => p.veg); return { t: l.length ? `<p>Alcuni piatti vegetariani:</p>${piattiLista(l.filter((p) => !/miso|zuppa/i.test(p.nome)))}<p class="natan-pic">Alcuni condimenti possono contenere pesce: chiedi conferma al personale.</p>` : `<p>Chiedi al personale: ti preparano qualcosa di adatto.</p>`, b: [["menu-sito", "Vedi il menu"], ...altre] }; }
    case "cotto": {
      const cat = catalogo(), semi = /scottat|flamb|special|misto/i;
      const sushi = cat.filter((p) => CAT_CRUDO.test(p.cat) && RX.cotto.test(`${p.nome} ${p.desc || ""}`) && !semi.test(`${p.nome} ${p.desc || ""}`)).slice(0, 6);
      const caldi = cat.filter((p) => /fritti|primi|pollo|manzo|gamberi|griglia|onabe/i.test(p.cat)).slice(0, 6);
      return { t: `${sushi.length ? `<p>Sushi con ingredienti cotti o fritti:</p>${piattiLista(sushi)}` : ""}${caldi.length ? `<p>Piatti caldi:</p>${piattiLista(caldi)}` : ""}<p class="natan-pic">Se hai dubbi su un piatto chiedi al personale.</p>`,
        b: [["menu-sito", "Vedi il menu"], ["consiglio", "Cosa mi consigli?"], ...altre] };
    }
    case "allergie": return { t: `<p>Per allergie e intolleranze avvisa sempre il personale prima di ordinare, oppure chiamaci:</p><p>${tel()}</p>`, b: altre };
    case "dove": return { t: `<p>${esc(R.indirizzo || "")}</p><p><a href="https://maps.google.com/?q=${encodeURIComponent("Yugo " + (R.indirizzo || ""))}" target="_blank" rel="noopener">Apri in Google Maps</a></p>`, b: [["chiama", "Parlare con il ristorante"], ...altre] };
    case "chiama": return { t: `<p>Chiamaci negli orari di apertura:</p><p>${tel()}</p>`, b: altre };
    default: return { t: `<p>Cosa vuoi sapere?</p>`, b: NATAN_MENU };
  }
}
function natanMostra() {
  const log = $("#natan-log");
  log.innerHTML = `<div class="natan-msg natan-bot"><p>Ciao, sono Natan! Scegli una domanda qui sotto.</p></div>` +
    natanLog.map((m) => `<div class="natan-msg ${m.io ? "natan-io" : "natan-bot"}">${m.html}</div>`).join("");
  const ult = natanBottoni || (natanLog.length ? natanLog[natanLog.length - 1].b : NATAN_MENU);
  $("#natan-sugg").innerHTML = (ult || NATAN_MENU).map(([k, l]) => `<button type="button" class="natan-chip${/^vai-|^quiz|^menu-sito/.test(k) ? " natan-chip-go" : ""}" data-k="${k}">${esc(l)}</button>`).join("");
  requestAnimationFrame(() => { const m = log.lastElementChild; if (m && natanLog.length && !natanBottoni) m.scrollIntoView({ block: "start", behavior: "smooth" }); });
}
function apriNatan() { $("#natan").hidden = false; document.documentElement.classList.add("no-scroll"); natanMostra(); }
function chiudiNatan() { $("#natan").hidden = true; document.documentElement.classList.remove("no-scroll"); }
function sceltaNatan(k, label) {
  const vai = { "vai-ordina": "ordina", "vai-prenota": "prenota", "vai-account": "account", "vai-promo": "promo", "menu-sito": "menu" }[k];
  if (vai) { chiudiNatan(); go(vai); return; }
  if (k === "quiz") { chiudiNatan(); apriConsiglio(); return; }
  if (k === "menu") { natanBottoni = NATAN_MENU; natanMostra(); return; }
  const r = natanRisposta(k); natanBottoni = null;
  natanLog.push({ io: true, html: esc(label) }, { html: r.t, b: r.b });
  natanLog = natanLog.slice(-12);
  natanMostra();
}
function avviaNatan() {
  const fab = $("#natan-fab"); if (!fab || document.body.classList.contains("embed")) return;
  fab.hidden = false;
  fab.addEventListener("click", apriNatan);
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-natan-close]")) chiudiNatan();
    const c = e.target.closest(".natan-chip[data-k]"); if (c) sceltaNatan(c.dataset.k, c.textContent);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#natan").hidden) chiudiNatan(); });
}

start();
window.yugoPartito = true;   // lo legge dominio.js: se manca, il telefono è troppo vecchio per il sito
