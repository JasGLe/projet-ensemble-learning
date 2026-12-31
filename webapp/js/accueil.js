import { $, charger, toile, pct, nb, animer, doux, compter, histoire, quandVisible, surTaille } from "./outils.js";
import { confusion } from "./moteur.js";
import { hasard } from "./arbres.js";

const ILLUSTRATIONS = {
  apprendre: `<g class="il-arbres">${[0, 1, 2].map((i) => `<g style="--i:${i}" transform="translate(${28 + i * 62} 18)"><path d="M22 14 8 44M22 14 36 44" stroke="#8fb4e6" stroke-width="3" fill="none"/><circle cx="22" cy="12" r="9" fill="#1f6fd0"/><circle cx="8" cy="48" r="7" fill="${i === 1 ? "#e2407a" : "#1f6fd0"}"/><circle cx="36" cy="48" r="7" fill="#e2407a"/></g>`).join("")}</g><path class="il-vote" d="M50 82h124" stroke="#0f1b3d" stroke-width="3" stroke-linecap="round"/><circle class="il-vote" cx="112" cy="98" r="9" fill="#e2407a"/>`,
  resultats: `<g class="il-barres">${[62, 74, 68, 74].map((h, i) => `<rect x="${34 + i * 42}" y="${100 - h}" width="26" height="${h}" rx="5" fill="${i === 3 ? "#e2407a" : "#1f6fd0"}" style="--i:${i}"/>`).join("")}</g><path d="M24 101h178" stroke="#0f1b3d" stroke-width="3" stroke-linecap="round"/>`,
  explications: `${Array.from({ length: 15 }, (_, i) => `<circle cx="${42 + (i % 5) * 35}" cy="${28 + Math.floor(i / 5) * 32}" r="9" fill="${i === 8 ? "#e2407a" : "#a9c8ef"}"/>`).join("")}<g class="il-loupe"><circle cx="0" cy="0" r="21" fill="#ffffff66" stroke="#0f1b3d" stroke-width="4"/><path d="m15 15 14 14" stroke="#0f1b3d" stroke-width="6" stroke-linecap="round"/></g>`,
  patient: `<path d="M42 96a70 70 0 0 1 70-70" stroke="#1f6fd0" stroke-width="16" fill="none"/><path d="M112 26a70 70 0 0 1 70 70" stroke="#e2407a" stroke-width="16" fill="none"/><g class="il-aiguille"><path d="M112 96V46" stroke="#0f1b3d" stroke-width="5" stroke-linecap="round"/></g><circle cx="112" cy="96" r="9" fill="#0f1b3d"/>`,
};

