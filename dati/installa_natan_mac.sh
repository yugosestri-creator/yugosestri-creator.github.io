#!/bin/bash
# Natan, l'AI del Gestore di Yugo, su questo Mac. Preparato da Claude per Kevin il 23/12/2026.
# Scarica solo programmi ufficiali (Ollama, cloudflared di Cloudflare, Python) e ne controlla l'impronta.
# Non chiede password ne' codici e non cambia le impostazioni del Mac: tutto sta nella cartella NatanYugo.
# Riaprendo questo file si puo' anche spegnere, riaccendere o togliere Natan.
cd "$HOME" || exit 1
DIR="$HOME/NatanYugo"
NOME="com.yugo.natan"
AGENTE="$HOME/Library/LaunchAgents/$NOME.plist"
SITO="https://yugosestri.com/natan-mac"
STATO="$HOME/Downloads/Natan-stato.txt"
UA="Mozilla/5.0 (natan 3) natan-mac"

OLLAMA_URL="https://github.com/ollama/ollama/releases/download/v0.40.25/ollama-darwin.tgz"
OLLAMA_SHA="156f23311c9c6fe4c103f9f8dcbb9333856993d670991ab77205cfe23eadd988"
TUNNEL_URL="https://github.com/cloudflare/cloudflared/releases/download/2026.12.2/cloudflared-darwin-arm64.tgz"
TUNNEL_SHA="9a01239dc2fbdb1af4b7ea7230db612069ae2e6a2ca4466ee70e18b04b7156e3"
PYTHON_URL="https://github.com/astral-sh/python-build-standalone/releases/download/20260718/cpython-3.12.13%2B20260718-aarch64-apple-darwin-install_only_stripped.tar.gz"
PYTHON_SHA="9a1e9e06175c10efd8378b904b07fa21bd791ab3345d7cdffeb4a76c9ff55903"

riga()  { printf '  %s\n' "$1"; }
titolo(){ printf '\n  \033[1m%s\033[0m\n' "$1"; }
segna() { printf '%s  %s\n' "$(date '+%d/%m %H:%M:%S')" "$1" >> "$STATO" 2>/dev/null; }
ko()    { printf '\n  \033[1;31m✗ %s\033[0m\n\n' "$1"; segna "FERMO: $1"; printf '  Premi Invio per chiudere.'; read -r _; exit 1; }
trap 'printf "\n\n  Interrotto. Riapri «Installa Natan» quando vuoi: riprende da dove era.\n\n"; exit 130' INT

libera()  { ! lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; }
in_config() { sed -n "s/^$1=//p" "$DIR/config.txt" 2>/dev/null | head -1; }
spegni() {
  launchctl bootout "gui/$UID/$NOME" >/dev/null 2>&1
  local p; p=$(in_config PORTA)
  for _ in 1 2 3 4 5 6 7 8 9 10; do libera "${p:-18765}" && break; sleep 1; done
}
accendi() {
  launchctl enable "gui/$UID/$NOME" >/dev/null 2>&1
  launchctl bootstrap "gui/$UID" "$AGENTE" >/dev/null 2>&1 || { sleep 2; launchctl bootstrap "gui/$UID" "$AGENTE" >/dev/null 2>&1; } || launchctl load -w "$AGENTE" >/dev/null 2>&1
}

clear
printf '\n  \033[1m🤖  Natan, l'"'"'AI del Gestore di Yugo\033[0m\n'

# ---------- gia' installato: menu ----------
if [ -f "$DIR/natan_pc.py" ] && [ -f "$AGENTE" ]; then
  printf '\n  Natan è già su questo Mac. Cosa vuoi fare?\n\n'
  riga "Invio  controlla, aggiorna e riaccendi (parte da solo tra 20 secondi)"
  riga "1      spegni Natan"
  riga "2      accendi Natan"
  riga "3      togli Natan dal Mac"
  printf '\n  Scelta: '; SCELTA=""; read -r -t 20 SCELTA; printf '\n'
  case "$SCELTA" in
    1) spegni; launchctl disable "gui/$UID/$NOME" >/dev/null 2>&1; titolo "✓ Natan è spento. Resta spento finché non lo riaccendi."; exit 0 ;;
    2) spegni; accendi; titolo "✓ Natan è acceso: tra un minuto lo vedi nel Gestore."; exit 0 ;;
    3) printf '\n  Scrivi TOGLI per cancellarlo: '; read -r R
       [ "$R" = "TOGLI" ] || { titolo "Non ho toccato niente."; exit 0; }
       spegni; rm -f "$AGENTE"; rm -rf "$HOME/NatanYugo"; titolo "✓ Natan è stato tolto da questo Mac."; exit 0 ;;
  esac
