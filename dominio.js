/* Il sito di Yugo ora è su yugosestri.com: chi apre il vecchio indirizzo viene portato lì, sulla stessa pagina. */
(function () {
  if (!/\.github\.io$/.test(location.hostname)) return;
  location.replace("https://yugosestri.com" + location.pathname.replace(/\/index\.html$/, "/") + (location.search ? location.search + "&nuovo=1" : "?nuovo=1") + location.hash);
})();
/* Telefoni molto vecchi: se il programma del sito non parte, invece di pulsanti che non rispondono mostriamo telefono e menu.
   Scritto apposta in modo semplice: deve funzionare anche dove il resto non funziona. */
window.addEventListener("load", function () {
  setTimeout(function () {
    var casa = document.querySelector("#view-home .stack"), b;
    if (window.yugoPartito || !casa) return;
    b = document.createElement("div"); b.className = "avviso-rosso";
    b.innerHTML = '<div><b>Questo telefono non riesce ad aprire tutto il sito</b><p>Prenota o ordina chiamando <a href="tel:+3901851771400">0185 177 1400</a>, oppure guarda il <a href="pranzo.pdf">menu in PDF</a>.</p><p>Your phone can\'t open the full site: please call +39 0185 177 1400.</p></div>';
    casa.insertBefore(b, casa.firstChild);
  }, 4000);
});
