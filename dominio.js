/* Il sito di Yugo ora è su yugosestri.com: chi apre il vecchio indirizzo viene portato lì, sulla stessa pagina.
   Parte da solo il 23 dicembre 2026 alle 23:00, dopo la chiusura, per non toccare gli ordini della cena. */
(function () {
  if (!/\.github\.io$/.test(location.hostname) || Date.now() < Date.UTC(2026, 11, 23, 22, 0)) return;
  location.replace("https://yugosestri.com" + location.pathname.replace(/\/index\.html$/, "/") + (location.search ? location.search + "&nuovo=1" : "?nuovo=1") + location.hash);
})();
