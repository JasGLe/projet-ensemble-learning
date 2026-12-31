import { $, charger, choix, toile, nb, pct, infobulle, surTaille } from "./outils.js";
import { arbreSeul, bagging, boosting, stacking, courbe, exactitude } from "./arbres.js";

const TEXTES = {
  arbre: ["Un arbre seul", "Il découpe le plan en rectangles, une question à la fois : « glycémie supérieure à 127 ? ». Facile à lire, mais une petite modification des données peut changer tout l'arbre."],
  bagging: ["Bagging : des avis indépendants", "Chaque arbre apprend sur un tirage au hasard des patients, puis tous votent. Les erreurs des uns compensent celles des autres et la frontière devient plus douce. La forêt aléatoire repose sur cette idée."],
  boosting: ["Boosting : apprendre de ses erreurs", "Les arbres se suivent, et chacun corrige ce que les précédents ont raté. Très efficace, mais avec trop d'arbres il finit par apprendre les patients par cœur."],
  stacking: ["Stacking : un arbitre", "Quatre modèles différents donnent leur avis, et un arbitre apprend à qui faire confiance. Il apprend sur des patients que les modèles n'ont pas vus, sinon il préférerait celui qui a retenu les réponses par cœur."],
};
const X0 = 50, X1 = 200, Y0 = 18, Y1 = 60;
const normer = (x) => [(x[0] - 120) / 30, (x[1] - 32) / 7];
// Du bleu (sain) au rose (malade), en passant par un gris neutre.
const teinte = (p) => {
  const a = [150, 193, 243], m = [240, 242, 247], b = [245, 150, 184], t = p < 0.5 ? p * 2 : (p - 0.5) * 2, [u, v] = p < 0.5 ? [a, m] : [m, b];
  return u.map((q, i) => q + (v[i] - q) * t);
};