else
  printf '\n  Cosa succede adesso:\n\n'
  riga "1. scarico i programmi di Natan nella cartella NatanYugo"
  riga "2. accendo Natan: da allora parte da solo insieme al Mac"
  riga "3. scarico il modello dell'AI (diversi GB: vedi la percentuale)"
  printf '\n  Tu devi solo toccare «Sì» nel Gestore, dal telefono. Niente password.\n  Per lasciar stare chiudi questa finestra; per togliere Natan riapri questo file.\n'
fi

caffeinate -i -w $$ >/dev/null 2>&1 &        # finche' la finestra lavora il Mac non si addormenta da solo

# ---------- il Mac va bene? ----------
printf 'Natan sul Mac\n' > "$STATO" 2>/dev/null
[ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = "1" ] || ko "Questo Mac non ha un processore Apple (M1 o più nuovo): Natan sarebbe troppo lento."
VERS=$(sw_vers -productVersion); [ "${VERS%%.*}" -ge 14 ] || ko "Serve macOS 14 o più nuovo (qui c'è $VERS)."
RAM=$(( $(sysctl -n hw.memsize) / 1073741824 )); LIBERI=$(df -g "$HOME" | awk 'NR==2 {print $4}')
if   [ "$RAM" -ge 32 ]; then MODELLO="gemma4:26b"; GRANDE=19
elif [ "$RAM" -ge 16 ]; then MODELLO="gemma4:12b"; GRANDE=8
else MODELLO="gemma4:e2b"; GRANDE=7; fi
segna "macOS $VERS, $(sysctl -n machdep.cpu.brand_string), $RAM GB di memoria, $LIBERI GB liberi, modello $MODELLO"
[ "$LIBERI" -ge $((GRANDE + 8)) ] || ko "Serve più spazio: ci vogliono circa $((GRANDE + 8)) GB liberi, qui ce ne sono $LIBERI."

# ---------- 1. programmi ----------
titolo "1 di 3 · Scarico i programmi (240 MB)"
mkdir -p "$DIR/pacchi" "$DIR/modelli" && chmod 700 "$DIR" || ko "Non riesco a creare la cartella NatanYugo."
riga "Va tutto da solo: tieni il Mac acceso, aperto e in carica."
printf '\n'
giusto() { [ -f "$1" ] && [ "$(shasum -a 256 "$1" | cut -d' ' -f1)" = "$2" ]; }
scarica() {   # nome, indirizzo, impronta, file
  local f="$DIR/pacchi/$4" giro
  for giro in $(seq 1 60); do
    giusto "$f" "$3" && { riga "✓ $1"; segna "scaricato $1"; return 0; }
    [ "$giro" -gt 1 ] && sleep 5
    riga "$1"; curl -fL --connect-timeout 30 --speed-limit 500 --speed-time 90 -C - --progress-bar -o "$f" "$2" && { giusto "$f" "$3" || rm -f "$f"; }
  done
  ko "Non riesco a scaricare $1. Controlla il Wi-Fi e riapri «Installa Natan»: riprende da dove era."
}
IMPRONTE="$OLLAMA_SHA $TUNNEL_SHA $PYTHON_SHA"
partono() { "$DIR/python/bin/python3" -c 'import ssl, json' 2>/dev/null && "$DIR/ollama/ollama" --version >/dev/null 2>&1 && "$DIR/cloudflared" --version >/dev/null 2>&1; }
if [ "$(cat "$DIR/versioni.txt" 2>/dev/null)" = "$IMPRONTE" ] && partono; then
  riga "✓ i programmi ci sono già"
else
scarica "Ollama (fa girare l'AI)" "$OLLAMA_URL" "$OLLAMA_SHA" ollama.tgz
scarica "Cloudflared (collega il Mac al sito)" "$TUNNEL_URL" "$TUNNEL_SHA" cloudflared.tgz
scarica "Python (fa girare Natan)" "$PYTHON_URL" "$PYTHON_SHA" python.tgz

rm -rf "$DIR/ollama" "$DIR/python"; mkdir -p "$DIR/ollama"
tar xzf "$DIR/pacchi/ollama.tgz" -C "$DIR/ollama" && tar xzf "$DIR/pacchi/cloudflared.tgz" -C "$DIR" && tar xzf "$DIR/pacchi/python.tgz" -C "$DIR" || ko "Non riesco ad aprire i programmi scaricati."
partono || ko "I programmi scaricati non partono su questo Mac. Dillo a Claude."
printf '%s' "$IMPRONTE" > "$DIR/versioni.txt"; rm -rf "$DIR/pacchi"
fi
segna "programmi pronti"
cat > "$DIR/natan_pc.py" <<'FINE_PROGRAMMA'
# Natan per il Gestore di Yugo - versione 4 (24/12/2026). Lo stesso programma gira sul PC fisso e sul Mac.
# Server locale (solo 127.0.0.1) + tunnel cloudflared + registrazione sul sito.
# Solo libreria standard di Python. Il CODICE si legge da config.txt, mai scritto qui.
# Il modello scelto (MODELLO) se manca si scarica da solo; intanto risponde la RISERVA, se c'e'.
# Sul Mac il CODICE all'inizio manca: Natan chiede al sito di collegarsi e aspetta il «Si'» dal Gestore.
import hashlib, hmac, json, os, re, socket, subprocess, sys, threading, time, uuid
import urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

