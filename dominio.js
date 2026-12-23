/* Il sito di Yugo ora è su yugosestri.com: chi apre il vecchio indirizzo viene portato lì, sulla stessa pagina. */
(function () {
  if (!/\.github\.io$/.test(location.hostname)) return;
  location.replace("https://yugosestri.com" + location.pathname.replace(/\/index\.html$/, "/") + (location.search ? location.search + "&nuovo=1" : "?nuovo=1") + location.hash);
})();