export default async function accueil(el) {
  const [avant, apres] = await Promise.all(["avc_avant", "modele_stroke"].map(charger));
  const y = apres.test.y, pAvant = avant.p, pApres = apres.test.p.map((v) => v[0]);
  const k = confusion(pApres, y, apres.seuil), k0 = confusion(pAvant, y, 0.5);

  el.innerHTML = `
  <section class="bande nuit heros">
    <div id="recit"></div>
    <div class="champ">
      <div class="zones" id="zones"><div>Déclarés sains <span id="nS"></span></div><div>Déclarés à risque <span id="nM"></span></div></div>
      <canvas id="champ" role="img" aria-label="Chaque point est un patient de test"></canvas>
    </div>
    <div class="pied">
      <p class="legende"><span><i class="pt m"></i>A eu un AVC</span><span><i class="pt s"></i>N'en a pas eu</span></p>
      <div class="bilan" id="bilan" aria-live="polite">
        <div><b id="bVp"></b><span>AVC repérés sur 50</span></div>
        <div><b id="bFp"></b><span>fausses alertes</span></div>
        <div><b id="bEx"></b><span>de réponses justes</span></div>
      </div>
    </div>
    <label class="prudence" id="lSeuil"><span>Alerter rarement</span><input type="range" id="seuil" min="0.05" max="0.95" step="0.01" aria-label="Prudence du modèle"><span>Alerter souvent</span></label>
  </section>

  <section class="bande">
    <div class="intro"><h2>Apprentissage ensembliste : réunir plusieurs modèles pour mieux décider</h2>
      <p>Nous avons refait une étude scientifique de 2024 sur la prédiction de maladies, corrigé ses données, puis cherché à faire mieux. Voici le parcours.</p></div>
    <div class="parcours" id="parcours">
      ${[["apprendre", "Comprendre", "Regardez des arbres apprendre et voter."], ["resultats", "Résultats", "93 % annoncés, 84 % une fois les données corrigées."], ["explications", "Enquête", "Trouvez l'information qui fait tricher le modèle."], ["patient", "À vous de jouer", "Faites un pronostic, puis comparez avec le modèle."]]
        .map(([p, t, d], i) => `<a href="#${p}" style="--i:${i}"><svg viewBox="0 0 224 116" aria-hidden="true">${ILLUSTRATIONS[p]}</svg><h3>${t}</h3><p>${d}</p></a>`).join("")}
    </div>
  </section>`;

  const c = $("#champ", el), curseur = $("#seuil", el), h = hasard(5);
  const melange = y.map((_, i) => i).map((i) => [h(), i]).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
  let pos = null, etape = 0, arret = () => {}, declare = null;

  const grille = (ids, x0, larg, haut, max, out) => {
    // Le plus grand pas qui fait tenir tous les points de la zone.
    let q = Math.min(max, Math.sqrt((larg * haut) / Math.max(1, ids.length)));
    while (q > 1 && Math.ceil(ids.length / Math.max(1, Math.floor(haut / q))) * q > larg) q *= 0.985;
    const lignes = Math.max(1, Math.floor(haut / q));
    ids.forEach((i, r) => { out[i] = [x0 + Math.floor(r / lignes) * q + q / 2, (r % lignes) * q + q / 2, q * 0.36]; });
  };
  const cibles = () => {
    const w = c.clientWidth, H = c.clientHeight, out = new Array(y.length);
    if (!declare) grille(melange, 0, w, H, 40, out);
    else for (const cote of [0, 1]) {
      const ids = y.map((_, i) => i).filter((i) => declare[i] === cote).sort((a, b) => y[b] - y[a]);
      grille(ids, cote ? w * 0.65 : 0, cote ? w * 0.35 : w * 0.62, H, 14.2, out);
    }
    return out;
  };
  const dessiner = () => {
    const [g, w, H] = toile(c);
    if (declare) { g.fillStyle = "#33457a"; g.fillRect(w * 0.635, 0, 1.5, H); }
    for (const cl of [0, 1]) {
      g.fillStyle = cl ? "#ff6d9d" : "#6aa9f5";
      g.beginPath();
      pos.forEach(([a, b, r], i) => { if (y[i] === cl && r > 0) { g.moveTo(a + r, b); g.arc(a, b, cl ? r * 1.2 : r, 0, 7); } });
      g.fill();
    }
  };
  const placer = (ms = 1100) => {
    arret();
    if (!c.clientWidth || !c.clientHeight) return;      // page quittée, ou pas encore affichée
    const vers = cibles();
    if (!ms) { pos = vers; return dessiner(); }
    // Première apparition : les points surgissent sur place, en vague.
    const dep = pos ?? vers.map(([a, b]) => [a, b, 0]), W = c.clientWidth;
    const retard = vers.map((v, i) => (pos ? (dep[i][0] / W) * 0.35 : (v[0] / W) * 0.6));
    arret = animer(ms, (u) => {
      if (!c.isConnected) return;
      pos = vers.map((b, i) => { const e = doux(Math.min(1, Math.max(0, (u - retard[i]) / (1 - (pos ? 0.35 : 0.6))))); return b.map((v, j) => dep[i][j] + (v - dep[i][j]) * e); });
      if (u === 1) pos = vers;
      dessiner();
    });
  };
  const bilan = (p, s, ms) => {
    const q = confusion(p, y, s);
    declare = p.map((v) => (v >= s ? 1 : 0));
    compter($("#bVp", el), q.vp, undefined, ms);
    compter($("#bFp", el), q.fp, undefined, ms);
    compter($("#bEx", el), (100 * (q.vp + q.vn)) / y.length, (v) => pct(v, 0), ms);
    $("#nS", el).textContent = nb(q.vn + q.fn, 0);
    $("#nM", el).textContent = nb(q.vp + q.fp, 0);
  };
  const scene = (i) => {
    etape = i;
    $("#zones", el).classList.toggle("cache", !i);
    $("#bilan", el).classList.toggle("cache", !i);
    $("#lSeuil", el).classList.toggle("cache", i !== 3);
    if (!i) { declare = null; if (pos) pos = null; }
    else if (i === 1) bilan(pAvant, 0.5);
    else { bilan(pApres, apres.seuil); regler(apres.seuil); }
    placer(i ? 1200 : 1500);
  };
  const regler = (s) => { curseur.value = 1 - s; curseur.style.setProperty("--p", `${((1 - s - 0.05) / 0.9) * 100}%`); };
  curseur.oninput = () => { const s = 1 - curseur.value; regler(s); bilan(pApres, s, 250); placer(450); };

  histoire($("#recit", el), [
    { titre: "Qui va faire un AVC ?", texte: `Chaque point est un vrai patient de notre test : ${nb(y.length, 0)} personnes, dont 50 ont eu un AVC. Le modèle doit retrouver les points roses.`, suite: "Lancer un premier modèle" },
    { titre: "Il a raison à 95 %, mais il rate tous les AVC", texte: `Les malades sont rares. Le modèle a compris qu'il suffit de répondre « sain » presque à chaque fois. Résultat : ${k0.vp} AVC repéré.`, suite: "Corriger le modèle" },
    { titre: `Corrigé, il repère ${k.vp} AVC sur 50`, texte: `Nous lui avons appris à donner plus d'importance aux cas rares. Le prix à payer : ${k.fp} personnes saines sont alertées pour rien.`, suite: "Essayer moi-même" },
    { titre: "À vous de régler sa prudence", texte: "Déplacez le curseur. Alerter plus souvent repère plus de malades, mais inquiète aussi plus de personnes saines. Il n'y a pas de réglage parfait." },
  ], scene, "h1");
  quandVisible($("#parcours", el), () => $("#parcours", el).classList.add("vu"));
  let w0 = c.clientWidth, h0 = c.clientHeight;
  surTaille(c, () => { if (c.clientWidth !== w0 || c.clientHeight !== h0) { w0 = c.clientWidth; h0 = c.clientHeight; placer(0); } });
}