_o = urllib.request.build_opener()
_o.addheaders = [("User-Agent", "Mozilla/5.0 (natan 4) natan-pc")]
urllib.request.install_opener(_o)

VERSIONE = 4
CARTELLA = os.path.dirname(os.path.abspath(__file__))
CONFIG = os.path.join(CARTELLA, "config.txt")
LOG = os.path.join(CARTELLA, "natan_pc.log")
PIDFILE = os.path.join(CARTELLA, "natan_pc.pid")
MAX_BODY = 512 * 1024          # 512 KB
DURATA_JOB = 3600              # i job vecchi si cancellano dopo un'ora
MAX_LOG = 2 * 1024 * 1024      # il registro non cresce all'infinito


def log(msg):
    riga = time.strftime("%Y-%m-%d %H:%M:%S ") + msg
    try:
        if os.path.exists(LOG) and os.path.getsize(LOG) > MAX_LOG:
            os.replace(LOG, LOG + ".vecchio")
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(riga + "\n")
    except OSError:
        pass
    try:
        print(riga, flush=True)
    except Exception:
        pass


def leggi_config():
    cfg = {"CODICE": "", "MODELLO": "qwen3:8b", "PORTA": "8765", "NUM_CTX": "8192",
           "OLLAMA_EXE": "ollama", "OLLAMA_MODELS": "", "CLOUDFLARED": "cloudflared",
           "OLLAMA_URL": "http://127.0.0.1:11434", "WORKER": "https://yugosestri.com/natan-pc",
           "PENSA": "no", "RESTA": "30m", "RISERVA": "", "SEGRETO": ""}
    if os.path.exists(CONFIG):
        with open(CONFIG, encoding="utf-8-sig") as f:
            for riga in f:
                riga = riga.strip()
                if not riga or riga.startswith("#") or "=" not in riga:
                    continue
                k, v = riga.split("=", 1)
                cfg[k.strip().upper()] = v.strip()
    return cfg


_cfg = {"quando": -1, "dati": None}


def cfg():
    """La configurazione si rilegge da sola quando cambia il file: per cambiare modello non serve riavviare."""
    try:
        quando = os.path.getmtime(CONFIG)
    except OSError:
        quando = 0
    if _cfg["dati"] is None or quando != _cfg["quando"]:
        _cfg["dati"], _cfg["quando"] = leggi_config(), quando
    return _cfg["dati"]


JOBS = {}
LOCK = threading.Lock()
TURNO = threading.Lock()       # il modello fa una cosa alla volta
STATO = {"job": None, "scalda": False}
SCARICA = {"modello": "", "perc": 0, "minuti": None, "fermo": ""}      # il modello che si sta scaricando adesso
_nomi = {"quando": 0, "nomi": []}


def modelli():
    """I modelli gia' scaricati (lo chiedo a Ollama al massimo ogni 10 secondi)"""
    if time.time() - _nomi["quando"] > 10:
        try:
            with urllib.request.urlopen(cfg()["OLLAMA_URL"] + "/api/tags", timeout=4) as r:
                _nomi["nomi"] = [m.get("name", "") for m in json.loads(r.read()).get("models") or []]
        except Exception:
            _nomi["nomi"] = []
        _nomi["quando"] = time.time()
    return _nomi["nomi"]


def presente(nome):
    return bool(nome) and (nome in modelli() or nome + ":latest" in modelli())


def attivo():
    """Il modello che risponde adesso: quello scelto o, finche' si scarica, la riserva"""
    c = cfg()
    for nome in (c["MODELLO"], c["RISERVA"]):
        if presente(nome):
            return nome
    return ""


def hotspot():
    """Sul Mac: True se internet arriva dall'hotspot di un iPhone (sono diversi GB: finirebbero i giga del telefono)"""
    if sys.platform != "darwin":
        return False
    try:
        r = subprocess.run(["/sbin/route", "-n", "get", "default"], capture_output=True, text=True, timeout=5).stdout
        return bool(re.search(r"gateway:\s*172\.20\.10\.", r))
    except Exception:
        return False


