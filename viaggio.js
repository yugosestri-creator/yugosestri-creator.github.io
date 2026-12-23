/* Yugo – il viaggio dell'ordine a casa: il ristorante, il motorino sul lungomare e la casa del cliente.
   Si carica solo quando serve (dopo un ordine con consegna). Si muovono solo spostamenti e trasparenze: leggero anche sui telefoni vecchi. */
const NERO = "#0B1428", ORO = "#E2C27C";
const caso = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const uri = (svg) => `url("data:image/svg+xml,${svg.replace(/#/g, "%23").replace(/</g, "%3C").replace(/>/g, "%3E").replace(/"/g, "'")}")`;

/* Le case colorate di Sestri viste di notte dal mare: una striscia che si ripete */
function case_(larg, alt, seme, tinte, finestre) {
  const r = caso(seme); let x = 0, o = "";
  while (x < larg - 24) {
    const w = Math.min(larg - x, 34 + r() * 30), h = alt * (0.52 + r() * 0.36), y = alt - h, c = tinte[(r() * tinte.length) | 0];
    o += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(w + 0.6).toFixed(1)}" height="${h.toFixed(1)}" fill="${c}"/><path d="M${(x - 2).toFixed(1)} ${y.toFixed(1)}h${(w + 4).toFixed(1)}l-5-6h${(-w + 6).toFixed(1)}z" fill="#5A3327"/>`;
    const n = Math.max(2, (w / 13) | 0), p = (w - n * 5.4) / (n + 1);
    for (let yy = y + 9, k = 0; yy < alt - 10; yy += 14, k++) for (let i = 0; i < n; i++) {
      const xx = x + p + i * (5.4 + p), luce = r() < finestre;
      o += `<rect x="${(xx - 1.6).toFixed(1)}" y="${yy.toFixed(1)}" width="8.6" height="8" fill="#1E4037" opacity=".75"/><rect x="${xx.toFixed(1)}" y="${yy.toFixed(1)}" width="5.400" height="8" fill="${luce ? "#FFD98A" : "#22304E"}"/>`;
    }
    x += w;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${larg}" height="${alt}" viewBox="0 0 ${larg} ${alt}">${o}</svg>`;
}
const palme = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="120" viewBox="0 0 420 120"><g fill="none" stroke-linecap="round">${[[60, 1], [250, 0.86], [350, 1.06]].map(([x, k]) => `<g transform="translate(${x} 120) scale(${k})"><path d="M0 0c2-30-2-52 5-78" stroke="#3B2A22" stroke-width="5"/><g stroke="#14382F" stroke-width="5"><path d="M5-78c-12-14-26-14-38-4"/><path d="M5-78c-8-18-20-24-32-22"/><path d="M5-78c12-14 26-13 37-2"/><path d="M5-78c8-18 20-23 32-20"/><path d="M5-78c-8-2-22 4-28 18"/><path d="M5-78c10-2 22 5 27 19"/></g></g>`).join("")}${[150, 310].map((x) => `<path d="M${x} 120V46q0-12 13-12" stroke="#1B2B4C" stroke-width="3.500"/><circle cx="${x + 15}" cy="36" r="4.500" fill="#FFE3A6" stroke="none"/><circle cx="${x + 15}" cy="36" r="15" fill="#FFD98A" opacity=".18" stroke="none"/>`).join("")}</g></svg>`;

const ruota = (x) => `<g class="vg-ruota" style="transform-origin:${x}px 92px"><circle cx="${x}" cy="92" r="13" fill="#11151F"/><circle cx="${x}" cy="92" r="7.500" fill="#C9CFDA"/><circle cx="${x}" cy="92" r="2.400" fill="#11151F"/><path d="M${x} 85v14M${x - 7} 92h14" stroke="#7D8698" stroke-width="1.600"/></g>`;
/* Il motorino: rosso, con il cassone Yugo e un nigiri che fa da passeggero */
const MOTO = `<svg viewBox="0 0 170 112" width="170" height="112" aria-hidden="true">
  <g class="vg-nig"><rect x="14" y="7" width="44" height="17" rx="8.500" fill="#F6F3EB"/><path d="M11 13c4-13 44-14 50-1 2 7-2 9-6 9.500-12 1.500-27 1.500-39 0-4-.5-6-3.500-5-8.500z" fill="#F5803F"/><path d="M23 4.500l-4 14M33 2.500l-4 17M43 2.500l-4 17M52 5l-3 14" stroke="#FFD0AA" stroke-width="2.600" fill="none"/><g class="vg-occhi"><circle cx="41" cy="12" r="5.600" fill="#fff"/><circle cx="53" cy="13" r="5.600" fill="#fff"/><circle cx="43" cy="12.500" r="2.700" fill="${NERO}"/><circle cx="55" cy="13.500" r="2.700" fill="${NERO}"/></g></g>
  <g class="vg-cassa"><rect x="8" y="24" width="52" height="40" rx="6" fill="#0E2147" stroke="${ORO}" stroke-width="2"/><path d="M8 34h52" stroke="${ORO}" stroke-width="1.400" opacity=".7"/><text x="34" y="53" text-anchor="middle" font-family="inherit" font-size="13.500" font-weight="800" letter-spacing="1" fill="${ORO}">YUGO</text></g>
  <path d="M16 78c0-10 9-14 22-14h32c6 0 9 3 9 8l1 14h22l13-44h9l-9 46c-1 5-4 8-9 8H58c-1-9-8-15-17-15-8 0-14 4-17 10-5-2-8-7-8-13z" fill="#D8362F"/><path d="M20 76c1-6 8-8 18-8h30c4 0 6 2 6 5" stroke="#FF8A7C" stroke-width="2.400" fill="none" stroke-linecap="round" opacity=".8"/>
  <path d="M46 62h30c4 0 5 2 5 4H44c0-2 0-4 2-4z" fill="#2A1B1B"/><path d="M121 45l-9-10h-8" stroke="#2B3347" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M118 41c3-10 3-18-1-25 7 5 11 15 9 27z" fill="#BFE0F2" opacity=".45"/>
  <circle cx="125" cy="52" r="5.500" fill="#FFF2C8"/><path d="M119 80h20c1 6-2 9-6 9h-11z" fill="#B3261F"/>
  <path d="M76 62c-2-12 2-24 12-27 8 1 10 8 9 14l-3 14z" fill="#16305F"/><path d="M80 62l16 3 3 19h9" stroke="#0F2347" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M90 41l17-5" stroke="#1D3F7A" stroke-width="6.500" stroke-linecap="round"/><circle cx="108" cy="35.500" r="3.400" fill="#EFC19B"/>
  <circle cx="93" cy="24" r="10" fill="#EFC19B"/><path d="M80.500 27c-2-12 4-19.500 13-19.500s14 6.500 12.500 14c-6-1.500-9.500-1-12 1.200-3.500 3.200-7.500 4.800-13.500 4.300z" fill="#F7F2E8"/><path d="M86 9.800c4-2.600 11-2.800 15 .2l-1.500 3.600c-4-2-8-2-12 0z" fill="#D8362F"/><path d="M95 22c4-2 8-2.500 10.500-1l-.6 5c-4 .6-8 .4-10.500-.8z" fill="#27406F" opacity=".85"/><circle cx="101" cy="30" r="1" fill="#8A4B2F"/><path d="M96 31.500c1.500 1.200 3 1.300 4.500.5" stroke="#8A4B2F" stroke-width="1.200" fill="none" stroke-linecap="round"/>
  ${ruota(41)}${ruota(129)}</svg>`;
/* Il ristorante: insegna al neon come quella vera */
const YUGO = `<svg viewBox="0 0 170 150" width="170" height="150" aria-hidden="true"><rect x="118" y="0" width="13" height="9" fill="#5A3327"/><rect x="8" y="14" width="154" height="136" fill="#24427F"/><rect x="8" y="14" width="154" height="136" fill="none" stroke="#3A5FA8" stroke-width="1.500"/><path d="M2 17h166l-6-11H8z" fill="#122550"/>
  <g class="vg-neon"><text x="85" y="47" text-anchor="middle" font-family="inherit" font-size="29" font-weight="700" letter-spacing="3" fill="#F6F28C" stroke="#6FD0FF" stroke-width="5" stroke-opacity=".28" paint-order="stroke">YUGO</text></g>
  <path d="M8 58h154v12H8z" fill="#C4152F"/>${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${8 + i * 28} 58h14v12h-14z" fill="#F7EFE2"/>`).join("")}${Array.from({ length: 11 }, (_, i) => `<path d="M${8 + i * 14} 70h14a7 6 0 0 1-14 0z" fill="${i % 2 ? "#C4152F" : "#F7EFE2"}"/>`).join("")}
  <rect x="18" y="82" width="86" height="54" rx="3" fill="#FFD68C"/><rect x="18" y="82" width="86" height="54" rx="3" fill="none" stroke="${ORO}" stroke-width="3"/>
  <g class="vg-cuoco"><path d="M48 136v-14c0-8 6-12 13-12s13 4 13 12v14z" fill="#fff"/><circle cx="61" cy="103" r="8.500" fill="#EFC19B"/><path d="M52 99c-5-2-4-11 3-10 2-6 11-6 13 0 7-1 8 8 2 10v3H52z" fill="#fff"/><circle cx="58" cy="103.500" r="1.100" fill="${NERO}"/><circle cx="64.500" cy="103.500" r="1.100" fill="${NERO}"/><path d="M58.500 107c2 1.500 4 1.500 5.500 0" stroke="#A4593A" stroke-width="1.200" fill="none" stroke-linecap="round"/></g>
  <g class="vg-lama"><path d="M76 126l13-9 3 4-13 9z" fill="#DDE4EE"/><path d="M71 131l6-5 2 3-6 5z" fill="#4A2F22"/></g><path d="M22 130h80v6H22z" fill="#8A5A3C"/><rect x="30" y="124" width="15" height="6" rx="3" fill="#F5803F"/><rect x="30" y="127" width="15" height="4" rx="2" fill="#F6F3EB"/><rect x="84" y="124" width="13" height="6" rx="3" fill="#F5803F"/><rect x="84" y="127" width="13" height="4" rx="2" fill="#F6F3EB"/>
  <rect x="116" y="82" width="34" height="68" rx="3" fill="#0C1730" stroke="${ORO}" stroke-width="2.500"/><rect x="121" y="88" width="24" height="34" fill="#FFD68C" opacity=".8"/><circle cx="145" cy="118" r="1.800" fill="${ORO}"/></svg>`;
/* La casa del cliente: la porta si apre e sullo zerbino arriva il sushi */
const CASA = `<svg viewBox="0 0 160 160" width="160" height="160" aria-hidden="true"><rect x="14" y="44" width="132" height="116" fill="#E58E5E"/><path d="M4 48L80 8l76 40z" fill="#7A3B2A"/><path d="M4 48h152v5H4z" fill="#5A2A1E"/><circle cx="80" cy="33" r="6.500" fill="#FFE3A6"/>
  ${[[28, 64], [104, 64], [104, 108]].map(([x, y], i) => `<rect x="${x}" y="${y}" width="28" height="30" fill="#FFDf94"/><path d="M${x + 14} ${y}v30M${x} ${y + 15}h28" stroke="#A85A38" stroke-width="2"/><rect x="${x - 9}" y="${y - 1}" width="8" height="32" fill="#1F5A48"/><rect x="${x + 29}" y="${y - 1}" width="8" height="32" fill="#1F5A48"/>${i === 0 ? `<g class="vg-gatto"><path d="M35 94c-2-9 1-14 6-15l1-4 3 3h3l3-3 1 5c4 2 4 8 3 14z" fill="#2B2233"/><circle cx="45" cy="82" r="1.100" fill="#FFE27A"/><circle cx="49.500" cy="82" r="1.100" fill="#FFE27A"/></g>` : ""}`).join("")}
  <rect x="32" y="108" width="34" height="52" fill="#FFE9B8"/><g class="vg-porta"><rect x="32" y="108" width="34" height="52" fill="#2C5B8A"/><rect x="37" y="114" width="24" height="16" fill="#24507A"/><rect x="37" y="135" width="24" height="18" fill="#24507A"/><circle cx="61" cy="134" r="2" fill="${ORO}"/></g><path d="M24 160h50v-3H24z" fill="#6B4630"/>
  ${[[20, 118, "#C4152F"], [94, 146, "#C4152F"], [141, 146, "#C4152F"]].slice(1).map(([x, y, c]) => `<path d="M${x - 6} ${y + 14}h12l2-9h-16z" fill="#8E4B32"/><g fill="${c}"><circle cx="${x - 5}" cy="${y + 2}" r="4"/><circle cx="${x + 4}" cy="${y}" r="4.500"/><circle cx="${x}" cy="${y - 4}" r="4"/></g>`).join("")}</svg>`;
const PACCO = `<svg viewBox="0 0 56 44" width="56" height="44" aria-hidden="true"><path d="M8 14h40l-3 28H11z" fill="#F7EFE2"/><path d="M8 14h40l-1 8H9z" fill="#C4152F"/><path d="M20 14c0-14 16-14 16 0" stroke="${ORO}" stroke-width="2.600" fill="none"/><text x="28" y="36" text-anchor="middle" font-family="inherit" font-size="10" font-weight="800" fill="#0E2147">YUGO</text></svg>`;

const STILE = `
.viaggio { position: relative; height: 212px; margin: 4px 0 14px; border-radius: 26px; overflow: hidden; isolation: isolate; contain: strict; background: linear-gradient(180deg, #071433 0%, #12295C 46%, #2B4C86 66%, #0B1D42 66.500%, #0A1937 100%); text-align: left; }
.viaggio > *, .viaggio svg { position: absolute; display: block; }
.vg-stelle { inset: 0 0 50% 0; background: radial-gradient(1.200px 1.200px at 12% 30%, #fff, transparent), radial-gradient(1px 1px at 28% 62%, #fff, transparent), radial-gradient(1.400px 1.400px at 44% 18%, #fff, transparent), radial-gradient(1px 1px at 61% 48%, #fff, transparent), radial-gradient(1.300px 1.300px at 88% 58%, #fff, transparent), radial-gradient(1px 1px at 6% 80%, #fff, transparent), radial-gradient(1px 1px at 72% 82%, #fff, transparent); animation: vg-brilla 3.200s ease-in-out infinite alternate; }
.vg-luna { right: 15%; top: 18px; width: 34px; height: 34px; border-radius: 50%; background: #FDF3D0; box-shadow: 0 0 0 9px rgb(253 243 208 / .1), 0 0 44px 10px rgb(253 243 208 / .28); }
.vg-riflesso { right: calc(15% + 5px); top: 141px; width: 24px; height: 28px; background: repeating-linear-gradient(180deg, rgb(253 243 208 / .55) 0 2px, transparent 2px 6px); animation: vg-onda 2.400s ease-in-out infinite alternate; }
.vg-corsa { left: 0; bottom: 0; height: 100%; width: 1440px; }
.vg-case { left: 0; bottom: 72px; height: 74px; width: 1440px; background: ${uri(case_(720, 74, 77, ["#C98A5B", "#B96F57", "#C7A467", "#A9756B", "#B58C76", "#CFAE7E"], 0.42))} 0 100% / 720px 74px repeat-x; opacity: .92; }
.vg-palme { left: 0; bottom: 42px; height: 120px; width: 1680px; background: ${uri(palme)} 0 100% / 420px 120px repeat-x; }
.vg-strada { left: 0; right: 0; bottom: 0; height: 44px; background: linear-gradient(180deg, #59627A 0 3px, #20283C 3px 100%); }
.vg-righe { left: 0; bottom: 17px; height: 4px; width: 1680px; background: repeating-linear-gradient(90deg, #E9EDF6 0 34px, transparent 34px 70px); opacity: .75; }
.vg-negozio, .vg-casa { bottom: 38px; transition: transform 1.500s cubic-bezier(.5, 0, .3, 1); will-change: transform; }
.vg-negozio { left: 14px; width: 170px; height: 150px; } .vg-casa { right: 10px; width: 160px; height: 160px; transform: translateX(340px); }
.vg-moto { left: 50%; bottom: 10px; width: 170px; height: 112px; margin-left: -62px; transition: transform 1.500s cubic-bezier(.45, .05, .3, 1); will-change: transform; }
.vg-moto > svg { left: 0; top: 0; transform-origin: 40% 100%; }
.vg-faro { left: 126px; top: 26px; width: 190px; height: 74px; background: linear-gradient(90deg, rgb(255 242 200 / .5), transparent 92%); clip-path: polygon(0 34%, 100% 0, 100% 100%, 0 44%); opacity: 0; transition: opacity .5s; }
.vg-vento { left: -70px; top: 24px; width: 66px; height: 60px; opacity: 0; background: linear-gradient(90deg, transparent, rgb(255 255 255 / .6)) 100% 8px / 40px 2px no-repeat, linear-gradient(90deg, transparent, rgb(255 255 255 / .45)) 60% 30px / 54px 2px no-repeat, linear-gradient(90deg, transparent, rgb(255 255 255 / .5)) 100% 50px / 34px 2px no-repeat; }
.vg-pacco { right: 98px; bottom: 32px; width: 56px; height: 44px; opacity: 0; } .vg-pacco svg { inset: 0; }
.vg-cuori { right: 96px; bottom: 82px; width: 60px; height: 60px; pointer-events: none; } .vg-cuori i { position: absolute; left: 20px; bottom: 0; font-style: normal; font-size: 19px; opacity: 0; }
.vg-fumo { left: 133px; bottom: 182px; width: 12px; height: 12px; border-radius: 50%; background: rgb(255 255 255 / .5); opacity: 0; }
.viaggio text { user-select: none; -webkit-user-select: none; }
/* 1. al ristorante */
.viaggio[data-tappa="negozio"] .vg-moto { transform: translateX(44px); }
.viaggio[data-tappa="negozio"] .vg-moto > svg { animation: vg-minimo .22s linear infinite alternate; }
.viaggio .vg-neon { animation: vg-neon 4s linear infinite; }
.viaggio[data-cucina] .vg-lama { animation: vg-taglia .34s ease-in-out infinite alternate; transform-box: fill-box; transform-origin: 0 100%; }
.viaggio[data-cucina] .vg-cuoco { animation: vg-su .34s ease-in-out infinite alternate; }
.viaggio[data-cucina] .vg-fumo { animation: vg-fumo 2.600s ease-out infinite; } .viaggio[data-cucina] .vg-fumo.b { animation-delay: 1.300s; }
/* 2. sul lungomare */
.viaggio[data-tappa="viaggio"] .vg-negozio { transform: translateX(-420px); }
.viaggio[data-tappa="viaggio"] .vg-moto { transform: translateX(-14px); }
.viaggio[data-tappa="viaggio"] .vg-moto > svg { animation: vg-corri .3s ease-in-out infinite alternate; }
.viaggio[data-tappa="viaggio"] .vg-faro { opacity: 1; }
.viaggio[data-tappa="viaggio"] .vg-vento { animation: vg-vento .5s linear infinite; }
.viaggio[data-tappa="viaggio"] .vg-ruota, .viaggio.parte .vg-ruota { animation: vg-gira .42s linear infinite; }
.viaggio[data-tappa="viaggio"] .vg-nig { animation: vg-salta .3s ease-in-out infinite alternate; }
.viaggio[data-tappa="viaggio"] .vg-case { animation: vg-scorri1 15s linear infinite; }
.viaggio[data-tappa="viaggio"] .vg-palme { animation: vg-scorri2 3.400s linear infinite; }
.viaggio[data-tappa="viaggio"] .vg-righe { animation: vg-scorri3 .3s linear infinite; }
/* ritiro: niente motorino, il sacchetto aspetta davanti al ristorante */
.viaggio.ritiro .vg-moto, .viaggio.ritiro .vg-casa { display: none; } .viaggio.ritiro .vg-negozio { left: 50%; margin-left: -85px; } .viaggio.ritiro .vg-fumo { left: calc(50% + 34px); }
.viaggio.ritiro .vg-pacco { right: calc(50% - 138px); bottom: 30px; } .viaggio.ritiro .vg-cuori { right: calc(50% - 140px); bottom: 76px; }
.viaggio[data-tappa="pronto"] .vg-pacco { animation: vg-pacco .75s .3s cubic-bezier(.3, 1.500, .5, 1) both; } .viaggio[data-tappa="pronto"] .vg-cuori i { animation: vg-cuore 2.200s .9s ease-out infinite; }
/* 3. a casa */
.viaggio[data-tappa="arrivo"] .vg-negozio { transition: none; transform: translateX(-420px); }
.viaggio[data-tappa="arrivo"] .vg-casa { transform: none; }
.viaggio[data-tappa="arrivo"] .vg-moto { transform: translateX(-92px); }
.viaggio[data-tappa="arrivo"] .vg-porta { transform-box: fill-box; transform-origin: 0 50%; animation: vg-porta .7s 1.350s ease-in-out both; }
.viaggio[data-tappa="arrivo"] .vg-pacco { animation: vg-pacco .75s 1.650s cubic-bezier(.3, 1.500, .5, 1) both; }
.viaggio[data-tappa="arrivo"] .vg-cuori i { animation: vg-cuore 2.200s 2.200s ease-out infinite; } .vg-cuori i:nth-child(2) { left: 34px; animation-delay: 2.700s !important; } .vg-cuori i:nth-child(3) { left: 4px; animation-delay: 3.200s !important; }
.viaggio[data-tappa="arrivo"] .vg-nig { animation: vg-salta .42s ease-in-out infinite alternate; }
.viaggio.fermo .vg-negozio, .viaggio.fermo .vg-casa, .viaggio.fermo .vg-moto { transition: none; }
@keyframes vg-brilla { to { opacity: .55; } } @keyframes vg-onda { from { transform: translateX(-3px); } to { transform: translateX(3px) scaleY(.94); } }
@keyframes vg-minimo { to { transform: translateY(.8px); } } @keyframes vg-neon { 0%, 91%, 94%, 100% { opacity: 1; } 92.500% { opacity: .45; } }
@keyframes vg-taglia { from { transform: rotate(-16deg) translateY(-4px); } to { transform: rotate(7deg); } } @keyframes vg-su { to { transform: translateY(1.400px); } }
@keyframes vg-fumo { from { opacity: .7; transform: scale(.5); } to { opacity: 0; transform: translate(16px, -36px) scale(2.600); } }
@keyframes vg-corri { from { transform: rotate(-1.600deg); } to { transform: translateY(-2.500px) rotate(.8deg); } } @keyframes vg-salta { from { transform: none; } to { transform: translateY(-4px) rotate(-3deg); } }
@keyframes vg-vento { from { opacity: 0; transform: translateX(34px); } 40% { opacity: 1; } to { opacity: 0; transform: translateX(-34px); } }
@keyframes vg-gira { to { transform: rotate(360deg); } } @keyframes vg-scorri1 { to { transform: translateX(-720px); } } @keyframes vg-scorri2 { to { transform: translateX(-840px); } } @keyframes vg-scorri3 { to { transform: translateX(-70px); } }
@keyframes vg-porta { to { transform: scaleX(.16); } } @keyframes vg-pacco { from { opacity: 0; transform: translate(-46px, -30px) scale(.5) rotate(-18deg); } 30% { opacity: 1; } to { opacity: 1; transform: none; } }
@keyframes vg-cuore { 0% { opacity: 0; transform: scale(.4); } 25% { opacity: 1; } 100% { opacity: 0; transform: translateY(-58px) scale(1.150) rotate(12deg); } }
@media (prefers-reduced-motion: reduce) { .viaggio *, .viaggio { animation: none !important; transition: none !important; } .viaggio[data-tappa="arrivo"] .vg-pacco { opacity: 1; } .viaggio[data-tappa="arrivo"] .vg-porta { transform: scaleX(.16); } }
`;
function stile() {
  if (document.getElementById("viaggio-stile")) return;
  const s = document.createElement("style"); s.id = "viaggio-stile"; s.textContent = STILE; document.head.appendChild(s);
}
const TAPPE = { consegna: ["negozio", "negozio", "viaggio", "arrivo"], ritiro: ["negozio", "negozio", "pronto", "pronto"] };
/* fase: 0 ricevuto · 1 in cucina · 2 in viaggio · 3 consegnato. tutto = true fa vedere prima il viaggio intero, poi si ferma sulla fase vera */
export function viaggio(host, fase, tutto, modo) {
  stile();
  const casa = modo !== "ritiro", el = document.createElement("div"); el.className = "viaggio fermo" + (casa ? "" : " ritiro"); el.setAttribute("aria-hidden", "true");
  el.innerHTML = `<div class="vg-stelle"></div><div class="vg-luna"></div><div class="vg-riflesso"></div><div class="vg-case"></div><div class="vg-strada"></div><div class="vg-palme"></div><div class="vg-righe"></div>
    <div class="vg-negozio">${YUGO}</div><div class="vg-fumo"></div><div class="vg-fumo b"></div><div class="vg-casa">${CASA}</div><div class="vg-pacco">${PACCO}</div><div class="vg-cuori"><i>❤️</i><i>🍣</i><i>❤️</i></div>
    <div class="vg-moto"><div class="vg-faro"></div><div class="vg-vento"></div>${MOTO}</div>`;
  const tappa = (t, cucina) => { el.dataset.tappa = t; el.toggleAttribute("data-cucina", !!cucina); };
  const ferma = () => tappa(TAPPE[casa ? "consegna" : "ritiro"][fase] || "negozio", fase < 2);
  if (tutto && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    tappa("negozio", true);
    const passi = casa ? [[1500, () => el.classList.add("parte")], [1700, () => tappa("viaggio")], [5600, () => tappa("arrivo")]] : [[2600, () => tappa("pronto", true)]];
    if (fase < 3) passi.push([casa ? 10800 : 6800, () => { el.classList.add("fermo"); el.classList.remove("parte"); el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700 }); ferma(); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove("fermo"))); }]);
    passi.forEach(([t, f]) => setTimeout(() => { if (el.isConnected) f(); }, t));
  } else ferma();
  host.replaceChildren(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove("fermo")));
  return el;
}
