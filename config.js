/* =====================================================================
   YUGO – CONFIGURAZIONE
   Questo è l'unico file che devi modificare.
   Tutto quello che c'è scritto qui compare sul sito.
   ===================================================================== */

window.YUGO_CONFIG = {

  /* ---------- 1. INFORMAZIONI SUL RISTORANTE ---------- */
  ristorante: {
    nome: "Yugo",
    slogan: "A different All You Can Eat",
    citta: "Sestri Levante",
    indirizzo: "Corso Colombo 9, 16039 Sestri Levante (GE)",
    telefono: "0185 177 1400",
    // Dati della ditta (dalla visura): compaiono in fondo al sito, nella privacy e nelle condizioni di vendita
    ragioneSociale: "SUN YONGJIE",
    piva: "03211770304",
    rea: "GE-531189",
    pec: "sunyongjie@legalmail.it",
    emailPrivacy: "sunyongjie@legalmail.it",     // email a cui scrivere per i dati personali
    instagram: "",

    // Social: si aprono nell'app se è installata sul telefono
    social: { tiktok: "yugo.sestri", instagram: "yugosushisestri", facebook: "yugosushisestri" },
    // Dove si scrive la recensione su Google Maps: ci porta yugosestri.com/google (QR delle locandine)
    googleRecensioni: "https://search.google.com/local/writereview?placeid=ChIJg4oMDXOX1BIROSpWw_4b9eM",

    // Promozioni: compaiono solo tra "dal" e "al" (anno-mese-giorno). Togli "al" per una promo senza scadenza.
    // Esempio: { etichetta: "Weekend", titolo: "...", descrizione: "...", quando: "...", dal: "2026-11-01", al: "2026-11-30" }
    promozioni: [
      { etichetta: "Halloween", titolo: "Halloween da Yugo: fino al 20% di sconto",
        descrizione: "Per tutti il 10% di sconto. Se ci segui su Instagram o TikTok lo sconto sale al 20%.",
        quando: "Mostra alla cassa che ci segui per avere il 20%.", dal: "2026-10-21", al: "2026-11-02" }
    ],

    descrizione: [
      "Yugo è sushi experience a Sestri Levante, in Corso Colombo 9: sushi, crudi, tartare, piatti caldi e griglia, preparati al momento.",
      "Siamo aperti a pranzo e a cena, tranne il martedì. Puoi mangiare da noi, ritirare da asporto o farti portare tutto a casa.",
      "Prenota il tavolo da qui in pochi secondi: il ristorante riceve subito la tua richiesta."
    ],

    // Riquadro sotto la foto in Home
    titoloFormule: "Asporto e consegna · Menu",
    formule: [
      { nome: "F1", quando: "4 piatti a scelta + 1 bibita in lattina · niente piatti special", prezzo: 20 },
      { nome: "F2", quando: "6 piatti a scelta + 1 bibita in lattina", prezzo: 30 },
      { nome: "F3", quando: "8 piatti a scelta + 2 bibite in lattina", prezzo: 40 },
      { nome: "F4", quando: "12 piatti a scelta + 3 bibite in lattina", prezzo: 60 }
    ],
    // Regole dei menu Family negli ordini da casa (i piatti scelti costano 0, si paga il prezzo del menu)
    familyNonF1: [97, 98, 99, 118, 119, 120, 313, 314, 315, 316, 317, 318, 319, 320], // con F1 niente sashimi, carpaccio e special roll
    familyLimite: { carpaccio: [118, 119, 120], sashimi: [97, 98, 99] },             // F2 al massimo 1, F3 2, F4 3
    familyUnaVolta: [155, 156],                                                     // si ordinano una sola volta
    // Regole mostrate sotto i menu in Home (una riga ciascuna)
    regoleFormule: [
      "Special e dim sum non sono da asporto",
      "Carpaccio e sashimi: niente con F1 · 1 con F2 · 2 con F3 · 3 con F4",
      "Piatti 155 e 156: una sola volta",
      "Consegna 12:30–15:00 e 19:30–22:45 · ordine minimo € 20",
      "Costo consegna: € 1 fino a 2,5 km · € 2,50 fino a 4 km · € 3,50 fino a 8 km · € 5 fino a 12,5 km",
      "Ordini: fino a 5 giorni in anticipo · Prenotazioni: fino a 3 mesi in anticipo"
    ],

    orari: [
      { giorno: "Lunedì",    ore: "12:00 – 15:00 · 19:00 – 23:00" },
      { giorno: "Martedì",   ore: "Chiuso" },
      { giorno: "Mercoledì", ore: "12:00 – 15:00 · 19:00 – 23:00" },
      { giorno: "Giovedì",   ore: "12:00 – 15:00 · 19:00 – 23:00" },
      { giorno: "Venerdì",   ore: "12:00 – 15:00 · 19:00 – 23:00" },
      { giorno: "Sabato",    ore: "12:00 – 15:00 · 19:00 – 23:00" },
      { giorno: "Domenica",  ore: "12:00 – 15:00 · 19:00 – 23:00" }
    ],

    // Orari prenotabili ("a" = ultimo orario di arrivo accettato)
    servizi: [
      { nome: "Pranzo", da: "12:00", a: "14:30" },
      { nome: "Cena",   da: "19:00", a: "22:30" }
    ],
    giorniChiusi: [2], // 0 = domenica … 2 = martedì
    // Eccezioni di una sola volta (aaaa-mm-gg). Cambiale anche in telegram-worker.js (APERTI_EXTRA / CHIUSI_EXTRA).
    apertiExtra: ["2026-12-08", "2026-12-22", "2026-12-29"],   // martedì 8, 22 e 29 dicembre aperti
    chiusiExtra: ["2026-12-09", "2026-12-28"],   // mercoledì 9 e lunedì 28 dicembre chiusi
    // Avvisi rossi in home: ognuno si vede fino a "fino" compreso (con "dal" parte da quel giorno). Uno solo: { … }, più di uno: [ { … }, { … } ]
    avvisoRosso: [
      { fino: "2026-12-28", titolo: "Orari delle feste", testo: "Lunedì 28 dicembre siamo CHIUSI. Martedì 29 dicembre siamo APERTI." },
      { fino: "2027-01-01", titolo: "Capodanno", testo: "Giovedì 31 dicembre e venerdì 1 gennaio siamo APERTI. La sera niente consegne: solo ritiro e tavoli." }
    ],
    temaFeste: true,   // solo nella Home: dall'8 al 26 dicembre lucine e qualche fiocco, dal 27 dicembre al 6 gennaio lucine e fuochi. false = sempre normale
    maxPersone: 12,
    giorniPrenotabili: 92,   // si prenota da oggi fino a 3 mesi dopo

    notaMenuCasa: "Prezzi del menu da asporto e consegna.",
    notaMenuRistorante: "Prezzi alla carta. Coperto € 2,00.",
    // Menu da tavolo: quando c'è, mettilo qui con la stessa forma di "menu". Finché è vuoto si usa "menu".
    // Ordini da casa dal sito: arrivano su Telegram. Il cliente paga alla consegna o al ritiro.
    /* Carta fedeltà (dal 23/12/2026): 1 timbro per ogni ordine dal sito con almeno "minimo" € di piatti.
       A "bibitaA" timbri una bibita in omaggio nell'ordine dopo; a "timbri" timbri "sconto" € in meno su un ordine da almeno "scontoMin" €, poi si ricomincia.
       I timbri li conta il server (telegram-worker.js): per cambiare le regole basta cambiare questi numeri. */
    carta: { minimo: 20, timbri: 6, bibitaA: 3, sconto: 10, scontoMin: 30, bibite: ["Coca-Cola", "Fanta", "Sprite", "Estathè", "Acqua naturale", "Acqua frizzante"] },
    ordini: {
      // Consegne a domicilio: metti true per sospenderle
      consegnaSospesa: false,
      // Giorni singoli senza consegne (solo ritiro). Mettere la stessa data anche in telegram-worker.js → CONSEGNA_SOSPESA_GIORNI
      consegnaSospesaGiorni: ["2026-12-17"],
      // Giorni con le consegne SOLO a pranzo: la sera restano ritiro e tavoli (lo legge anche il server)
      consegnaSoloPranzo: ["2026-12-31", "2027-01-01"],
      fasceConsegna: [["12:30", "15:00"], ["19:30", "22:45"]], // orari di consegna a domicilio
      // Avviso "consegne di nuovo attive" (con l'omino che smonta il cantiere) visibile fino a questo giorno compreso
      consegnaRiapertaFino: "2026-11-09",
      justEat: "https://www.justeat.it/restaurants-yugo-sushi-experience-sestri-levante/menu",
      minimo: 20,              // ordine minimo per la consegna (€)
      anticipo: 30,            // minuti minimi tra ordine e consegna/ritiro
      giorniAvanti: 5,         // si può ordinare per oggi o per i prossimi 5 giorni
      fasce: [["12:00", "14:30"], ["19:00", "22:00"]], // dopo le 14:30 e dopo le 22:00 niente ordini
      // Consegna a domicilio: il costo dipende dalla distanza in auto dal ristorante (km).
      // "fino": fino a quanti km vale la fascia. "noOre": orari in cui quella fascia NON consegna (ore di punta).
      // Se cambi i nomi o i prezzi, cambiali anche in telegram-worker.js (ZONE).
      zone: [
        { nome: "Fino a 2,5 km", info: "fino all'autostrada", fino: 2.5, costo: 1 },
        { nome: "Da 2,5 a 4 km", fino: 4, costo: 2.5 },
        { nome: "Da 4 a 8 km", fino: 8, costo: 3.5 },
        { nome: "Da 8 a 12,5 km", fino: 12.5, costo: 5 }
      ],
      maxKm: 12.5,
      // Oltre questi km niente consegne in queste ore (ora più piena: andata e ritorno = 1 ora). Uguale in telegram-worker.js → LONTANO_*
      lontano: { oltreKm: 6, noOre: [["19:00", "21:00"]] },
      // Vie che sulla mappa gratuita non ci sono: aggiungile qui (nome, paese e posizione del paese o della via)
      vieExtra: [
        { via: "Via Arturo Rossi", paese: "Castiglione Chiavarese", lat: 44.27409, lon: 9.51468 }
      ],               // oltre 15 km in auto dal ristorante non consegniamo
      // Se la via non è sulla mappa, il costo si prende dal paese (scritto nell'indirizzo o scelto dal cliente).
      // fascia: 0 = fino a 2,5 km · 1 = da 2,5 a 4 km · 2 = da 4 a 8 km · 3 = oltre 8 km. "anche": altri modi di scriverlo.
      paesi: [
        { nome: "Sestri Levante", fascia: 0, anche: ["sestri"] },
        { nome: "Riva Trigoso", fascia: 1, anche: ["riva", "trigoso"] },
        { nome: "Cavi di Lavagna", fascia: 1, anche: ["cavi"] },
        { nome: "Casarza Ligure", fascia: 2, anche: ["casarza"] },
        { nome: "Lavagna", fascia: 2 },
        { nome: "Loto", fascia: 2 },
        { nome: "Libiola", fascia: 2 },
        { nome: "Chiavari", fascia: 3 },
        { nome: "Massasco", fascia: 3 },
        { nome: "Bargone", fascia: 3 },
        { nome: "Moneglia", fascia: 3 },
        { nome: "Castiglione Chiavarese", fascia: 3, anche: ["castiglione"] },
        { nome: "Cogorno", fascia: 3, anche: ["san salvatore"] },
        { nome: "Carasco", fascia: 3 }
      ],
      // Il costo della consegna lo conferma il ristorante dopo l'ordine (guardando i km su Google Maps)
      posizione: { lat: 44.2723644, lon: 9.3963255 }
    },
    allYouCanEat: {
      titolo: "All You Can Eat",
      quando: "A cena · tranne il martedì",
      prezzo: 26.9,
      bambini: 13.9,         // sotto i 130 cm
      righe: ["Bambini sotto i 130 cm € 13,90", "Esclusi coperto (€ 2,00), bevande, dolci e caffè"]
    },
    // Pranzo e cena al ristorante: dalle 00:00 alle 16:00 il sito mostra il menu del pranzo,
    // dalle 16:01 alle 23:59 quello della cena (ora italiana).
    cambioMenu: "16:00",
    allYouCanEatPranzo: {
      titolo: "All You Can Eat",
      quando: "A pranzo · tranne il martedì",
      prezzo: 15.9,          // lunedì–venerdì
      bambini: 8,            // sotto i 130 cm (nel weekend € 9)
      prezzoWeekend: 16.9,   // sabato, domenica e festivi
      righe: [
        "Lunedì–venerdì € 15,90 · sabato, domenica e festivi € 16,90",
        "Bambini sotto i 130 cm € 8,00 · nel weekend € 9,00",
        "Esclusi coperto (€ 2,00), bevande, dolci e caffè",
        "Tataki e sashimi: uno a scelta tra i cinque piatti",
        "Per evitare sprechi: cibo avanzato con supplemento di € 5–10"
      ]
    },
    // Menu pranzo (PDF del 12 dicembre 2026) = menu cena senza questi piatti
    nonAPranzo: [30, 37, 40, 41, 61, 62, 63, 81, 83, 84, 85, 104, 105, 106, 107, 108, 113, 114, 115, 118, 119, 120, 177, 178, 179, 180, 301, 302, 303, 304, 305, 306, 307, 308, 309, 310, 311, 312, 313, 314, 315, 316, 317, 318, 319, 320],
    // A pranzo questi piatti si ordinano una volta a persona
    max1Pranzo: [17, 18, 19, 20, 96, 97, 98, 99, 112, 116, 117, 164],
    // Menu del pranzo sfogliabile (solo al ristorante). Il QR stampato punta a questo file: non cambiargli nome.
    menuPdfPranzo: "pranzo.pdf",
    notaMenuPranzo: "Menu del pranzo. Dalle 16:00 trovi il menu della cena. Coperto € 2,00.",
    notaMenuCena: "Menu della cena, prezzi alla carta. Coperto € 2,00.",
    // Menu del ristorante (foto del 24 ottobre 2026): prezzi alla carta
    /* Piatti con l'asterisco: possono avere ingredienti surgelati all'origine (menu stampato e ingredienti). Va scritto per legge:
       se un ingrediente cambia, aggiorna i numeri qui. */
    surgelati: [
      1, 2, 3, 5, 6, 7, 9, 10, 12, 13, 14, 15, 16, 17, 18, 19, 20, 23, 25, 26, 27, 29, 36, 42, 46, 47, 48, 49, 52, 53, 57, 60, 64, 67, 68, 69, 74, 76,
      79, 80, 84, 85, 92, 100, 101, 102, 103, 116, 117, 122, 123, 125, 128, 130, 131, 133, 136, 139, 144, 145, 146, 147, 148, 149, 150, 151, 152, 153,
      154, 155, 156, 157, 158, 159, 160, 161, 165, 166, 168, 169, 173, 306, 308, 310, 311, 312, 313, 315, 316, 317, 318
    ],
    /* Allergeni di ogni piatto (Reg. UE 1169/2011). Se cambia una ricetta, cambiali qui. */
    allergeniNomi: { 1: "Glutine", 2: "Crostacei", 3: "Uova", 4: "Pesce", 5: "Arachidi", 6: "Soia", 7: "Latte", 8: "Frutta a guscio", 9: "Sedano", 10: "Senape", 11: "Sesamo", 12: "Solfiti", 13: "Lupini", 14: "Molluschi" },
    allergeni: {
      1:[1], 2:[1,2], 3:[1], 4:[1,2], 5:[11], 6:[1,2,6,11], 7:[2,3], 8:[4], 9:[1,7], 10:[6], 11:[1,2,3], 12:[1,7], 13:[1,2,6,11,14], 14:[1,6,14], 
      15:[1,6,14], 16:[1,6,14], 17:[1,6,7,11], 18:[1,6,7,11,14], 19:[1,11], 20:[1,2,4,6,7,11,12], 21:[1,2,6], 22:[1,6], 23:[1,3], 24:[1,2,6,14], 
      25:[1,2], 26:[1,2], 27:[1], 28:[1], 29:[1,14], 30:[1,6], 31:[1,4], 32:[1], 33:[4], 34:[4], 35:[4], 36:[2], 37:[4,7,8], 38:[], 39:[1,4,6,7], 
      40:[1,3,4,6,7,8], 41:[1,3,4,6,7,8], 42:[2,4], 43:[], 44:[4,7], 45:[4], 46:[2], 47:[1,4,6,7], 48:[1,3,4,6,7,8], 49:[1,4,6,7], 50:[1,3,4,6,7,8], 
      51:[1,3,4,6,7,8], 52:[2,11], 53:[1,2,3,4,11], 54:[4,11], 55:[4,11], 56:[7,11], 57:[1,6,7,11], 58:[3,4,11], 59:[3,4,11], 60:[1,2,3,6,11], 
      61:[1,4,6,7], 62:[1,6,7], 63:[1,2,6,7], 64:[1,4,6,7,11], 65:[4,7,11], 66:[4,7,11], 67:[1,2,3,4,11], 68:[1,2,3,4,6,11], 69:[1,2,4,7], 70:[1,3,6], 
      71:[1,2,3,4,6,11], 72:[4,6,7,11], 73:[7,11], 74:[1,2,3,4,11], 75:[1,4,6,8,11], 76:[1,2,3,4,6,11], 77:[3,4], 78:[3,4], 79:[1,2,6,7], 80:[1,2,3,4], 
      81:[2,4,7,8], 82:[4,7], 83:[4], 84:[1,2,4,6,7,8], 85:[1,2,4,6,7], 86:[4], 87:[7], 88:[4], 89:[7], 90:[1,2,3,4], 91:[3,4,11], 92:[1,2,3,6], 
      93:[3,4,11], 94:[4], 95:[1,4,6,11], 96:[1,4,6,11], 97:[4], 98:[4], 99:[4], 100:[1,4,6,7,8], 101:[1,4,6,7,8], 102:[1,4,6], 103:[1,2,6], 
      104:[1,4,6], 105:[1,2,6], 106:[1,4,6], 107:[1,6], 108:[1,4,6], 109:[1,4,6], 110:[1,4,6], 111:[1,7,8], 112:[1,4,6,11], 113:[1,4,6,10,11], 114:[4], 
      115:[4], 116:[1,2,3,4,6,11], 117:[1,4,6,11], 118:[1,4,6,11], 119:[1,4,6,11], 120:[1,4,6,11], 121:[11], 122:[1,3], 123:[2,3], 124:[3], 
      125:[1,2,3,6], 126:[1,3], 127:[1,3], 128:[1,2,3,4,14], 129:[1,3,4,5,8,11], 130:[1,2,3,5,8,11], 131:[1,2,3,4,5,8,11,14], 132:[1,2,3,5,8], 
      133:[1,2,3,5,8,11], 134:[1,2,3,4,5,8,11,14], 135:[1,3,6], 136:[1,2,6], 137:[1,2,4,6,14], 138:[1,3], 139:[1,2,3,6], 140:[1,2,3,4,6,14], 
      141:[1,3,6], 142:[1,2,3,6], 143:[1,3,6], 144:[1,6,8], 145:[1,6], 146:[1,6], 147:[1,6], 148:[1,6], 149:[1,6], 150:[1,6], 151:[1,6], 152:[1,6], 
      153:[1,6], 154:[1,6], 155:[1,2,6], 156:[1,2,6], 157:[1,2,6], 158:[1,2,6], 159:[1,2,6], 160:[1,2,6], 161:[1,2,6], 162:[1,4,6], 163:[1,6,14], 
      164:[1,4,6], 165:[1,2,6], 166:[1,2,4,6], 167:[1,6], 168:[1,2,6], 169:[1,6,14], 170:[1,6], 171:[1,4,6], 172:[], 173:[1], 174:[], 175:[6], 176:[], 
      177:[1,6], 178:[1,2,6], 179:[1,6,14], 180:[1,2,6], 301:[1,2,4,14], 302:[1,2,4,14], 303:[2,4,8,14], 304:[1,4,8,11], 305:[4,7], 306:[4,7,8], 
      307:[2,4], 308:[1,2,4,6,10,11], 309:[4,11], 310:[1,4,6,7], 311:[2,4,7], 312:[2,4,7], 313:[1,2,3,4,7,8,11], 314:[1,3,4,6,7,8,11], 
      315:[1,2,3,4,11], 316:[1,2,4,6,7,11], 317:[1,2,3,4,6,11], 318:[1,2,4,6,7], 319:[2,4,7], 320:[1,4,6,7]
    },
    menuRistorante: [
      { categoria: "Antipasti", piatti: [
        { n: 1, nome: "Involtini primavera", prezzo: 2.5 },
        { n: 2, nome: "Involtini di gamberi", prezzo: 3 },
        { n: 3, nome: "Involtini con pollo vietnamita", prezzo: 3.5 },
        { n: 4, nome: "Nuvole di gamberi", prezzo: 2 },
        { n: 5, nome: "Gomma wakame", desc: "Insalata di alghe piccante", prezzo: 5 },
        { n: 6, nome: "Insalata con gamberi", desc: "Insalata mista con gamberi* e salsa sesamo", prezzo: 7 },
        { n: 7, nome: "Gamberi in salsa rosa", prezzo: 9 },
        { n: 8, nome: "Salmone marinato", prezzo: 9 },
        { n: 9, nome: "Pane cinese al vapore", desc: "Panini cinesi al vapore", prezzo: 3 },
        { n: 10, nome: "Edamame", desc: "Fagioli di soia", prezzo: 5 },
        { n: 11, nome: "Rock shrimps", desc: "Bocconcini di gamberi in tempura e salsa spicy maionese", prezzo: 8 },
        { n: 12, nome: "Pane dolce", desc: "Panino dolce al vapore", prezzo: 4 }
      ]},
      { categoria: "Dim sum · 3 pz", piatti: [
        { n: 13, nome: "Ravioli con carne e gamberi", desc: "Ravioli ripieni di carne e gamberi", prezzo: 6 },
        { n: 14, nome: "Ravioli con carne", desc: "Ravioli ripieni di carne", prezzo: 5 },
        { n: 15, nome: "Ravioli con verdure", desc: "Ravioli ripieni di verdure", prezzo: 5 },
        { n: 16, nome: "Ravioli alla griglia", desc: "Ravioli alla griglia ripieni di carne", prezzo: 5.5 },
        { n: 17, nome: "Dim sum manzo", desc: "Ravioli al vapore con sfoglia di barbabietola ripieni di manzo", prezzo: 7 },
        { n: 18, nome: "Dim sum calamaro", desc: "Ravioli al vapore con sfoglia al nero di seppia ripieni di calamaro", prezzo: 7 },
        { n: 19, nome: "Dim sum vegetariani", desc: "Ravioli al vapore con sfoglia di spinaci ripieni di verdure", prezzo: 7 },
        { n: 20, nome: "Dim sum di gamberi*", desc: "Ravioli al vapore ripieni di gamberi e merluzzo", prezzo: 7 }
      ]},
      { categoria: "Zuppe", piatti: [
        { n: 21, nome: "Zuppa di miso", desc: "Tofu, alghe, erba cipollina", prezzo: 4 },
        { n: 22, nome: "Zuppa pechinese", desc: "Tofu, alghe, funghi cinesi, pollo, bambù", prezzo: 4 },
        { n: 23, nome: "Zuppa pollo e mais*", desc: "Pollo*, mais e uova", prezzo: 4 },
        { n: 24, nome: "Zuppa con misto di mare", desc: "Zuppa di miso, misto di mare, cipollini", prezzo: 5 }
      ]},
      { categoria: "Fritti", piatti: [
        { n: 25, nome: "Chele di granchio", prezzo: 5 },
        { n: 26, nome: "Ebi tempura", prezzo: 12 },
        { n: 27, nome: "Pollo fritto", prezzo: 8 },
        { n: 28, nome: "Cotoletta di suino fritto", prezzo: 8 },
        { n: 29, nome: "Totani fritti", prezzo: 8 },
        { n: 30, nome: "Tofu fritto", prezzo: 8 },
        { n: 31, nome: "Tempura di salmone", desc: "Salmone fritto in tempura", prezzo: 10 },
        { n: 32, nome: "Verdure fritte", desc: "Zucchini, carota, cipolla, melanzane, peperoni", prezzo: 8 }
      ]},
      { categoria: "Nighiri · 2 pz", piatti: [
        { n: 33, nome: "Salmone", desc: "Bocconcino di riso con salmone", prezzo: 3 },
        { n: 34, nome: "Tonno", desc: "Bocconcino di riso con tonno", prezzo: 4 },
        { n: 35, nome: "Branzino", desc: "Bocconcino di riso con branzino", prezzo: 4 },
        { n: 36, nome: "Gambero cotto", desc: "Bocconcino di riso con gambero cotto", prezzo: 4 },
        { n: 37, nome: "Salmon flambé", desc: "Salmone scottato, crema al latte e granella di pistacchio", prezzo: 5 },
        { n: 38, nome: "Avocado", desc: "Bocconcino di riso con avocado", prezzo: 4 },
        { n: 39, nome: "Salmone scottato", desc: "Salmone scottato, philadelphia e salsa teriyaki", prezzo: 5 },
        { n: 40, nome: "Maguro special", desc: "Tonno scottato con salsa spicy cheese, salsa teriyaki e pistacchio", prezzo: 5 },
        { n: 41, nome: "Sake special", desc: "Salmone scottato con salsa spicy cheese, salsa teriyaki e pistacchio", prezzo: 5 },
        { n: 42, nome: "Nigiri misto", desc: "2 salmone, 1 tonno, 1 gambero* cotto, 1 branzino", prezzo: 10 }
      ]},
      { categoria: "Hossomaki · 6 pz", piatti: [
        { n: 43, nome: "Hosso avocado", desc: "Rotolino di riso avvolto da alga nori ripieno di avocado", prezzo: 5 },
        { n: 44, nome: "Hosso tekka", desc: "Rotolino di riso avvolto da alga nori ripieno di tonno", prezzo: 6 },
        { n: 45, nome: "Hosso sake", desc: "Rotolino di riso avvolto da alga nori ripieno di salmone", prezzo: 6 },
        { n: 46, nome: "Hosso ebi", desc: "Rotolino di riso avvolto da alga nori ripieno di gambero* cotto", prezzo: 6 },
        { n: 47, nome: "Hosso fritto", desc: "Alga nori in crosta, ripieno di salmone, guarnito con philadelphia, salsa teriyaki e pasta kataifi*", prezzo: 8 }
      ]},
      { categoria: "Hakozushi · 4 pz", piatti: [
        { n: 48, nome: "Black sake", desc: "Tortino di riso venere alla barbabietola con salmone piccante, philadelphia, pistacchio e salsa teriyaki", prezzo: 8 },
        { n: 49, nome: "Sake cotto", desc: "Tortino di riso bianco con salmone cotto, philadelphia, pasta kataifi* e salsa teriyaki", prezzo: 8 },
        { n: 50, nome: "Maguro", desc: "Tortino di riso bianco con tonno piccante, philadelphia, mandorle e salsa teriyaki", prezzo: 8 },
        { n: 51, nome: "Sake spicy", desc: "Tortino di riso bianco con salmone piccante, philadelphia, mandorle e salsa teriyaki", prezzo: 8 }
      ]},
      { categoria: "Uramaki · 4 pz", piatti: [
        { n: 52, nome: "Ebi maki", desc: "Ripieno di gambero* cotto, avocado e semi di sesamo", prezzo: 8 },
        { n: 53, nome: "California", desc: "Ripieno di granchio surimi*, avocado, maionese e semi di sesamo", prezzo: 8 },
        { n: 54, nome: "Tonno avocado", desc: "Ripieno di tonno e avocado, semi di sesamo", prezzo: 9 },
        { n: 55, nome: "Salmone avocado", desc: "Ripieno di salmone, avocado e semi di sesamo", prezzo: 8 },
        { n: 56, nome: "Vegetarian roll", desc: "Ripieno di avocado, lattuga, philadelphia e semi di sesamo", prezzo: 7 },
        { n: 57, nome: "Vegetarian plus", desc: "Avvolto con alghe nori, ripieno di zucchini grigliati, avocado, philadelphia, lattuga, salsa teriyaki, pasta kataifi* e semi di sesamo", prezzo: 8 },
        { n: 58, nome: "Spicy salmone", desc: "Ripieno di salmone tartare, salsa spicy maio e semi di sesamo", prezzo: 9 },
        { n: 59, nome: "Spicy tuna", desc: "Ripieno di tonno tartare, salsa spicy maio e semi di sesamo", prezzo: 9 },
        { n: 60, nome: "Ebiten", desc: "Ripieno di gambero* fritto, maionese, salsa teriyaki, pasta kataifi* croccante e semi di sesamo", prezzo: 9 },
        { n: 61, nome: "Crispy salmone e mango", desc: "Tempura di salmone, mango, philadelphia, salsa mango e teriyaki", prezzo: 10 },
        { n: 62, nome: "Tori e mango", desc: "Tempura di pollo, mango, philadelphia, salsa mango e teriyaki", prezzo: 10 },
        { n: 63, nome: "Ebiten e mango", desc: "Tempura di gamberi, mango, philadelphia, salsa mango e teriyaki", prezzo: 10 },
        { n: 64, nome: "Miura maki", desc: "Ripieno di salmone grigliato, lattuga, philadelphia, salsa teriyaki, pasta kataifi* e semi di sesamo", prezzo: 8 },
        { n: 65, nome: "Philadelphia salmon", desc: "Ripieno di salmone, philadelphia, avocado e semi di sesamo", prezzo: 8 },
        { n: 66, nome: "Tartare roll", desc: "Ripieno di tartare di salmone, philadelphia, semi di sesamo", prezzo: 9 },
        { n: 67, nome: "Rainbow", desc: "Ripieno di granchio* surimi, maionese, all'esterno gambero* cotto, branzino, tonno, salmone, avocado e semi di sesamo", prezzo: 10 },
        { n: 68, nome: "Tiger roll", desc: "Ripieno di gambero* fritto, all'esterno salmone, branzino, tobiko*, maionese, salsa teriyaki, pasta kataifi* e semi di sesamo", prezzo: 10 },
        { n: 69, nome: "Uramaki fritto", desc: "Ripieno di avocado, surimi, philadelphia, pasta kataifi", prezzo: 10 },
        { n: 70, nome: "Uramaki tori", desc: "Ripieno di pollo fritto, maionese, teriyaki, kataifi", prezzo: 10 },
        { n: 71, nome: "Crispy salmone roll", desc: "Ripieno di surimi, fibra di carne, maionese, avocado, sesamo", prezzo: 10 }
      ]},
      { categoria: "Black roll · 4 pz", piatti: [
        { n: 72, nome: "Black salmon", desc: "Riso venere con alghe nori, ripieno di philadelphia, salmone, avocado e semi di sesamo", prezzo: 8 },
        { n: 73, nome: "Black vegetarian", desc: "Riso venere con alghe nori, ripieno di avocado, lattuga, philadelphia e semi di sesamo", prezzo: 7 },
        { n: 74, nome: "Black rainbow", desc: "Ripieno di granchio surimi, all'esterno gambero cotto, branzino, tonno, salmone, avocado, maionese e semi di sesamo", prezzo: 10 },
        { n: 75, nome: "Black salmon plus", desc: "Ripieno di salmone, avocado, all'esterno salmone e mandorle, salsa teriyaki e semi di sesamo", prezzo: 10 },
        { n: 76, nome: "Black ebiten", desc: "Ripieno di gambero* fritto, maionese, all'esterno salmone scottato, salsa teriyaki, pasta kataifi* e semi di sesamo", prezzo: 8 }
      ]},
      { categoria: "Gunkan · 2 pz", piatti: [
        { n: 77, nome: "Spicy salmone", desc: "Bocconcino di riso avvolto da alga nori, guarnito con tartare di salmone e spicy mayo", prezzo: 5 },
        { n: 78, nome: "Spicy tuna", desc: "Bocconcino di riso avvolto da alga nori, guarnito con tartare di tonno e spicy mayo", prezzo: 5 },
        { n: 79, nome: "Zucchini ebi", desc: "Riso avvolto da zucchine cotte, guarnito con philadelphia, gambero fritto, salsa teriyaki e pasta kataifi*", prezzo: 5 },
        { n: 80, nome: "Crab", desc: "Riso avvolto da zucchine cotte, guarnito con surimi di granchio condito con maionese", prezzo: 5 },
        { n: 81, nome: "Salmon flambé", desc: "Riso avvolto da salmone scottato, guarnito con crema al latte e granella di pistacchio", prezzo: 6 },
        { n: 82, nome: "Salmone philadelphia", desc: "Bocconcino di riso avvolto da salmone, guarnito con philadelphia", prezzo: 5 },
        { n: 83, nome: "Salmone out", desc: "Bocconcino di riso avvolto da salmone, guarnito con tartare di salmone", prezzo: 5 },
        { n: 84, nome: "Sake longe salmone", desc: "Gambero* fritto avvolto con carpaccio di salmone scottato, philadelphia, pistacchio e salsa teriyaki lemon", prezzo: 6 },
        { n: 85, nome: "Ebi longe roll", desc: "Gambero* fritto e avocado avvolti da carpaccio di salmone scottato, guarniti con philadelphia, pasta kataifi* e salsa teriyaki", prezzo: 6 }
      ]},
      { categoria: "Gunkan nido · 2 pz", piatti: [
        { n: 86, nome: "Nido sake", desc: "Bocconcini di riso bianco con salmone piccante", prezzo: 5 },
        { n: 87, nome: "Nido white", desc: "Bocconcini di riso bianco con philadelphia", prezzo: 5 },
        { n: 88, nome: "Black nido sake", desc: "Bocconcini di riso venere con salmone piccante", prezzo: 5 },
        { n: 89, nome: "Nido black", desc: "Bocconcini di riso venere con philadelphia", prezzo: 5 }
      ]},
      { categoria: "Temaki · 1 pz", piatti: [
        { n: 90, nome: "Temaki California", desc: "Cornetto di alga nori ripieno di riso, avocado, surimi di granchio conditi con maionese", prezzo: 5 },
        { n: 91, nome: "Temaki spicy tuna", desc: "Cornetto di alga nori ripieno di riso, tonno, spicy maio e sesamo", prezzo: 6 },
        { n: 92, nome: "Temaki ebiten", desc: "Cornetto di alga nori ripieno di riso, gambero* fritto, maionese, salsa teriyaki, pasta kataifi", prezzo: 5 },
        { n: 93, nome: "Temaki spicy salmon", desc: "Cornetto di alga nori ripieno di riso, salmone, spicy maio e sesamo", prezzo: 6 },
        { n: 94, nome: "Temaki salmon", desc: "Cornetto di alga nori ripieno di riso, salmone, avocado", prezzo: 5 }
      ]},
      { categoria: "Tataki e sashimi", piatti: [
        { n: 95, nome: "Salmone tataki", desc: "Fette di salmone scottato guarnito con salsa teriyaki e semi di sesamo", prezzo: 13 },
        { n: 96, nome: "Tonno tataki", desc: "Fette di tonno scottato guarnito con salsa teriyaki e semi di sesamo", prezzo: 14 },
        { n: 97, nome: "Sashimi salmone", desc: "Fette di salmone crudo", prezzo: 12 },
        { n: 98, nome: "Sashimi tuna", desc: "Fette di tonno crudo", prezzo: 13 },
        { n: 99, nome: "Sashimi misto", desc: "Fette miste di salmone, tonno, branzino", prezzo: 13 }
      ]},
      { categoria: "Stuzzichini sfiziosi", piatti: [
        { n: 100, nome: "Tacos sake", desc: "Pasta sfoglia* croccante ripiena di salmone piccante, philadelphia, avocado, mandorle e salsa teriyaki", prezzo: 6 },
        { n: 101, nome: "Tacos salmone cotto", desc: "Pasta sfoglia* croccante ripiena di salmone cotto, avocado, philadelphia, mandorle e salsa teriyaki", prezzo: 6 },
        { n: 102, nome: "Takito salmon", desc: "Biscotto croccante con tartare di salmone, guarnito con guacamole, pasta kataifi* e teriyaki lemon", prezzo: 6 },
        { n: 103, nome: "Takito ebi", desc: "Biscotto croccante con gambero* fritto, guarnito con guacamole e salsa teriyaki", prezzo: 6 },
        { n: 104, nome: "Yamato miura", desc: "Tofu inari, salmone cotto, teriyaki", prezzo: 5 },
        { n: 105, nome: "Yamato ebiten", desc: "Tofu inari, riso, tempura di gamberi, teriyaki, kataifi", prezzo: 5 },
        { n: 106, nome: "Yamato maguro", desc: "Tofu inari, riso, tonno, salsa spicy", prezzo: 6 },
        { n: 107, nome: "Yamato fly", desc: "Tofu inari, riso, fibre di carne, salsa teriyaki", prezzo: 6 },
        { n: 108, nome: "Yamato sake", desc: "Tofu inari, riso, salmone, salsa spicy", prezzo: 5 },
        { n: 109, nome: "Millefoglie sake", desc: "Salmone, tofu, alghe, cipolla", prezzo: 5 },
        { n: 110, nome: "Millefoglie maguro", desc: "Tonno, tofu, alghe, cipolla", prezzo: 6 },
        { n: 111, nome: "Millefoglie philadelphia", desc: "Philadelphia, pistacchio", prezzo: 4 }
      ]},
      { categoria: "Tartare", piatti: [
        { n: 112, nome: "Salmon tartare", desc: "Tartare di salmone con salsa dello chef", prezzo: 9 },
        { n: 113, nome: "Tuna tartare", desc: "Tartare di tonno con salsa wasabi shoyu", prezzo: 10 },
        { n: 114, nome: "Mojito salmon", desc: "Cubetti di salmone con gelatina e salsa al mojito, guarnito con scorza di lime", prezzo: 11 },
        { n: 115, nome: "Pinacolada tuna", desc: "Cubetti di tonno e ananas fresco con salsa alla pinacolada", prezzo: 13 },
        { n: 116, nome: "Black crab", desc: "Riso venere, tartare di granchio* surimi, avocado, semi di sesamo, pasta kataifi*, maionese, tobiko* e salsa teriyaki", prezzo: 8 },
        { n: 117, nome: "Black tartare", desc: "Tortino di riso venere con tartare di salmone, cubetti di avocado, pasta kataifi*, tobiko* e salsa dello chef", prezzo: 10 }
      ]},
      { categoria: "Carpaccio", piatti: [
        { n: 118, nome: "Carpaccio sake", desc: "Carpaccio di salmone su salsa ponzu e semi di sesamo", prezzo: 10 },
        { n: 119, nome: "Carpaccio tonno", desc: "Carpaccio di tonno su salsa ponzu e semi di sesamo", prezzo: 11 },
        { n: 120, nome: "Carpaccio misto", desc: "Carpaccio di salmone, branzino, tonno su salsa ponzu e semi di sesamo", prezzo: 11 }
      ]},
      { categoria: "Piatti special", piatti: [
        { n: 301, nome: "Misto di mare freddo", desc: "Gamberi, calamari, polpa di granchio, peperoni, carote, polipo, prezzemolo", prezzo: 13 },
        { n: 302, nome: "Onabe con misto di mare", desc: "Gamberi, gamberoni, calamari, polpa di granchio, polipo, verdure", prezzo: 13 },
        { n: 303, nome: "Tataki royal", desc: "Tonno scottato guarnito con crema di avocado, mandorle e salsa al tartufo", prezzo: 13 },
        { n: 304, nome: "Tataki plus", desc: "Filetto di tonno servito in leggera panatura di granella di pistacchio e sesamo, con salsa sesamo", prezzo: 13 },
        { n: 305, nome: "Tartare tonno plus", desc: "Cubetti di tonno con salsa stracciatella, serviti con olio aromatizzato al basilico", prezzo: 13 },
        { n: 306, nome: "Salmon king", desc: "Carpaccio di salmone scottato con salsa mango cheese, guarnito con pistacchio e tobiko*", prezzo: 13 },
        { n: 307, nome: "Sashimi misto speciale", desc: "Salmone, tonno, branzino, gambero rosso, scampi", prezzo: 13 },
        { n: 308, nome: "Tris di tartare", desc: "Salmone con salsa dello chef, tonno con salsa wasabi shoyu, gambero* crudo con salsa al mango e semi di sesamo", prezzo: 13 },
        { n: 309, nome: "Sashimi flambé", desc: "Sashimi di salmone scottato con salsa sesamo", prezzo: 13 },
        { n: 310, nome: "Tuna royal", desc: "Cubetti di tonno guarniti con pasta kataifi, tobiko*, salsa tartufo e stracciatella", prezzo: 13 },
        { n: 311, nome: "Amaebi royal", desc: "Gambero* crudo guarnito con crema di avocado, ikura, stracciatella, servito con olio aromatizzato al basilico", prezzo: 13 },
        { n: 312, nome: "Carpaccio rainbow*", desc: "Salmone, tonno, branzino, gambero* rosso con crema stracciatella, olio aromatizzato al basilico, guarnito con gelatina al mango e tobiko*", prezzo: 13 }
      ]},
      { categoria: "Special roll · 4 pz", piatti: [
        { n: 313, nome: "Green tiger", desc: "Ripieno di gambero* fritto e maionese, all'esterno carpaccio di salmone, salsa e granella di pistacchio, semi di sesamo", prezzo: 13 },
        { n: 314, nome: "Tori fly", desc: "Ripieno di pollo fritto, salmone, philadelphia, salsa terimaki", prezzo: 13 },
        { n: 315, nome: "California special", desc: "Ripieno di surimi di granchio* e avocado, all'esterno tartare di salmone, cipolla fritta, spicy mayo e semi di sesamo", prezzo: 13 },
        { n: 316, nome: "Ebiten flambé", desc: "Ripieno di gambero* fritto, all'esterno tartare di salmone scottato, crema al latte, salsa teriyaki, pasta kataifi* e semi di sesamo", prezzo: 13 },
        { n: 317, nome: "Ebiten scottato", desc: "Ripieno di gambero* fritto e maionese, all'esterno salmone scottato, salsa teriyaki, pasta kataifi* e semi di sesamo", prezzo: 13 },
        { n: 318, nome: "Ebiten fly roll", desc: "Ripieno di gambero* fritto, salmone, formaggio flambé, salsa teriyaki", prezzo: 13 },
        { n: 319, nome: "Uramaki speciale", desc: "Ripieno di fibra di carne tritata, pesce misto, philadelphia, mela", prezzo: 13 },
        { n: 320, nome: "Crispy roll fly", desc: "Ripieno di salmone fritto, philadelphia, kataifi, salsa teriyaki, formaggio flambé", prezzo: 13 }
      ]},
      { categoria: "Primi piatti", piatti: [
        { n: 121, nome: "Riso bianco", prezzo: 3 },
        { n: 122, nome: "Riso alla cantonese", desc: "Prosciutto, piselli*, uova", prezzo: 5 },
        { n: 123, nome: "Riso saltato con gamberi e verdure", desc: "Gamberi*, verdure, uovo", prezzo: 6 },
        { n: 124, nome: "Riso saltato con verdure", desc: "Verdure, uovo", prezzo: 4.5 },
        { n: 125, nome: "Riso saltato Cao Law Fan", desc: "Pollo*, gamberi*, verdure, uova, salsa di soia", prezzo: 6 },
        { n: 126, nome: "Riso al curry", desc: "Pollo, cipolla, piselli, cipollini, uova", prezzo: 5 },
        { n: 127, nome: "Riso con mais e ananas", desc: "Mais, ananas, uova", prezzo: 6 },
        { n: 128, nome: "Riso con frutti di mare", desc: "Gamberi, calamari, polpa di granchio, cipollini, uova", prezzo: 8 },
        { n: 129, nome: "Yaki udon saltato con verdure", desc: "Verdure, uova, salsa", prezzo: 6 },
        { n: 130, nome: "Yaki udon saltato con gamberi e verdure", desc: "Verdure, gamberi*, uova, salsa", prezzo: 7 },
        { n: 131, nome: "Yaki udon con frutti di mare", desc: "Gamberi, calamari, polpa di granchio, uova, salsa", prezzo: 8 },
        { n: 132, nome: "Yaki soba saltato con verdure", desc: "Spaghetti di grano saraceno, verdure, uova", prezzo: 6 },
        { n: 133, nome: "Yaki soba saltato con gamberi e verdure", desc: "Spaghetti di grano saraceno, verdure, gamberi*, uova", prezzo: 7 },
        { n: 134, nome: "Yaki soba saltato con frutti di mare", desc: "Gamberi, calamari, polpa di granchio, cipollini, uova", prezzo: 8 },
        { n: 135, nome: "Spaghetti di soia saltati con verdure", desc: "Verdure, uovo", prezzo: 5 },
        { n: 136, nome: "Spaghetti di soia saltati con gamberi e verdure", desc: "Gamberi*, verdure", prezzo: 6 },
        { n: 137, nome: "Spaghetti di soia con frutti di mare", desc: "Gamberi, calamari, polpa di granchio, cipollini", prezzo: 7 },
        { n: 138, nome: "Spaghetti di riso saltati con verdure", desc: "Verdure, uovo", prezzo: 5 },
        { n: 139, nome: "Spaghetti di riso saltati con gamberi e verdure", desc: "Gamberi*, verdure, uovo", prezzo: 6 },
        { n: 140, nome: "Spaghetti di riso con frutti di mare", desc: "Gamberi, calamari, polpa di granchio, cipollini, uova", prezzo: 7 },
        { n: 141, nome: "Ramen con verdure e uova", desc: "Noodles in brodo, verdure miste, alghe, uova", prezzo: 8 },
        { n: 142, nome: "Ramen con ebiten e uova", desc: "Noodles in brodo, tempura di gamberi, alghe, uova", prezzo: 10 },
        { n: 143, nome: "Ramen con manzo e uova", desc: "Noodles in brodo, manzo, alghe, uova", prezzo: 10 }
      ]},
      { categoria: "Pollo", piatti: [
        { n: 144, nome: "Pollo alle mandorle", desc: "Cubetti di pollo*, carote, bambù, mandorle, saltati in wok con salsa di soia", prezzo: 6 },
        { n: 145, nome: "Pollo in agrodolce", desc: "Fettine di pollo* con ananas, pomodoro fresco e piselli saltati in wok con salsa agrodolce", prezzo: 6 },
        { n: 146, nome: "Pollo in salsa chili", desc: "Fettine di pollo* con peperoni rossi e cipolla saltati in wok con salsa piccante e cipollotto", prezzo: 6 },
        { n: 147, nome: "Pollo con bambù e funghi cinesi", desc: "Fettine di pollo* con bambù e funghi", prezzo: 6 },
        { n: 148, nome: "Pollo con patate", desc: "Pollo, patate, cipollini", prezzo: 6 },
        { n: 149, nome: "Pollo limone", desc: "Pollo, limone, cipollini", prezzo: 6 }
      ]},
      { categoria: "Manzo", piatti: [
        { n: 150, nome: "Manzo con peperoni*", desc: "Manzo con peperoni dolci", prezzo: 7 },
        { n: 151, nome: "Manzo con bambù e funghi cinesi*", desc: "Manzo con bambù e funghi cinesi", prezzo: 7 },
        { n: 152, nome: "Manzo in salsa chili*", desc: "Manzo in salsa piccante con cipollotto", prezzo: 7 },
        { n: 153, nome: "Manzo con patate", prezzo: 7 },
        { n: 154, nome: "Manzo con porro", prezzo: 7 }
      ]},
      { categoria: "Gamberi", piatti: [
        { n: 155, nome: "Gamberi al curry*", desc: "Gamberetti con bambù e cipolla, saltati in wok con salsa al curry", prezzo: 7 },
        { n: 156, nome: "Gamberi in sale e pepe*", desc: "Gamberetti con cipolla, peperoni rossi ed erba cipollina saltati al secco in wok, con sale e pepe cinese", prezzo: 7 },
        { n: 157, nome: "Gamberi con bambù e funghi*", desc: "Gamberetti con bambù e funghi cinesi, saltati in wok con salsa di soia", prezzo: 7 },
        { n: 158, nome: "Gamberi in agrodolce*", desc: "Gamberetti con ananas, pomodoro fresco e piselli saltati in wok con salsa agrodolce", prezzo: 7 },
        { n: 159, nome: "Gamberi al chili*", desc: "Gamberetti con peperoni rossi e cipolla, saltati in wok con salsa piccante e cipollotto", prezzo: 7 },
        { n: 160, nome: "Gamberi limone", desc: "Gamberi, limone, cipollini", prezzo: 7 },
        { n: 161, nome: "Gamberi con patate*", desc: "Gamberi, patate, cipollini", prezzo: 7 }
      ]},
      { categoria: "Griglia", piatti: [
        { n: 162, nome: "Salmone grigliato", desc: "Servito con salsa teriyaki", prezzo: 10 },
        { n: 163, nome: "Seppioline grigliate", desc: "Servito con salsa teriyaki", prezzo: 10 },
        { n: 164, nome: "Tonno grigliato", desc: "Servito con salsa teriyaki", prezzo: 12 },
        { n: 165, nome: "Gamberoni grigliati · 2 pz", desc: "Serviti con salsa teriyaki", prezzo: 15 },
        { n: 166, nome: "Grigliata di pesce*", desc: "Salmone, tonno, spiedini di gamberi*, gamberoni* serviti con salsa teriyaki", prezzo: 15 },
        { n: 167, nome: "Salsiccia grigliata", desc: "Servito con salsa teriyaki", prezzo: 10 },
        { n: 168, nome: "Spiedini di gamberi grigliati*", desc: "Servito con salsa teriyaki", prezzo: 8 },
        { n: 169, nome: "Spiedini di pollo grigliato*", desc: "Servito con salsa teriyaki", prezzo: 8 },
        { n: 170, nome: "Spiedini di manzo", desc: "Servito con salsa teriyaki", prezzo: 10 },
        { n: 171, nome: "Spiedini di tofu fish cake", desc: "Servito con salsa teriyaki", prezzo: 8 }
      ]},
      { categoria: "Contorni", piatti: [
        { n: 172, nome: "Insalata mista", prezzo: 5 },
        { n: 173, nome: "Patatine fritte*", prezzo: 5 },
        { n: 174, nome: "Verdure grigliate", prezzo: 5 },
        { n: 175, nome: "Verdure miste saltate", desc: "Germogli di soia, carote, zucchine, bambù e funghi cinesi", prezzo: 5 },
        { n: 176, nome: "Patate saltate", prezzo: 5 }
      ]},
      { categoria: "Onabe", piatti: [
        { n: 177, nome: "Onabe con manzo", prezzo: 12 },
        { n: 178, nome: "Onabe con gamberi e verdure", prezzo: 12 },
        { n: 179, nome: "Onabe con ciuffi di calamari e verdure", prezzo: 12 },
        { n: 180, nome: "Onabe con gamberoni e verdure", prezzo: 15 }
      ]},
      { categoria: "Dessert", extra: true, piatti: [
        { nome: "Venere nera", desc: "Nocciola e crema al cioccolato fondente su Pan di Spagna al cacao, con granella croccante di cioccolato al latte e glassa al cacao. Fatto con Nocciola Piemonte IGP", prezzo: 6.5 },
        { nome: "Cupolina croccante al cioccolato", desc: "Pan di Spagna al cacao farcito con crema alla nocciola, ricoperto di cioccolato al latte e nocciole", prezzo: 6.5 },
        { nome: "Goccia tiramisù", desc: "Pan di Spagna inzuppato al caffè e profumato agli agrumi e al cardamomo, crema al mascarpone, panna fresca e cremoso al caffè", prezzo: 6.5 },
        { nome: "Rondò cocco e cioccolato", desc: "Gelato al cioccolato amaro e gelato al cocco, decorati con cioccolato e meringa", prezzo: 6.5 },
        { nome: "Cubo ai due cioccolati", desc: "Panna fresca e cioccolato bianco su crunch alla nocciola e Pan di Spagna, con cioccolato fondente di Santo Domingo", prezzo: 6.5 },
        { nome: "Sacher", desc: "Pan di Spagna al cacao con farcitura all'albicocca, ricoperto di cioccolato", prezzo: 6.5 },
        { nome: "Soufflé al pistacchio", desc: "Soufflé al cioccolato con cuore al pistacchio liquido", prezzo: 6.5 },
        { nome: "Soufflé al cioccolato", desc: "Soufflé con cuore di cioccolato liquido", prezzo: 6.5 },
        { nome: "Limone sorbetto", desc: "Frutto ripieno con sorbetto di limone", prezzo: 6.5 },
        { nome: "Cocco ripieno", desc: "Noce di cocco ripiena con gelato al cocco", prezzo: 6.5 },
        { nome: "Mochi", desc: "Dolce giapponese: morbida pasta di riso ripiena di gelato. Gusti: cocco, pistacchio, mango e cioccolato", prezzo: 6.5 },
        { nome: "Tartufo cheesecake", desc: "Gelato cheesecake con salsa alle fragole e lamponi, ricoperto da crumble di pasta frolla al burro", prezzo: 6.5 },
        { nome: "Crema catalana in coccio", desc: "Crema catalana con zucchero caramellato", prezzo: 6.5 },
        { nome: "Tiramisù gluten free", desc: "Crema al mascarpone e Pan di Spagna con inzuppatura al caffè", prezzo: 6.5 },
        { nome: "Semifreddo al caffè", desc: "Semifreddo al caffè con cuore alla vaniglia e granella di Pan di Spagna al cacao", prezzo: 6.5 },
        { nome: "Ananas ripieno", desc: "Frutto ripieno di sorbetto di ananas", prezzo: 6.5 },
        { nome: "Ananas fresco", prezzo: 6.5 }
      ]},
      { categoria: "Cocktail", extra: true, piatti: [
        { nome: "Japanese iced tea", desc: "Vodka, gin, rum bianco, Midori, lime, zucchero, seltz soda", prezzo: 8 },
        { nome: "Cucumber iced tea", desc: "Gin Roku, lemon tea Nexus, sciroppo di cetriolo, seltz soda", prezzo: 8 },
        { nome: "Orange passion", desc: "Varadero Silver, sciroppo di passion fruit, succo di pompelmo rosa, soda rosa J. Gasco", prezzo: 8 },
        { nome: "Sake mojito", desc: "Sake Kikuisami Umeshu, menta fresca, succo di lime, seltz soda", prezzo: 8 },
        { nome: "Spritz Aperol", desc: "Aperol, prosecco, soda", prezzo: 7 },
        { nome: "Spritz Campari", desc: "Campari, prosecco, soda", prezzo: 7 },
        { nome: "Spritz Hugo", desc: "St. Germain liquore al sambuco, prosecco, soda", prezzo: 7 },
        { nome: "Negroni", desc: "Gin, Campari, Martini Rosso", prezzo: 7 }
      ]},
      { categoria: "Bevande", extra: true, piatti: [
        { nome: "Acqua minerale 75 cl", prezzo: 2.5 },
        { nome: "Acqua minerale 50 cl", prezzo: null },
        { nome: "Bibite in bottiglia 33 cl", desc: "Coca-Cola, Fanta, Sprite", prezzo: null },
        { nome: "Estathe 33 cl", desc: "Limone o pesca", prezzo: 3 },
        { nome: "Vino della casa alla spina · ¼ l", desc: "Bianco fermo, bianco frizzante o rosso. ½ l € 6,00 · 1 l € 11,00", prezzo: 3.5 },
        { nome: "Calice di vino DOC", desc: "Bianco fermo o rosso", prezzo: 4.5 },
        { nome: "Calice di prosecco", prezzo: 4.5 },
        { nome: "Birra alla spina Nastro Azzurro · piccola 20 cl", prezzo: 3.5 },
        { nome: "Birra alla spina Nastro Azzurro · media 40 cl", prezzo: 5.5 },
        { nome: "Birra cinese Tsingtao 64 cl", desc: "In bottiglia", prezzo: 6 },
        { nome: "Birra giapponese Asahi 50 cl", desc: "In bottiglia", prezzo: 6 },
        { nome: "Birra giapponese Sapporo 65 cl", desc: "In lattina", prezzo: 8 },
        { nome: "Caffè espresso", prezzo: 1.5 },
        { nome: "Caffè decaffeinato", prezzo: 1.5 },
        { nome: "Caffè doppio", prezzo: 2.5 },
        { nome: "Caffè corretto", prezzo: 2 },
        { nome: "Caffè d'orzo", prezzo: 2 },
        { nome: "Caffè ginseng", prezzo: 2 },
        { nome: "Cappuccino", prezzo: 2.5 },
        { nome: "Tè caldo", prezzo: null },
        { nome: "Grappa cinese", prezzo: 4 },
        { nome: "Sake giapponese", prezzo: 4 },
        { nome: "Amaro", prezzo: 4 },
        { nome: "Cognac", prezzo: 4 },
        { nome: "Grappa", prezzo: null },
        { nome: "Whisky", prezzo: null }
      ]},
      { categoria: "Vini · bottiglia 0,75 l", extra: true, piatti: [
        { nome: "Millesimato Extra Dry", desc: "Bianco", prezzo: 18 },
        { nome: "Pigato Riviera di Ponente", desc: "Bianco", prezzo: 20 },
        { nome: "Pinot Grigio", desc: "Bianco", prezzo: 20 },
        { nome: "Chardonnay", desc: "Bianco", prezzo: 20 },
        { nome: "Vermentino Colli di Luni", desc: "Bianco", prezzo: 25 },
        { nome: "Gewürztraminer", desc: "Bianco", prezzo: 25 },
        { nome: "Müller Thurgau", desc: "Bianco", prezzo: 25 },
        { nome: "Ribolla Gialla", desc: "Bianco", prezzo: 25 },
        { nome: "Sauvignon", desc: "Bianco", prezzo: 25 },
        { nome: "Falanghina", desc: "Bianco", prezzo: 25 },
        { nome: "Prosecco Extra Dry Treviso", desc: "Bollicine", prezzo: 20 },
        { nome: "Prosecco di Valdobbiadene Brut DOCG", desc: "Bollicine", prezzo: 25 },
        { nome: "Prosecco Millesimato", desc: "Bollicine", prezzo: 25 },
        { nome: "Prosecco Rosé", desc: "Bollicine", prezzo: 25 },
        { nome: "Franciacorta Brut", desc: "Bollicine", prezzo: 35 },
        { nome: "Bonarda", desc: "Rosso", prezzo: 20 },
        { nome: "Refosco dal Peduncolo Rosso", desc: "Rosso", prezzo: 20 },
        { nome: "Nero d'Avola DOC", desc: "Rosso", prezzo: 20 },
        { nome: "Chianti Riserva DOCG", desc: "Rosso", prezzo: 25 },
        { nome: "Barolo DOCG", desc: "Rosso", prezzo: 40 },
        { nome: "Brunello di Montalcino DOCG", desc: "Rosso", prezzo: 50 },
        { nome: "Amarone della Valpolicella", desc: "Rosso", prezzo: 60 }
      ]}
    ],
    menu: [
      { categoria: "Antipasti", piatti: [
        { n: 1, nome: "Involtini primavera", prezzo: 2.5 },
        { n: 2, nome: "Involtini di gamberi", prezzo: 3 },
        { n: 3, nome: "Involtini con pollo vietnamita", prezzo: 3.5 },
        { n: 4, nome: "Nuvole di gamberi", prezzo: 2 },
        { n: 5, nome: "Gomma wakame", prezzo: 5 },
        { n: 6, nome: "Insalata con gamberi", desc: "Insalata mista con gamberi* e salsa sesamo", prezzo: 7 },
        { n: 7, nome: "Gamberi in salsa rosa", prezzo: 9 },
        { n: 8, nome: "Salmone marinato", prezzo: 9 },
        { n: 9, nome: "Pane cinese al vapore", prezzo: 3 },
        { n: 10, nome: "Edamame", desc: "Fagioli di soia", prezzo: 5 },
        { n: 11, nome: "Rock shrimps", desc: "Bocconcini di gamberi in tempura e salsa spicy maionese", prezzo: 8 },
        { n: 12, nome: "Pane dolce", prezzo: 4 }
      ]},
      { categoria: "Dim sum · 3 pz", soloRistorante: true, piatti: [
        { n: 13, nome: "Ravioli con carne e gamberi", prezzo: 6 },
        { n: 14, nome: "Ravioli con carne", prezzo: 5 },
        { n: 15, nome: "Ravioli con verdure", prezzo: 5 },
        { n: 16, nome: "Ravioli alla griglia", prezzo: 5.5 },
        { n: 17, nome: "Dim sum manzo", desc: "Ravioli al vapore con sfoglia di barbabietola ripieni di manzo", prezzo: 7 },
        { n: 18, nome: "Dim sum calamaro", desc: "Ravioli al vapore con sfoglia al nero di seppia ripieni di calamaro", prezzo: 7 },
        { n: 19, nome: "Dim sum vegetariani", desc: "Ravioli al vapore con sfoglia di spinaci ripieni di verdure", prezzo: 7 },
        { n: 20, nome: "Dim sum di gamberi*", desc: "Ravioli al vapore ripieni di gamberi e merluzzo", prezzo: 7 }
      ]},
      { categoria: "Zuppe", piatti: [
        { n: 21, nome: "Zuppa di miso", desc: "Tofu, alghe, erba cipollina", prezzo: 4 },
        { n: 22, nome: "Zuppa pechinese", desc: "Tofu, alghe, funghi cinesi, pollo, bambù", prezzo: 4 },
        { n: 23, nome: "Zuppa pollo e mais*", desc: "Pollo*, mais e uova", prezzo: 4 },
        { n: 24, nome: "Zuppa con misto di mare", desc: "Zuppa di miso, misto di mare, cipollini", prezzo: 5 }
      ]},
      { categoria: "Fritti", piatti: [
        { n: 25, nome: "Chele di granchio", prezzo: 5 },
        { n: 26, nome: "Ebi tempura", prezzo: 12 },
        { n: 27, nome: "Pollo fritto", prezzo: 8 },
        { n: 28, nome: "Cotoletta di suino fritto", prezzo: 8 },
        { n: 29, nome: "Totani fritti", prezzo: 8 },
        { n: 30, nome: "Tofu fritto", prezzo: 8 },
        { n: 31, nome: "Tempura di pollo", prezzo: 10 },
        { n: 32, nome: "Verdure fritte", desc: "Zucchini, carota, cipolla, melanzane, peperoni", prezzo: 8 }
      ]},
      { categoria: "Nighiri · 2 pz", piatti: [
        { n: 33, nome: "Salmone", desc: "Bocconcino di riso con salmone", prezzo: 3 },
        { n: 34, nome: "Tonno", desc: "Bocconcino di riso con tonno", prezzo: 4 },
        { n: 35, nome: "Branzino", desc: "Bocconcino di riso con branzino", prezzo: 4 },
        { n: 36, nome: "Gambero cotto", desc: "Bocconcino di riso con gambero cotto", prezzo: 4 },
        { n: 37, nome: "Salmon flambé", desc: "Salmone scottato, crema al latte e granella di pistacchio", prezzo: 5 },
        { n: 38, nome: "Avocado", desc: "Bocconcino di riso con avocado", prezzo: 4 },
        { n: 39, nome: "Salmone scottato", desc: "Salmone scottato, philadelphia e salsa teriyaki", prezzo: 5 },
        { n: 40, nome: "Maguro special", desc: "Tonno scottato con salsa spicy cheese, salsa teriyaki e pistacchio", prezzo: 5 },
        { n: 41, nome: "Sake special", desc: "Salmone scottato con salsa spicy cheese, salsa teriyaki e pistacchio", prezzo: 5 },
        { n: 42, nome: "Sushi misto", desc: "2 salmone, 1 tonno, 1 gambero* cotto, 1 branzino", prezzo: 10 }
      ]},
      { categoria: "Hossomaki · 6 pz", piatti: [
        { n: 43, nome: "Hosso avocado", desc: "Rotolino di riso avvolto da alga nori ripieno di avocado", prezzo: 5 },
        { n: 44, nome: "Hosso tekka", desc: "Rotolino di riso avvolto da alga nori ripieno di tonno", prezzo: 6 },
        { n: 45, nome: "Hosso sake", desc: "Rotolino di riso avvolto da alga nori ripieno di salmone", prezzo: 6 },
        { n: 46, nome: "Hosso ebi", desc: "Rotolino di riso avvolto da alga nori ripieno di gambero* cotto", prezzo: 6 },
        { n: 47, nome: "Hosso fritto", desc: "Alga nori in crosta, ripieno di salmone, guarnito con philadelphia, salsa teriyaki e pasta kataifi*", prezzo: 8 }
      ]},
      { categoria: "Hakozushi · 4 pz", piatti: [
        { n: 48, nome: "Black sake", desc: "Tortino di riso venere alla barbabietola con salmone piccante, philadelphia, pistacchio e salsa teriyaki", prezzo: 8 },
        { n: 49, nome: "Sake cotto", desc: "Tortino di riso bianco con salmone cotto, philadelphia, pasta kataifi* e salsa teriyaki", prezzo: 8 },
        { n: 50, nome: "Maguro", desc: "Tortino di riso bianco con tonno piccante, philadelphia, mandorle e salsa teriyaki", prezzo: 8 },
        { n: 51, nome: "Sake spicy", desc: "Tortino di riso bianco con salmone piccante, philadelphia, mandorle e salsa teriyaki", prezzo: 8 }
      ]},
      { categoria: "Uramaki · 8 pz", piatti: [
        { n: 52, nome: "Ebi maki", desc: "Ripieno di gambero* cotto, avocado e semi di sesamo", prezzo: 8 },
        { n: 53, nome: "California", desc: "Ripieno di granchio surimi*, avocado, maionese e semi di sesamo", prezzo: 8 },
        { n: 54, nome: "Tonno avocado", desc: "Ripieno di tonno e avocado, semi di sesamo", prezzo: 9 },
        { n: 55, nome: "Salmone avocado", desc: "Ripieno di salmone, avocado e semi di sesamo", prezzo: 8 },
        { n: 56, nome: "Vegetarian roll", desc: "Ripieno di avocado, lattuga, philadelphia e semi di sesamo", prezzo: 7 },
        { n: 57, nome: "Vegetarian plus", desc: "Avvolto con alghe nori, ripieno di zucchini grigliati, avocado, philadelphia, lattuga, salsa teriyaki, pasta kataifi* e semi di sesamo", prezzo: 8 },
        { n: 58, nome: "Spicy salmone", desc: "Ripieno di salmone tartare, salsa spicy maio e semi di sesamo", prezzo: 9 },
        { n: 59, nome: "Spicy tuna", desc: "Ripieno di tonno tartare, salsa spicy maio e semi di sesamo", prezzo: 9 },
        { n: 60, nome: "Ebiten", desc: "Ripieno di gambero* fritto, maionese, salsa teriyaki, pasta kataifi* croccante e semi di sesamo", prezzo: 9 },
        { n: 61, nome: "Crispy salmone e mango", desc: "Tempura di salmone, mango, philadelphia, salsa mango e teriyaki", prezzo: 10 },
        { n: 62, nome: "Tori e mango", desc: "Tempura di pollo, mango, philadelphia, salsa mango e teriyaki", prezzo: 10 },
        { n: 63, nome: "Ebiten e mango", desc: "Tempura di gamberi, mango, philadelphia, salsa mango e teriyaki", prezzo: 10 },
        { n: 64, nome: "Miura maki", desc: "Ripieno di salmone grigliato, lattuga, philadelphia, salsa teriyaki, pasta kataifi* e semi di sesamo", prezzo: 8 },
        { n: 65, nome: "Philadelphia salmon", desc: "Ripieno di salmone, philadelphia, avocado e semi di sesamo", prezzo: 8 },
        { n: 66, nome: "Tartare roll", desc: "Ripieno di tartare di salmone, philadelphia, semi di sesamo", prezzo: 9 },
        { n: 67, nome: "Rainbow", desc: "Ripieno di granchio* surimi, maionese, all'esterno gambero* cotto, branzino, tonno, salmone, avocado e semi di sesamo", prezzo: 10 },
        { n: 68, nome: "Tiger roll", desc: "Ripieno di gambero* fritto, all'esterno salmone, branzino, tobiko*, maionese, salsa teriyaki, pasta kataifi* e semi di sesamo", prezzo: 10 },
        { n: 69, nome: "Uramaki fritto", desc: "Ripieno di avocado, surimi, philadelphia, pasta kataifi", prezzo: 10 },
        { n: 70, nome: "Uramaki tori", desc: "Ripieno di pollo fritto, maionese, teriyaki, kataifi", prezzo: 10 },
        { n: 71, nome: "Crispy salmone roll", desc: "Ripieno di surimi, fibra di carne, maionese, avocado, sesamo", prezzo: 10 }
      ]},
      { categoria: "Black roll · 8 pz", piatti: [
        { n: 72, nome: "Black salmon", desc: "Riso venere con alghe nori, ripieno di philadelphia, salmone, avocado e semi di sesamo", prezzo: 8 },
        { n: 73, nome: "Black vegetarian", desc: "Riso venere con alghe nori, ripieno di avocado, lattuga, philadelphia e semi di sesamo", prezzo: 7 },
        { n: 74, nome: "Black rainbow", desc: "Ripieno di granchio surimi, all'esterno gambero cotto, branzino, tonno, salmone, avocado, maionese e semi di sesamo", prezzo: 10 },
        { n: 75, nome: "Black salmon plus", desc: "Ripieno di salmone, avocado, all'esterno salmone e mandorle, salsa teriyaki e semi di sesamo", prezzo: 10 },
        { n: 76, nome: "Black ebiten", desc: "Ripieno di gambero* fritto, maionese, all'esterno salmone scottato, salsa teriyaki, pasta kataifi* e semi di sesamo", prezzo: 8 }
      ]},
      { categoria: "Gunkan · 2 pz", piatti: [
        { n: 77, nome: "Spicy salmone", desc: "Bocconcino di riso avvolto da alga nori, guarnito con tartare di salmone e spicy mayo", prezzo: 5 },
        { n: 78, nome: "Spicy tuna", desc: "Bocconcino di riso avvolto da alga nori, guarnito con tartare di tonno e spicy mayo", prezzo: 5 },
        { n: 79, nome: "Zucchini ebi", desc: "Riso avvolto da zucchine cotte, guarnito con philadelphia, gambero fritto, salsa teriyaki e pasta kataifi*", prezzo: 5 },
        { n: 80, nome: "Crab", desc: "Riso avvolto da zucchine cotte, guarnito con surimi di granchio condito con maionese", prezzo: 5 },
        { n: 81, nome: "Salmon flambé", desc: "Riso avvolto da salmone scottato, guarnito con crema al latte e granella di pistacchio", prezzo: 6 },
        { n: 82, nome: "Salmone philadelphia", desc: "Bocconcino di riso avvolto da salmone, guarnito con philadelphia", prezzo: 5 },
        { n: 83, nome: "Salmone out", desc: "Bocconcino di riso avvolto da salmone, guarnito con tartare di salmone", prezzo: 5 },
        { n: 84, nome: "Sake longe salmone", desc: "Gambero* fritto avvolto con carpaccio di salmone scottato, philadelphia, pistacchio e salsa teriyaki lemon", prezzo: 6 },
        { n: 85, nome: "Ebi longe roll", desc: "Gambero* fritto e avocado avvolti da carpaccio di salmone scottato, guarniti con philadelphia, pasta kataifi* e salsa teriyaki", prezzo: 6 }
      ]},
      { categoria: "Gunkan nido · 2 pz", piatti: [
        { n: 86, nome: "Nido sake", desc: "Bocconcini di riso bianco con salmone piccante", prezzo: 5 },
        { n: 87, nome: "Nido white", desc: "Bocconcini di riso bianco con philadelphia", prezzo: 5 },
        { n: 88, nome: "Black nido sake", desc: "Bocconcini di riso venere con salmone piccante", prezzo: 5 },
        { n: 89, nome: "Nido black", desc: "Bocconcini di riso venere con philadelphia", prezzo: 5 }
      ]},
      { categoria: "Temaki · 1 pz", piatti: [
        { n: 90, nome: "Temaki California", desc: "Cornetto di alga nori ripieno di riso, avocado, surimi di granchio conditi con maionese", prezzo: 5 },
        { n: 91, nome: "Temaki spicy tuna", desc: "Cornetto di alga nori ripieno di riso, tonno, spicy maio e sesamo", prezzo: 6 },
        { n: 92, nome: "Temaki ebiten", desc: "Cornetto di alga nori ripieno di riso, gambero* fritto, maionese, salsa teriyaki, pasta kataifi", prezzo: 5 },
        { n: 93, nome: "Temaki spicy salmon", desc: "Cornetto di alga nori ripieno di riso, salmone, spicy maio e sesamo", prezzo: 6 },
        { n: 94, nome: "Temaki salmon", desc: "Cornetto di alga nori ripieno di riso, salmone, avocado", prezzo: 5 }
      ]},
      { categoria: "Tataki e sashimi", piatti: [
        { n: 95, nome: "Salmone tataki", desc: "Fette di salmone scottato guarnito con salsa teriyaki e semi di sesamo", prezzo: 13 },
        { n: 96, nome: "Tonno tataki", desc: "Fette di tonno scottato guarnito con salsa teriyaki e semi di sesamo", prezzo: 14 },
        { n: 97, nome: "Sashimi salmone", desc: "Fette di salmone crudo", prezzo: 12 },
        { n: 98, nome: "Sashimi tuna", desc: "Fette di tonno crudo", prezzo: 13 },
        { n: 99, nome: "Sashimi misto", desc: "Fette miste di salmone, tonno, branzino", prezzo: 13 }
      ]},
      { categoria: "Stuzzichini sfiziosi", piatti: [
        { n: 100, nome: "Tacos sake", desc: "Pasta sfoglia* croccante ripiena di salmone piccante, philadelphia, avocado, mandorle e salsa teriyaki", prezzo: 6 },
        { n: 101, nome: "Tacos salmone cotto", desc: "Pasta sfoglia* croccante ripiena di salmone cotto, avocado, philadelphia, mandorle e salsa teriyaki", prezzo: 6 },
        { n: 102, nome: "Takito salmon", desc: "Biscotto croccante con tartare di salmone, guarnito con guacamole, pasta kataifi* e teriyaki lemon", prezzo: 6 },
        { n: 103, nome: "Takito ebi", desc: "Biscotto croccante con gambero* fritto, guarnito con guacamole e salsa teriyaki", prezzo: 6 },
        { n: 104, nome: "Yamato miura", desc: "Tofu inari, salmone cotto, teriyaki", prezzo: 5 },
        { n: 105, nome: "Yamato ebiten", desc: "Tofu inari, riso, tempura di gamberi, teriyaki, kataifi", prezzo: 5 },
        { n: 106, nome: "Yamato maguro", desc: "Tofu inari, riso, tonno, salsa spicy", prezzo: 6 },
        { n: 107, nome: "Yamato fly", desc: "Tofu inari, riso, fibre di carne, salsa teriyaki", prezzo: 6 },
        { n: 108, nome: "Yamato sake", desc: "Tofu inari, riso, salmone, salsa spicy", prezzo: 5 },
        { n: 109, nome: "Millefoglie sake", desc: "Salmone, tofu, alghe, cipolla", prezzo: 5 },
        { n: 110, nome: "Millefoglie maguro", desc: "Tonno, tofu, alghe, cipolla", prezzo: 6 },
        { n: 111, nome: "Millefoglie philadelphia", desc: "Philadelphia, pistacchio", prezzo: 4 }
      ]},
      { categoria: "Tartare", piatti: [
        { n: 112, nome: "Salmon tartare", desc: "Tartare di salmone con salsa dello chef", prezzo: 9 },
        { n: 113, nome: "Tuna tartare", desc: "Tartare di tonno con salsa wasabi shoyu", prezzo: 10 },
        { n: 114, nome: "Mojito salmon", desc: "Cubetti di salmone con gelatina e salsa al mojito, guarnito con scorza di lime", prezzo: 11 },
        { n: 115, nome: "Pinacolada tuna", desc: "Cubetti di tonno e ananas fresco con salsa alla pinacolada", prezzo: 13 },
        { n: 116, nome: "Black crab", desc: "Riso venere, tartare di granchio* surimi, avocado, semi di sesamo, pasta kataifi*, maionese, tobiko* e salsa teriyaki", prezzo: 8 },
        { n: 117, nome: "Black tartare", desc: "Tortino di riso venere con tartare di salmone, cubetti di avocado, pasta kataifi*, tobiko* e salsa dello chef", prezzo: 10 }
      ]},
      { categoria: "Carpaccio", piatti: [
        { n: 118, nome: "Carpaccio sake", desc: "Carpaccio di salmone su salsa ponzu e semi di sesamo", prezzo: 10 },
        { n: 119, nome: "Carpaccio tonno", desc: "Carpaccio di tonno su salsa ponzu e semi di sesamo", prezzo: 11 },
        { n: 120, nome: "Carpaccio misto", desc: "Carpaccio di salmone, branzino, tonno su salsa ponzu e semi di sesamo", prezzo: 11 }
      ]},
      { categoria: "Piatti special", soloRistorante: true, piatti: [
        { n: 301, nome: "Misto di mare freddo", desc: "Gamberi, calamari, polpa di granchio, peperoni, carote, polipo, prezzemolo", prezzo: 13 },
        { n: 302, nome: "Onabe con misto di mare", desc: "Gamberi, gamberoni, calamari, polpa di granchio, polipo, verdure", prezzo: 13 },
        { n: 303, nome: "Tataki royal", desc: "Tonno scottato guarnito con crema di avocado, mandorle e salsa al tartufo", prezzo: 13 },
        { n: 304, nome: "Tataki plus", desc: "Filetto di tonno servito in leggera panatura di granella di pistacchio e sesamo, con salsa sesamo", prezzo: 13 },
        { n: 305, nome: "Tartare tonno plus", desc: "Cubetti di tonno con salsa stracciatella, serviti con olio aromatizzato al basilico", prezzo: 13 },
        { n: 306, nome: "Salmon king", desc: "Carpaccio di salmone scottato con salsa mango cheese, guarnito con pistacchio e tobiko*", prezzo: 13 },
        { n: 307, nome: "Sashimi misto speciale", desc: "Salmone, tonno, branzino, gambero rosso, scampi", prezzo: 13 },
        { n: 308, nome: "Tris di tartare", desc: "Salmone con salsa dello chef, tonno con salsa wasabi shoyu, gambero* crudo con salsa al mango e semi di sesamo", prezzo: 13 },
        { n: 309, nome: "Sashimi flambé", desc: "Sashimi di salmone scottato con salsa sesamo", prezzo: 13 },
        { n: 310, nome: "Tuna royal", desc: "Cubetti di tonno guarniti con pasta kataifi, tobiko*, salsa tartufo e stracciatella", prezzo: 13 },
        { n: 311, nome: "Amaebi royal", desc: "Gambero* crudo guarnito con crema di avocado, ikura, stracciatella, servito con olio aromatizzato al basilico", prezzo: 13 },
        { n: 312, nome: "Carpaccio rainbow*", desc: "Salmone, tonno, branzino, gambero* rosso con crema stracciatella, olio aromatizzato al basilico, guarnito con gelatina al mango e tobiko*", prezzo: 13 }
      ]},
      { categoria: "Special roll · 8 pz", piatti: [
        { n: 313, nome: "Green tiger", desc: "Ripieno di gambero* fritto e maionese, all'esterno carpaccio di salmone, salsa e granella di pistacchio, semi di sesamo", prezzo: 13 },
        { n: 314, nome: "Tori fly", desc: "Ripieno di pollo fritto, salmone, philadelphia, salsa terimaki", prezzo: 13 },
        { n: 315, nome: "California special", desc: "Ripieno di surimi di granchio* e avocado, all'esterno tartare di salmone, cipolla fritta, spicy mayo e semi di sesamo", prezzo: 13 },
        { n: 316, nome: "Ebiten flambé", desc: "Ripieno di gambero* fritto, all'esterno tartare di salmone scottato, crema al latte, salsa teriyaki, pasta kataifi* e semi di sesamo", prezzo: 13 },
        { n: 317, nome: "Ebiten scottato", desc: "Ripieno di gambero* fritto e maionese, all'esterno salmone scottato, salsa teriyaki, pasta kataifi* e semi di sesamo", prezzo: 13 },
        { n: 318, nome: "Ebiten fly roll", desc: "Ripieno di gambero* fritto, salmone, formaggio flambé, salsa teriyaki", prezzo: 13 },
        { n: 319, nome: "Uramaki speciale", desc: "Ripieno di fibra di carne tritata, pesce misto, philadelphia, mela", prezzo: 13 },
        { n: 320, nome: "Crispy roll fly", desc: "Ripieno di salmone fritto, philadelphia, kataifi, salsa teriyaki, formaggio flambé", prezzo: 13 }
      ]},
      { categoria: "Primi piatti", piatti: [
        { n: 121, nome: "Riso bianco", prezzo: 3 },
        { n: 122, nome: "Riso alla cantonese", desc: "Prosciutto, piselli*, uova", prezzo: 5 },
        { n: 123, nome: "Riso saltato con gamberi e verdure", desc: "Gamberi*, verdure, uovo", prezzo: 6 },
        { n: 124, nome: "Riso saltato con verdure", desc: "Verdure, uovo", prezzo: 4.5 },
        { n: 125, nome: "Riso saltato Cao Law Fan", desc: "Pollo*, gamberi*, verdure, uova, salsa di soia", prezzo: 6 },
        { n: 126, nome: "Riso al curry", desc: "Pollo, cipolla, piselli, cipollini, uova", prezzo: 5 },
        { n: 127, nome: "Riso con mais e ananas", desc: "Mais, ananas, uova", prezzo: 6 },
        { n: 128, nome: "Riso con frutti di mare", desc: "Gamberi, calamari, polpa di granchio, cipollini, uova", prezzo: 8 },
        { n: 129, nome: "Yaki udon saltato con verdure", desc: "Verdure, uova, salsa", prezzo: 6 },
        { n: 130, nome: "Yaki udon saltato con gamberi e verdure", desc: "Verdure, gamberi*, uova, salsa", prezzo: 7 },
        { n: 131, nome: "Yaki udon con frutti di mare", desc: "Gamberi, calamari, polpa di granchio, uova, salsa", prezzo: 8 },
        { n: 132, nome: "Yaki soba saltato con verdure", desc: "Spaghetti di grano saraceno, verdure, uova", prezzo: 6 },
        { n: 133, nome: "Yaki soba saltato con gamberi e verdure", desc: "Spaghetti di grano saraceno, verdure, gamberi*, uova", prezzo: 7 },
        { n: 134, nome: "Yaki soba saltato con frutti di mare", desc: "Gamberi, calamari, polpa di granchio, cipollini, uova", prezzo: 8 },
        { n: 135, nome: "Spaghetti di soia saltati con verdure", desc: "Verdure, uovo", prezzo: 5 },
        { n: 136, nome: "Spaghetti di soia saltati con gamberi e verdure", desc: "Gamberi*, verdure", prezzo: 6 },
        { n: 137, nome: "Spaghetti di soia con frutti di mare", desc: "Gamberi, calamari, polpa di granchio, cipollini", prezzo: 7 },
        { n: 138, nome: "Spaghetti di riso saltati con verdure", desc: "Verdure, uovo", prezzo: 5 },
        { n: 139, nome: "Spaghetti di riso saltati con gamberi e verdure", desc: "Gamberi*, verdure, uovo", prezzo: 6 },
        { n: 140, nome: "Spaghetti di riso con frutti di mare", desc: "Gamberi, calamari, polpa di granchio, cipollini, uova", prezzo: 7 },
        { n: 141, nome: "Ramen con verdure e uova", desc: "Noodles in brodo, verdure miste, alghe, uova", prezzo: 8 },
        { n: 142, nome: "Ramen con ebiten e uova", desc: "Noodles in brodo, tempura di gamberi, alghe, uova", prezzo: 10 },
        { n: 143, nome: "Ramen con manzo e uova", desc: "Noodles in brodo, manzo, alghe, uova", prezzo: 10 }
      ]},
      { categoria: "Pollo", piatti: [
        { n: 144, nome: "Pollo alle mandorle", desc: "Cubetti di pollo*, carote, bambù, mandorle, saltati in wok con salsa di soia", prezzo: 6 },
        { n: 145, nome: "Pollo in agrodolce", desc: "Fettine di pollo* con ananas, pomodoro fresco e piselli saltati in wok con salsa agrodolce", prezzo: 6 },
        { n: 146, nome: "Pollo in salsa chili", desc: "Fettine di pollo* con peperoni rossi e cipolla saltati in wok con salsa piccante e cipollotto", prezzo: 6 },
        { n: 147, nome: "Pollo con bambù e funghi cinesi", desc: "Fettine di pollo* con bambù e funghi", prezzo: 6 },
        { n: 148, nome: "Pollo con patate", desc: "Pollo, patate, cipollini", prezzo: 6 },
        { n: 149, nome: "Pollo limone", desc: "Pollo, limone, cipollini", prezzo: 6 }
      ]},
      { categoria: "Manzo", piatti: [
        { n: 150, nome: "Manzo con peperoni*", prezzo: 7 },
        { n: 151, nome: "Manzo con bambù e funghi cinesi*", prezzo: 7 },
        { n: 152, nome: "Manzo in salsa chili*", prezzo: 7 },
        { n: 153, nome: "Manzo con patate", prezzo: 7 },
        { n: 154, nome: "Manzo con porro", prezzo: 7 }
      ]},
      { categoria: "Gamberi", piatti: [
        { n: 155, nome: "Gamberi al curry*", prezzo: 7 },
        { n: 156, nome: "Gamberi in sale e pepe*", prezzo: 7 },
        { n: 157, nome: "Gamberi con bambù e funghi*", prezzo: 7 },
        { n: 158, nome: "Gamberi in agrodolce*", prezzo: 7 },
        { n: 159, nome: "Gamberi al chili*", prezzo: 7 },
        { n: 160, nome: "Gamberi limone", prezzo: 7 },
        { n: 161, nome: "Gamberi con patate*", prezzo: 7 }
      ]},
      { categoria: "Griglia", piatti: [
        { n: 162, nome: "Salmone grigliato", prezzo: 10 },
        { n: 163, nome: "Seppioline grigliate", prezzo: 10 },
        { n: 164, nome: "Tonno grigliato", prezzo: 12 },
        { n: 165, nome: "Gamberoni grigliati*", prezzo: 15 },
        { n: 166, nome: "Grigliata di pesce*", desc: "Salmone, tonno, spiedini di gamberi*, gamberoni* serviti con salsa teriyaki", prezzo: 15 },
        { n: 167, nome: "Salsiccia grigliata", prezzo: 10 },
        { n: 168, nome: "Spiedini di gamberi grigliati*", prezzo: 8 },
        { n: 169, nome: "Spiedini di pollo grigliato*", prezzo: 8 },
        { n: 170, nome: "Spiedini di manzo", prezzo: 10 },
        { n: 171, nome: "Spiedini di tofu fish cake", prezzo: 8 }
      ]},
      { categoria: "Contorni", piatti: [
        { n: 172, nome: "Insalata mista", prezzo: 5 },
        { n: 173, nome: "Patatine fritte*", prezzo: 5 },
        { n: 174, nome: "Verdure grigliate", prezzo: 5 },
        { n: 175, nome: "Verdure miste saltate", prezzo: 5 },
        { n: 176, nome: "Patate saltate", prezzo: 5 }
      ]},
      { categoria: "Onabe", piatti: [
        { n: 177, nome: "Onabe con manzo", prezzo: 12 },
        { n: 178, nome: "Onabe con gamberi e verdure", prezzo: 12 },
        { n: 179, nome: "Onabe con ciuffi di calamari e verdure", prezzo: 12 },
        { n: 180, nome: "Onabe con gamberoni e verdure", prezzo: 15 }
      ]}
    ]
  },

  /* ---------- 2. FIREBASE (registrazione con email + salvataggio prenotazioni) ----------
     Incolla qui la configurazione che Firebase ti dà quando registri l'app web.
     Finché resta null il sito gira in MODALITÀ DEMO (niente viene salvato davvero). */
  firebase: {
    apiKey: "AIzaSyAEnC8afPxW6XJhdZnfiTTHxZ1qun_MFwc",
    authDomain: "yugo-sestri.firebaseapp.com",
    projectId: "yugo-sestri",
    storageBucket: "yugo-sestri.firebasestorage.app",
    messagingSenderId: "725676990411",
    appId: "1:725676990411:web:9328365854d644a540204e"
  },
  /* esempio:
  firebase: {
    apiKey: "AIza...",
    authDomain: "yugo-sestri.firebaseapp.com",
    projectId: "yugo-sestri",
    storageBucket: "yugo-sestri.appspot.com",
    messagingSenderId: "1234567890",
    appId: "1:1234567890:web:abc123"
  },
  */

  /* ---------- 3. TELEGRAM e PROMO (il "cervello" su Cloudflare) ----------
     Prenotazioni, annullamenti e inviti passano da qui.
     Il token del bot NON sta nel sito: è al sicuro su Cloudflare. */
  telegram: {
    worker: "https://yugo-bot.yugosestri.workers.dev"
  },

  /* ---------- 4. INVITA AMICI (CHIUSO il 23/12/2026) ----------
     Non si prendono più punti per like e follow (legge 34/2026): adesso c'è la carta fedeltà.
     Questi testi servono solo a chi aveva già un coupon o una barra piena: li può ancora usare.
     Premio per ogni livello (il livello 1 si sblocca con 2 amici, poi 10, 25, 30, 40, 55, 70, 90, 110).
     Ogni premio vale per UNA sola persona. Quando un livello è completo, quegli amici non contano più.
     I premi veri del ristorante sono anche in telegram-worker.js (BUONI): se li cambi, cambiali in tutti e due. */
  promoInviti: {
    premi: [
      "una bibita piccola in omaggio",
      "un dolce in omaggio",
      "−10% per una persona",
      "un antipasto in omaggio",
      "−15% per una persona",
      "un roll speciale in omaggio",
      "−20% per una persona",
      "una cena gratis per una persona",
      "una cena gratis per una persona + un buono −15% per una persona"
    ],
    // Condizioni scritte sul coupon (stesso ordine dei livelli; "" = nessuna condizione)
    condizioni: [
      "", "", "Spesa minima 35 €", "", "Spesa minima 35 €", "", "Spesa minima 35 €",
      "Massimo 35 € di consumazione · al tavolo almeno 2 persone paganti a prezzo pieno",
      "Massimo 35 € di consumazione · al tavolo almeno 2 persone paganti a prezzo pieno"
    ],
    // Regole mostrate nella pagina Promo
    regole: [
      "I coupon sono validi e riscattabili esclusivamente dal lunedì al giovedì (festivi esclusi), sia in sala che per l'asporto.",
      "Ogni premio vale per una sola persona.",
      "Sconti del 10%, 15% e 20%: spesa minima 35 €.",
      "Cena gratis: massimo 35 € di consumazione, valida solo se al tavolo ci sono almeno 2 persone paganti a prezzo pieno.",
      "Quando completi un livello, gli amici di quel livello non contano più: la barra riparte da zero.",
      "Ogni coupon si usa una volta sola."
    ]
  }
};