export default async function apprendre(el) {
  const D = await charger("atelier");
  let sorte = "bagging", n = 25, prof = 3, vus = "test", m, f;
  el.innerHTML = `
  <section class="bande">
    <div class="intro"><h1>Entraînez votre propre ensemble</h1>
      <p>Un ensemble réunit plusieurs modèles pour prendre une meilleure décision. Ici, il apprend dans votre navigateur à reconnaître le diabète chez ${D.train.length} patientes, avec deux mesures seulement.</p></div>
    <div class="outils"><div id="sorte"></div></div>
    <div class="atelier">
      <div>
        <canvas class="surface" id="surface" role="img" aria-label="Frontière de décision du modèle selon la glycémie et l'IMC"></canvas>
        <div class="outils" style="margin:14px 0 0;justify-content:space-between"><p class="legende"><span><i class="pt m"></i>Diabétique</span><span><i class="pt s"></i>Non diabétique</span><span>Fond : avis du modèle</span></p><div id="vus"></div></div>
      </div>
      <div class="panneau">
        <div><h2 style="font-size:23px;margin-bottom:8px" id="titre"></h2><p style="color:var(--gris)" id="texte"></p></div>
        <label id="lN">Nombre d'arbres<output id="oN"></output><input type="range" id="rN" min="1" max="100"></label>
        <label>Profondeur des arbres<output id="oP"></output><input type="range" id="rP" min="1" max="7"></label>
        <div class="scores"><div><b id="sTr"></b><span>d'exactitude sur les patientes déjà vues</span></div><div><b id="sTe"></b><span>sur ${D.test.length} patientes jamais vues</span></div></div>
        <div id="graphe"></div>
      </div>
    </div>
    <h3 style="margin-top:40px" id="tMembres"></h3>
    <div class="membres" id="membres"></div>
  </section>
  <section class="bande ciel">
    <div class="intro"><h2>Trois expériences à essayer</h2></div>
    <div class="essais">
      <div><h3>Faire apprendre par cœur</h3><p>Avec un boosting de 100 arbres profonds, le score monte sur les patientes déjà vues, mais pas sur les autres. C'est le surapprentissage.</p><button class="lien" data-e="boosting,100,7">Lancer l'expérience</button></div>
      <div><h3>Comparer un arbre et cent</h3><p>Même profondeur, mais un seul arbre puis un vote. Regardez surtout la frontière, plus nuancée avec cent arbres.</p><button class="lien" data-e="bagging,1,5">Un arbre</button><button class="lien" data-e="bagging,100,5">Cent arbres</button></div>
      <div><h3>Voir qui l'arbitre écoute</h3><p>Le stacking donne un poids à chaque modèle. Un modèle simple peut peser plus lourd que des modèles plus complexes.</p><button class="lien" data-e="stacking,25,3">Lancer l'expérience</button></div>
    </div>
    <p class="note" style="margin-top:34px">Démonstration simplifiée : deux variables du jeu Pima (glycémie et IMC) et un découpage unique. Les modèles de l'étude utilisent toutes les variables et sont réglés par validation croisée.</p>
  </section>`;

  const surf = $("#surface", el);
  const fond = (c, g, w, h, fct, pas) => {
    const cw = Math.ceil(w / pas), ch = Math.ceil(h / pas), im = new ImageData(cw, ch);
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
      const p = fct([X0 + ((i + 0.5) / cw) * (X1 - X0), Y1 - ((j + 0.5) / ch) * (Y1 - Y0)]), k = 4 * (j * cw + i);
      const t = teinte(p); im.data[k] = t[0]; im.data[k + 1] = t[1]; im.data[k + 2] = t[2]; im.data[k + 3] = 255;
    }
    const o = document.createElement("canvas"); o.width = cw; o.height = ch; o.getContext("2d").putImageData(im, 0, 0);
    g.imageSmoothingEnabled = false; g.drawImage(o, 0, 0, w, h);
  };
  const px = (x, w) => ((x - X0) / (X1 - X0)) * w, py = (v, h) => ((Y1 - v) / (Y1 - Y0)) * h;
  const dessiner = () => {
    const [g, w, h] = toile(surf);
    fond(surf, g, w, h, f, 6);
    for (const [a, b, y] of D[vus]) {
      const x = px(a, w), v = py(b, h);
      if (x < 0 || v < 0 || x > w || v > h) continue;
      g.beginPath(); g.arc(x, v, 4.6, 0, 7); g.fillStyle = y ? "#c22560" : "#1f6fd0"; g.fill(); g.lineWidth = 1.5; g.strokeStyle = "#fff"; g.stroke();
    }
    g.fillStyle = "#0f1b3d"; g.font = "500 14px Poppins, sans-serif";
    g.fillText("IMC (kg/m²)", 12, 24); g.textAlign = "right"; g.fillText("Glycémie à 2 h (mg/dl)", w - 12, h - 28);
    g.font = "13px Poppins, sans-serif"; g.textAlign = "center";
    for (const t of [75, 100, 125, 150, 175]) g.fillText(t, px(t, w), h - 8);
    g.textAlign = "left";
    for (const t of [30, 40, 50]) g.fillText(t, 8, py(t, h) + 4);
  };
  surf.onpointermove = (e) => {
    const r = surf.getBoundingClientRect(), a = X0 + ((e.clientX - r.left) / r.width) * (X1 - X0), b = Y1 - ((e.clientY - r.top) / r.height) * (Y1 - Y0);
    infobulle(`Glycémie ${nb(a, 0)}, IMC ${nb(b, 0)}<br><b>${pct(100 * f([a, b]), 0)}</b> de risque selon le modèle`, e.clientX, e.clientY);
  };
  surf.onpointerleave = () => infobulle(null);

  const graphe = () => {
    const z = $("#graphe", el);
    if (m.poids) {
      const max = Math.max(...m.poids.map(Math.abs));
      z.innerHTML = `<h3 style="margin-bottom:10px">Poids donnés par l'arbitre</h3>` + m.noms.map((q, i) => `<div class="double" style="grid-template-columns:170px 1fr"><span>${q}</span><div class="bar"><i style="width:${(72 * Math.abs(m.poids[i])) / max}%"></i>${nb(m.poids[i], 2)}</div></div>`).join("");
      return;
    }
    if (!m.arbres || n < 2) { z.innerHTML = ""; return; }
    const tr = courbe(m, D.train), te = courbe(m, D.test), W = 400, H = 170, a = Math.floor(Math.min(...tr, ...te) / 5) * 5, b = 100;
    const X = (i) => 34 + (i / (n - 1)) * (W - 44), Y = (v) => 12 + ((b - v) / (b - a)) * (H - 40);
    const trace = (t, c) => `<polyline fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round" points="${t.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ")}"/>`;
    const grad = [a, (a + b) / 2, b];
    z.innerHTML = `<h3>Exactitude au fil des arbres (%)</h3><svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Exactitude selon le nombre d'arbres">
      ${grad.map((v) => `<line x1="34" x2="${W - 10}" y1="${Y(v)}" y2="${Y(v)}" stroke="#d5deee"/><text x="28" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="#52607f">${nb(v, v % 1 ? 1 : 0)}</text>`).join("")}
      <text x="34" y="${H - 6}" font-size="12" fill="#52607f">1 arbre</text><text x="${W - 10}" y="${H - 6}" font-size="12" text-anchor="end" fill="#52607f">${n} arbres</text>
      ${trace(tr, "#8595b8")}${trace(te, "#0f1b3d")}
      ${tr.map((v, i) => `<rect x="${X(i) - (W - 44) / n / 2}" y="8" width="${(W - 44) / n + 0.5}" height="${H - 34}" fill="transparent" data-info="<b>${i + 1} arbre${i ? "s" : ""}</b><br>Déjà vues : ${pct(v)}<br>Jamais vues : ${pct(te[i])}"/>`).join("")}</svg>
      <p class="legende"><span><i class="pt" style="background:#8595b8"></i>Déjà vues</span><span><i class="pt n"></i>Jamais vues</span></p>`;
  };
  const membres = () => {
    const z = $("#membres", el);
    const noms = m.noms ?? m.membres.map((_, i) => `Arbre ${i + 1}`);
    $("#tMembres", el).textContent = sorte === "arbre" ? "" : sorte === "stacking" ? "Les quatre avis que l'arbitre combine" : sorte === "bagging" ? "Les premiers arbres : chacun a son avis, le vote les réconcilie" : "Les premiers arbres : ce que chacun corrige";
    z.innerHTML = sorte === "arbre" ? "" : m.membres.map((_, i) => `<figure><canvas aria-hidden="true"></canvas><figcaption>${noms[i]}</figcaption></figure>`).join("");
    z.querySelectorAll("canvas").forEach((c, i) => { const [g, w, h] = toile(c); fond(c, g, w, h, m.membres[i], 3); });
  };
  const maj = () => {
    m = sorte === "arbre" ? arbreSeul(D.train, prof) : sorte === "bagging" ? bagging(D.train, prof, n) : sorte === "boosting" ? boosting(D.train, prof, n) : stacking(D.train, prof, n, normer);
    f = m.final;
    [$("#titre", el).textContent, $("#texte", el).textContent] = TEXTES[sorte];
    $("#lN", el).hidden = sorte === "arbre";
    $("#oN", el).textContent = n; $("#oP", el).textContent = prof;
    for (const [id, v, a, b] of [["#rN", n, 1, 100], ["#rP", prof, 1, 7]]) { const r = $(id, el); r.value = v; r.style.setProperty("--p", `${(100 * (v - a)) / (b - a)}%`); }
    $("#sTr", el).textContent = pct(exactitude(f, D.train)); $("#sTe", el).textContent = pct(exactitude(f, D.test));
    dessiner(); graphe(); membres();
  };
  let attente;
  const bientot = () => { cancelAnimationFrame(attente); attente = requestAnimationFrame(maj); };
  const boutons = () => choix($("#sorte", el), [["arbre", "Un arbre"], ["bagging", "Bagging"], ["boosting", "Boosting"], ["stacking", "Stacking"]], sorte, (v) => { sorte = v; bientot(); });
  boutons();
  choix($("#vus", el), [["train", "Déjà vues"], ["test", "Jamais vues"]], vus, (v) => { vus = v; dessiner(); });
  $("#rN", el).oninput = (e) => { n = +e.target.value; $("#oN", el).textContent = n; bientot(); };
  $("#rP", el).oninput = (e) => { prof = +e.target.value; $("#oP", el).textContent = prof; bientot(); };
  el.querySelectorAll("[data-e]").forEach((b) => (b.onclick = () => { const [s, a, p] = b.dataset.e.split(","); sorte = s; n = +a; prof = +p; boutons(); maj(); $("#sorte", el).scrollIntoView({ block: "start", behavior: "smooth" }); }));
  maj();
  surTaille(surf, () => { dessiner(); membres(); });
}