def sveglio(secondi):
    """Sul Mac: niente sospensione automatica mentre sta lavorando o scaricando"""
    if sys.platform == "darwin":
        try:
            subprocess.Popen(["/usr/bin/caffeinate", "-i", "-t", str(secondi)],
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except OSError:
            pass


def pulisci_think(testo):
    testo = re.sub(r"<think>.*?</think>", "", testo, flags=re.S)
    i = testo.find("<think>")          # blocco ancora aperto durante lo streaming
    if i != -1:
        testo = testo[:i]
    return testo.lstrip()


def esegui_job(job_id, messaggi, max_token, scalda, pensa):
    with TURNO:
        with LOCK:
            j = JOBS.get(job_id)
            if j is None:
                return
            STATO["job"], STATO["scalda"] = job_id, scalda
            j["fase"] = "legge"
        c = cfg()
        nome = attivo()
        j["modello"] = nome
        grezzo = ""
        t0 = time.time()
        sveglio(900)
        try:
            if not nome:
                raise RuntimeError("non c'e' ancora (si sta scaricando)")
            corpo = {
                "model": nome, "messages": messaggi, "stream": True, "think": bool(pensa),
                "keep_alive": c["RESTA"],
                "options": {"temperature": 0.3, "num_ctx": int(c["NUM_CTX"]), "repeat_penalty": 1.08,
                            "repeat_last_n": 256, "num_predict": 1 if scalda else max_token},
            }

            def chiama():
                req = urllib.request.Request(c["OLLAMA_URL"] + "/api/chat", data=json.dumps(corpo).encode(),
                                             headers={"Content-Type": "application/json"})
                return urllib.request.urlopen(req, timeout=1800)
            try:
                r = chiama()
            except urllib.error.HTTPError as e:
                dettaglio = e.read(300).decode("utf-8", "replace")
                if "think" in dettaglio.lower():      # questo modello non sa «pensare» (o non sa smettere)
                    corpo.pop("think", None)
                    r = chiama()
                else:
                    raise RuntimeError(dettaglio or str(e))
            with r:
                for riga in r:
                    riga = riga.strip()
                    if not riga:
                        continue
                    pezzo = json.loads(riga)
                    if pezzo.get("error"):
                        raise RuntimeError(pezzo["error"])
                    m = pezzo.get("message", {})
                    grezzo += m.get("content", "")
                    with LOCK:
                        if m.get("thinking") and not grezzo:
                            j["fase"] = "pensa"
                        elif grezzo:
                            j["fase"] = "scrive"
                        j["text"] = pulisci_think(grezzo)
                        fermo = j.get("ferma")
                    if fermo:
                        break
                    if pezzo.get("done"):
                        n, d = pezzo.get("prompt_eval_count", 0), pezzo.get("prompt_eval_duration", 0) / 1e9
                        n2, d2 = pezzo.get("eval_count", 0), pezzo.get("eval_duration", 0) / 1e9
                        log("%s %s: letti %d in %.0fs, scritti %d in %.0fs, totale %.0fs"
                            % ("scalda" if scalda else "job", nome, n, d, n2, d2, time.time() - t0))
                        break
        except Exception as e:
            log("errore job: %s" % e)
            with LOCK:
                j["error"] = "errore del modello: %s" % e
        finally:
            with LOCK:
                j["done"] = True
                j["fase"] = "fatto"
                STATO["job"], STATO["scalda"] = None, False


def pulizia_job():
    while True:
        time.sleep(300)
        limite = time.time() - DURATA_JOB
        with LOCK:
            for k in [k for k, j in JOBS.items() if j["creato"] < limite]:
                del JOBS[k]


class Gestore(BaseHTTPRequestHandler):
    server_version = "natan-pc"
    sys_version = ""
    timeout = 60

    def log_message(self, *a):
        pass

    def _rispondi(self, codice, dati=None):
        corpo = b"" if dati is None else json.dumps(dati, ensure_ascii=False).encode()
        self.send_response(codice)
        if dati is not None:
            self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(corpo)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if corpo:
            self.wfile.write(corpo)

    def _autorizzato(self):
        h = self.headers.get("Authorization", "")
        dato = h[7:].strip() if h.startswith("Bearer ") else ""
        codice = cfg()["CODICE"]
        if len(codice) < 8 or not hmac.compare_digest(dato.encode(), codice.encode()):
            time.sleep(0.5)            # chi prova codici a caso va piano
            return False
        return True

    def do_GET(self):
        percorso = self.path.split("?", 1)[0]
        if percorso == "/ping":
            nome = attivo()
            dati = {"ok": bool(nome), "vivo": True, "app": "natan-pc", "modello": nome or cfg()["MODELLO"], "v": VERSIONE,
                    "collegato": len(cfg()["CODICE"]) >= 8}
            if STATO.get("numero") and not dati["collegato"]:
                dati["numero"] = STATO["numero"]
            if SCARICA["modello"]:
                dati["scarica"] = dict(SCARICA)
            return self._rispondi(200, dati)
        if percorso == "/job":
            if not self._autorizzato():
                return self._rispondi(401, {"error": "codice non valido"})
            q = self.path.split("?", 1)[1] if "?" in self.path else ""
            params = dict(p.split("=", 1) for p in q.split("&") if "=" in p)
            with LOCK:
                j = JOBS.get(params.get("id", ""))
                if not j:
                    return self._rispondi(404, {"error": "job non trovato"})
                j["visto"] = time.time()
                return self._rispondi(200, {"text": j["text"], "done": j["done"], "error": j["error"],
                                            "fase": j["fase"], "modello": j["modello"]})
        self._rispondi(404, {"error": "non trovato"})

    def do_POST(self):
        if self.path.split("?", 1)[0] != "/consulente":
            return self._rispondi(404, {"error": "non trovato"})
        if not self._autorizzato():
            return self._rispondi(401, {"error": "codice non valido"})
        try:
            n = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            n = 0
        if n <= 0 or n > MAX_BODY:
            return self._rispondi(413, {"error": "richiesta troppo grande o vuota"})
        try:
            dati = json.loads(self.rfile.read(n).decode("utf-8"))
            sistema = str(dati.get("sistema", ""))
            testo = str(dati.get("testo", ""))
            storia = dati.get("storia") or []
            scalda = dati.get("scalda") is True
            max_token = max(64, min(4000, int(dati.get("max_token") or 1200)))
            pensa = dati["pensa"] is True if "pensa" in dati else cfg()["PENSA"].lower() in ("si", "sì", "1", "yes")
        except Exception:
            return self._rispondi(400, {"error": "JSON non valido"})
        if not testo.strip():
            return self._rispondi(400, {"error": "testo mancante"})
        messaggi = []
        if sistema:
            messaggi.append({"role": "system", "content": sistema})
        for m in storia if isinstance(storia, list) else []:
            if isinstance(m, dict) and m.get("testo"):
                ruolo = "assistant" if m.get("ruolo") == "natan" else "user"
                messaggi.append({"role": ruolo, "content": str(m["testo"])})
        messaggi.append({"role": "user", "content": testo})
        with LOCK:
            vivi = [k for k, j in JOBS.items() if not j["done"]]
            if scalda and vivi:                       # sta gia' lavorando: scaldarlo non serve
                return self._rispondi(200, {"job": vivi[0], "gia": True})
            veri = [k for k in vivi if not JOBS[k]["scalda"]]
            if veri:
                if time.time() - JOBS[veri[0]]["visto"] < 90:
                    return self._rispondi(429, {"error": "occupato, riprova tra poco"})
                JOBS[veri[0]]["ferma"] = True         # la domanda di prima e' stata abbandonata: la fermo
            job_id = uuid.uuid4().hex
            JOBS[job_id] = {"text": "", "done": False, "error": "", "creato": time.time(), "visto": time.time(),
                            "scalda": scalda, "fase": "attesa", "ferma": False, "modello": ""}
        threading.Thread(target=esegui_job, args=(job_id, messaggi, max_token, scalda, pensa), daemon=True).start()
        self._rispondi(200, {"job": job_id})


# ---------------- Ollama, tunnel e registrazione ----------------

def ollama_vivo():
    try:
        with urllib.request.urlopen(cfg()["OLLAMA_URL"] + "/api/tags", timeout=5):
            return True
    except Exception:
        return False


def assicura_ollama():
    if ollama_vivo():
        return
    c = cfg()
    log("avvio ollama serve")
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    env = dict(os.environ)
    env["OLLAMA_HOST"] = c["OLLAMA_URL"].replace("http://", "")
    env["OLLAMA_NUM_PARALLEL"] = "1"
    if c.get("OLLAMA_MODELS"):
        env["OLLAMA_MODELS"] = c["OLLAMA_MODELS"]
    try:
        subprocess.Popen([c["OLLAMA_EXE"], "serve"], stdout=subprocess.DEVNULL,
                         stderr=subprocess.DEVNULL, creationflags=flags, env=env)
    except OSError as e:
        log("non riesco ad avviare Ollama: %s" % e)
        return
    for _ in range(30):
        time.sleep(2)
        if ollama_vivo():
            return
    log("ATTENZIONE: Ollama non risponde")


def scarica(nome):
    log("scarico il modello " + nome)
    SCARICA.update(modello=nome, minuti=None, fermo="")
    parti, passi, sveglia = {}, [], 0
    try:
        req = urllib.request.Request(cfg()["OLLAMA_URL"] + "/api/pull",
                                     data=json.dumps({"model": nome, "stream": True}).encode(),
                                     headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=900) as r:
            for riga in r:
                if not riga.strip():
                    continue
                pezzo = json.loads(riga)
                if pezzo.get("error"):
                    raise RuntimeError(pezzo["error"])
                if not pezzo.get("total"):
                    continue
                parti[pezzo.get("digest", "")] = (pezzo.get("completed", 0), pezzo["total"])
                fatti, tutti, ora = sum(a for a, _ in parti.values()), sum(b for _, b in parti.values()), time.time()
                SCARICA["perc"] = max(SCARICA["perc"], min(99, int(100 * fatti / tutti)))
                if not passi or ora - passi[-1][0] >= 3:
                    passi.append((ora, fatti))
                    passi = passi[-40:]                    # la velocita' degli ultimi due minuti
                    veloce = (fatti - passi[0][1]) / max(1, ora - passi[0][0])
                    SCARICA["minuti"] = int((tutti - fatti) / veloce / 60) + 1 if veloce > 0 else None
                if ora - sveglia > 60:
                    sveglio(150)
                    sveglia = ora
                    if hotspot():
                        raise RuntimeError("adesso internet arriva dall'hotspot del telefono")
                if cfg()["MODELLO"] != nome:
                    break                                  # nel frattempo ne e' stato scelto un altro
        log("modello %s: scaricato" % nome)
    except Exception as e:
        log("scaricamento interrotto, riprovo: %s" % e)
    _nomi["quando"] = 0


def scaricatore():
    """Se il modello scelto non c'e' lo scarica da solo; se si interrompe riprende da dove era arrivato"""
    while True:
        nome = cfg()["MODELLO"]
        if nome != SCARICA["modello"]:
            SCARICA["perc"] = 0
        if ollama_vivo() and not presente(nome):
            if hotspot():
                SCARICA.update(modello=nome, minuti=None, fermo="hotspot")
                time.sleep(30)
                continue
            scarica(nome)
            if presente(nome):
                SCARICA["modello"] = ""
            else:
                time.sleep(20)
        else:
            SCARICA["modello"] = ""
            time.sleep(15)


def al_sito(dati):
    """Manda qualcosa al sito e restituisce la risposta (None = rete giu')"""
    req = urllib.request.Request(cfg()["WORKER"], data=json.dumps(dati).encode(), method="POST",
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        log("il sito dice no (%d): %s" % (e.code, e.read(200).decode("utf-8", "replace")))
        return {"no": e.code}
    except Exception as e:
        log("sito non raggiunto: %s" % e)
        return None


def nome_computer():
    if sys.platform == "darwin":
        try:
            nome = subprocess.run(["/usr/sbin/scutil", "--get", "ComputerName"], capture_output=True, text=True, timeout=5).stdout.strip()
            if nome:
                return nome[:40]
        except Exception:
            pass
    return socket.gethostname().split(".")[0][:40]


def scrivi_codice(codice):
    """Aggiunge la chiave a config.txt (leggibile solo da chi usa questo computer)"""
    with open(CONFIG, encoding="utf-8-sig") as f:
        righe = [r for r in f.read().splitlines() if not r.strip().upper().startswith("CODICE=")]
    nuovo = CONFIG + ".nuovo"
    with os.fdopen(os.open(nuovo, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
        f.write("\n".join(righe + ["CODICE=" + codice]) + "\n")
    os.replace(nuovo, CONFIG)


def collega():
    """Chiede al sito di collegarsi e aspetta il «Si'» dal Gestore: il segreto resta qui, al sito va solo la sua impronta"""
    segreto = cfg()["SEGRETO"]
    impronta, detto = hashlib.sha256(segreto.encode()).hexdigest(), False
    while True:
        r = al_sito({"ritira": segreto})
        if r and r.get("chiave"):
            scrivi_codice(str(r["chiave"]))
            log("collegato al Gestore")
            return
        if r is not None and not r.get("attesa"):
            r = al_sito({"chiedi": impronta, "nome": nome_computer()})
        if r and r.get("numero") and not detto:
            log("aspetto il «Si'» dal Gestore, numero %s" % r["numero"])
            STATO["numero"] = detto = str(r["numero"])
        time.sleep(20)


def registra(url):
    c = cfg()
    corpo = json.dumps({"url": url, "chiave": c["CODICE"], "modello": attivo() or c["MODELLO"],
                        "scarica": dict(SCARICA) if SCARICA["modello"] else None}).encode()
    req = urllib.request.Request(c["WORKER"], data=corpo, method="POST",
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            r.read(200)
            log("registrato " + url)
            return True
    except Exception as e:
        log("registrazione fallita: %s" % e)
        if getattr(e, "code", 0) == 401 and len(c["SEGRETO"]) >= 32:
            collega()                          # la chiave non vale piu': chiedo di nuovo il «Si'»
        return False


def ping(url):
    try:
        with urllib.request.urlopen(url + "/ping", timeout=15) as r:
            return json.loads(r.read()).get("app") == "natan-pc"
    except Exception:
        return False


def avvia_tunnel():
    c = cfg()
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    env = dict(os.environ)
    if sys.platform == "darwin":
        env["HOME"] = CARTELLA              # cosi' cloudflared non legge impostazioni di altri programmi
    p = subprocess.Popen([c["CLOUDFLARED"], "tunnel", "--no-autoupdate", "--protocol", "http2", "--url",
                          "http://127.0.0.1:%s" % c["PORTA"]],
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                         text=True, creationflags=flags, env=env)
    trovato = {}

    def leggi():
        for riga in p.stdout:
            m = re.search(r"https://[a-z0-9-]+\.trycloudflare\.com", riga)
            if m and "url" not in trovato:
                trovato["url"] = m.group(0)
    threading.Thread(target=leggi, daemon=True).start()
    for _ in range(60):
        if "url" in trovato or p.poll() is not None:
            break
        time.sleep(1)
    return p, trovato.get("url")


def guardiano_tunnel():
    while True:
        try:
            p, url = avvia_tunnel()
        except OSError as e:
            log("cloudflared non parte: %s" % e)
            time.sleep(60)
            continue
        if not url:
            log("tunnel senza indirizzo, riprovo")
            p.kill()
            time.sleep(15)
            continue
        log("tunnel attivo: " + url)
        time.sleep(5)
        fatto = registra(url)
        ultima_reg = time.time()
        errori = 0
        prima = SCARICA["modello"]
        ultimo_giro = time.time()
        while p.poll() is None:
            time.sleep(30)
            dormito = time.time() - ultimo_giro > 150          # il computer si era addormentato
            ultimo_giro = time.time()
            assicura_ollama()
            errori = 0 if ping(url) else errori + 1
            scarico = SCARICA["modello"]
            if errori >= (20 if scarico else 4):               # mentre scarica la rete e' piena: ho piu' pazienza
                log("tunnel muto, lo riavvio")
                break
            if not fatto or dormito or scarico != prima or time.time() - ultima_reg >= (110 if scarico else 600):
                fatto = registra(url)                          # durante lo scaricamento dico al sito a che punto sono
                ultima_reg = time.time()
                prima = scarico
        try:
            p.kill()
        except Exception:
            pass
        time.sleep(5)


def main():
    c = cfg()
    senza_codice = len(c["CODICE"]) < 8 or c["CODICE"] == "SCRIVI_QUI_IL_CODICE"
    if senza_codice and len(c["SEGRETO"]) < 32:
        log("Manca il CODICE in " + CONFIG + ": scrivilo e riavvia.")
        sys.exit(1)
    with open(PIDFILE, "w") as f:
        f.write(str(os.getpid()))
    if sys.platform == "darwin":               # in carica il Mac non si addormenta da solo finche' Natan e' acceso (lo schermo si')
        try:
            subprocess.Popen(["/usr/bin/caffeinate", "-s", "-w", str(os.getpid())], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except OSError:
            pass
    assicura_ollama()
    threading.Thread(target=pulizia_job, daemon=True).start()
    threading.Thread(target=scaricatore, daemon=True).start()
    srv = ThreadingHTTPServer(("127.0.0.1", int(c["PORTA"])), Gestore)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    log("natan %d in ascolto su 127.0.0.1:%s con %s" % (VERSIONE, c["PORTA"], c["MODELLO"]))
    if senza_codice:
        collega()                              # intanto il modello si scarica gia'
    if "--senza-tunnel" in sys.argv:
        while True:
            time.sleep(3600)
    guardiano_tunnel()


if __name__ == "__main__":
    main()
FINE_PROGRAMMA

# ---------- 2. impostazioni e accensione ----------
titolo "2 di 3 · Accendo Natan"
CHIAVE=$(in_config CODICE); SEGRETO=$(in_config SEGRETO)
spegni
[ ${#SEGRETO} -eq 64 ] || SEGRETO=$(od -An -N32 -tx1 /dev/urandom | tr -cd '0-9a-f')
PORTA=18765; while ! libera $PORTA; do PORTA=$((PORTA + 1)); done
PORTA_O=11500; while ! libera $PORTA_O; do PORTA_O=$((PORTA_O + 1)); done
( umask 077; cat > "$DIR/config.nuovo" <<FINE
# Natan sul Mac. Non dare a nessuno questo file: contiene le chiavi del Mac.
MODELLO=$MODELLO
PORTA=$PORTA
NUM_CTX=12288
RESTA=15m
OLLAMA_URL=http://127.0.0.1:$PORTA_O
OLLAMA_EXE=$DIR/ollama/ollama
OLLAMA_MODELS=$DIR/modelli
CLOUDFLARED=$DIR/cloudflared
WORKER=$SITO
SEGRETO=$SEGRETO
CODICE=$CHIAVE
FINE
) && mv -f "$DIR/config.nuovo" "$DIR/config.txt" || ko "Non riesco a scrivere le impostazioni."

mkdir -p "$HOME/Library/LaunchAgents"
cat > "$AGENTE" <<FINE
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$NOME</string>
  <key>ProgramArguments</key><array><string>$DIR/python/bin/python3</string><string>$DIR/natan_pc.py</string></array>
  <key>WorkingDirectory</key><string>$DIR</string>
  <key>EnvironmentVariables</key><dict><key>SSL_CERT_FILE</key><string>/etc/ssl/cert.pem</string><key>PATH</key><string>/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>30</integer>
  <key>ProcessType</key><string>Interactive</string>
  <key>StandardOutPath</key><string>/dev/null</string>
  <key>StandardErrorPath</key><string>$DIR/errori.log</string>
</dict></plist>
FINE
accendi
riga "✓ Natan è acceso e da adesso si accende da solo insieme al Mac"
segna "acceso"

# ---------- 3. modello e «Sì» dal telefono ----------
titolo "3 di 3 · Scarico il modello $MODELLO (circa $GRANDE GB)"
riga "Non devi scrivere niente. Puoi anche chiudere questa finestra:"
riga "continua da solo finché il Mac è acceso, aperto e in carica (non si addormenta da solo)."
printf '\n'
"$DIR/python/bin/python3" - "$DIR" "$STATO" <<'FINE_ATTESA'
import json, sys, time, urllib.request
cartella, stato = sys.argv[1], sys.argv[2]


def config():
    return dict(r.strip().split("=", 1) for r in open(cartella + "/config.txt", encoding="utf-8") if "=" in r and not r.startswith("#"))


def segna(t):
    try:
        with open(stato, "a", encoding="utf-8") as f:
            f.write(time.strftime("%d/%m %H:%M:%S  ") + t + "\n")
    except OSError:
        pass


def chiama(p, dati=None):
    c = config()
    r = urllib.request.Request("http://127.0.0.1:" + c["PORTA"] + p, data=None if dati is None else json.dumps(dati).encode(),
                               headers={"Authorization": "Bearer " + c.get("CODICE", ""), "Content-Type": "application/json"})
    with urllib.request.urlopen(r, timeout=10) as x:
        return json.loads(x.read())


t0, visto, ultimo, detto, unito = time.time(), False, 0, False, False
while True:
    try:
        d = chiama("/ping")
        visto = True
    except Exception:
        d = {}
        if not visto and time.time() - t0 > 180:
            segna("FERMO: il programma non risponde")
            print("  ✗ Natan non parte. Lascia aperta la finestra e dillo a Claude.")
            sys.exit(2)
    if d.get("numero") and not detto:
        print("\r  📱 Dal telefono: Gestore → 🤖 Natan → «Sì, collegalo» (numero %s)%s\n" % (d["numero"], " " * 10))
        segna("aspetto il Sì dal Gestore")
        detto = True
    if d.get("collegato") and not unito:
        print("\r  ✓ Mac collegato al Gestore" + " " * 40 + "\n")
        segna("collegato al Gestore")
        unito = True
    if d.get("ok") and d.get("collegato"):
        print("\r  [" + "█" * 20 + "] 100%" + " " * 45)
        break
    s = d.get("scarica") or {}
    p, m = 100 if d.get("ok") else int(s.get("perc") or 0), s.get("minuti")
    resto = " · aspetto il Wi-Fi di casa: sull'hotspot non scarico" if s.get("fermo") else " · manca solo il tuo «Sì» nel Gestore" if d.get("ok") else "" if m is None else " · mancano circa %d ore" % round(m / 60) if m >= 90 else " · manca circa 1 minuto" if m <= 1 else " · mancano circa %d minuti" % m
    sys.stdout.write("\r  [%s%s] %d%%%s        " % ("█" * (p // 5), "░" * (20 - p // 5), p, resto))
    sys.stdout.flush()
    if time.time() - ultimo > 60:
        segna("modello al %d%%%s" % (p, resto))
        ultimo = time.time()
    time.sleep(2)
segna("modello pronto: " + d.get("modello", ""))
print("\n  Lo provo…")
try:
    t = time.time()
    j = chiama("/consulente", {"testo": "Presentati a Kevin in una frase allegra, in italiano.", "max_token": 80, "pensa": False})["job"]
    x, primo = {}, None
    while time.time() - t < 300:
        x = chiama("/job?id=" + j)
        if x["text"] and primo is None:
            primo = time.time()
        if x["done"]:
            break
        time.sleep(0.3)
    fine = time.time()
    if x.get("error") or not x.get("text"):
        raise RuntimeError(x.get("error") or "nessuna risposta")
    print("\n  🤖 " + x["text"].strip().replace("\n", " "))
    segna("prova riuscita: prima parola dopo %.0f s, risposta intera in %.0f s, %d parole" % (primo - t, fine - t, len(x["text"].split())))
except Exception as e:
    segna("prova non riuscita: %s" % e)
    print("  La prova non è riuscita (%s). Natan riprova da solo." % e)
try:
    righe = [r for r in open(cartella + "/natan_pc.log", encoding="utf-8") if "://" not in r][-12:]
    segna("registro:\n" + "".join("    " + r for r in righe))
except OSError:
    pass
FINE_ATTESA
[ $? -eq 0 ] || exit 1
titolo "✅ Fatto! Natan è acceso e collegato."
riga "Apri il Gestore, scheda 🤖 Natan, e fagli una domanda."
riga "Puoi chiudere questa finestra."
printf '\n'
exit 0
