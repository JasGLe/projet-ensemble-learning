import { $, $$, charger, choix, toile, nb, pct, infobulle, surTaille, animer, calme, suite } from "./outils.js";
import { arbreSeul, bagging, boosting, stacking, courbe, exactitude, lire } from "./arbres.js";

const LECONS = {
  arbre: { nom: "Un arbre", titre: "Un arbre pose des questions", texte: "« La glycémie dépasse-t-elle 133 ? » Chaque réponse coupe le plan en deux. Au bout de quelques questions, chaque zone reçoit un avis : rose pour diabétique, bleu pour non diabétique." },
  bagging: { nom: "Bagging", titre: "Le bagging fait voter une foule", texte: "Chaque arbre apprend sur un tirage différent des patientes, puis tous votent. Un arbre seul est brusque. Ensemble, ils donnent un avis plus nuancé." },
  boosting: { nom: "Boosting", titre: "Le boosting apprend de ses erreurs", texte: "Les arbres arrivent l'un après l'autre. Chacun se concentre sur ce que les précédents ont raté." },
  stacking: { nom: "Stacking", titre: "Le stacking nomme un arbitre", texte: "Quatre modèles très différents donnent leur avis. Un arbitre apprend à qui faire confiance." },
};
const X0 = 50, X1 = 200, Y0 = 18, Y1 = 60, PAS = 6;
const normer = (x) => [(x[0] - 120) / 30, (x[1] - 32) / 7];
const sig = (z) => 1 / (1 + Math.exp(-z));
// Du bleu (sain) au rose (malade), en passant par un gris neutre.
const teinte = (p) => {
  const a = [150, 193, 243], m = [240, 242, 247], b = [245, 150, 184], t = p < 0.5 ? p * 2 : (p - 0.5) * 2, [u, v] = p < 0.5 ? [a, m] : [m, b];
  return u.map((q, i) => q + (v[i] - q) * t);
};

export default async function apprendre(el) {
  const D = await charger("atelier");
  let sorte = "arbre", n = 25, prof = 3, vus = "test", m, f, arret = () => {}, points = [];
  el.innerHTML = `
  <section class="bande">
    <div class="intro"><h1>Regardez une machine apprendre</h1>
      <p>Elle doit reconnaître le diabète avec deux mesures : la glycémie et l'IMC. Chaque point est une patiente. Commencez par un arbre, puis comparez.</p></div>
    <div class="outils"><div id="sorte"></div></div>
    <div class="atelier">
      <div>
        <canvas class="surface" id="surface" role="img" aria-label="Avis du modèle selon la glycémie et l'IMC"></canvas>
        <p class="legende" style="margin-top:14px"><span><i class="pt m"></i>Diabétique</span><span><i class="pt s"></i>Non diabétique</span><span><i class="pt erreur"></i>Le modèle se trompe</span></p>
      </div>
      <div class="panneau">
        <div id="lecon"></div>
        <div class="outils" style="margin:0"><button class="bouton" id="jouer">Revoir l'apprentissage</button><b class="compteur" id="etat" aria-live="off"></b></div>
        <label id="lN">Nombre d'arbres<output id="oN"></output><input type="range" id="rN" min="1" max="100"></label>
        <div class="notes-m" id="scores">
          <div><span>Patientes déjà vues</span><div class="piste"><i id="jTr"></i></div><b id="sTr"></b></div>
          <div><span>Patientes jamais vues</span><div class="piste"><i id="jTe"></i></div><b id="sTe"></b></div>
          <p class="note">Bonnes réponses sur 100. Seule la deuxième ligne dit si le modèle a vraiment compris.</p>
        </div>
      </div>
    </div>
    <div id="equipe"><h3 id="tMembres"></h3><div class="membres" id="membres"></div></div>
    <details class="plus" id="plus"><summary>Aller plus loin : réglages et courbe</summary><div class="reglage-plus">
      <div class="panneau"><label>Nombre de questions par arbre<output id="oP"></output><input type="range" id="rP" min="1" max="7"></label><div><p style="margin-bottom:8px;font-weight:500">Patientes affichées</p><div id="vus"></div></div></div>
      <div id="graphe"></div></div>
      <p class="note">Démonstration simplifiée : deux variables du jeu Pima et un découpage unique. Les modèles de l'étude utilisent toutes les variables et sont réglés par validation croisée.</p>
    </details>
  </section>
  <section class="bande ciel">
    <div class="intro"><h2>Deux expériences à lancer</h2></div>
    <div class="essais">
      <button data-e="boosting,100,7"><h3>Le piège du par cœur</h3><p>100 arbres très détaillés. Le score grimpe sur les patientes déjà vues, mais pas sur les nouvelles. Le modèle a retenu les réponses au lieu de comprendre.</p><span class="aller">Lancer</span></button>
      <button data-e="bagging,100,5"><h3>D'un arbre à cent</h3><p>Regardez les zones aux bords nets se fondre peu à peu, à mesure que les votes s'ajoutent.</p><span class="aller">Lancer</span></button>
    </div>
  </section>
  ${suite("resultats", "Suite : les résultats", "Ces méthodes tiennent-elles leurs promesses ?")}`;

  const surf = $("#surface", el);
  const px = (x, w) => ((x - X0) / (X1 - X0)) * w, py = (v, h) => ((Y1 - v) / (Y1 - Y0)) * h;
  // Grille de points où l'on demande son avis au modèle ; « val » est mis à jour arbre après arbre.
  const grille = (c, pas) => {
    const cw = Math.ceil(c.clientWidth / pas), ch = Math.ceil(c.clientHeight / pas), P = [];
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) P.push([X0 + ((i + 0.5) / cw) * (X1 - X0), Y1 - ((j + 0.5) / ch) * (Y1 - Y0)]);
    return { cw, ch, P };
  };
  const peindre = (g, w, h, { cw, ch }, val) => {
    const im = new ImageData(cw, ch);
    val.forEach((p, q) => { const t = teinte(p); im.data.set([t[0], t[1], t[2], 255], 4 * q); });
    const o = document.createElement("canvas"); o.width = cw; o.height = ch; o.getContext("2d").putImageData(im, 0, 0);
    g.imageSmoothingEnabled = false; g.drawImage(o, 0, 0, w, h);
  };
  const dessiner = (G, val, avis) => {
    const [g, w, h] = toile(surf);
    peindre(g, w, h, G, val);
    points = [];
    D[vus].forEach(([a, b, y], i) => {
      const x = px(a, w), v = py(b, h);
      if (x < 0 || v < 0 || x > w || v > h) return;
      const faux = avis[i] >= 0.5 !== !!y;
      g.beginPath(); g.arc(x, v, 5, 0, 7); g.fillStyle = y ? "#c22560" : "#1f6fd0"; g.fill();
      g.lineWidth = faux ? 2.5 : 1.5; g.strokeStyle = faux ? "#0f1b3d" : "#fff"; g.stroke();
    });
    g.fillStyle = "#0f1b3d"; g.font = "500 14px Poppins, sans-serif"; g.textAlign = "left";
    g.fillText("IMC (kg/m²)", 12, 24); g.textAlign = "right"; g.fillText("Glycémie (mg/dl)", w - 12, h - 28);
    g.font = "13px Poppins, sans-serif"; g.textAlign = "center";
    for (const t of [75, 100, 125, 150, 175]) g.fillText(t, px(t, w), h - 8);
    g.textAlign = "left";
    for (const t of [30, 40, 50]) g.fillText(t, 8, py(t, h) + 4);
  };
  const fige = () => { if (!surf.clientWidth) return; const G = grille(surf, PAS); dessiner(G, G.P.map(f), D[vus].map(f)); };
  surf.onpointermove = (e) => {
    const r = surf.getBoundingClientRect(), a = X0 + ((e.clientX - r.left) / r.width) * (X1 - X0), b = Y1 - ((e.clientY - r.top) / r.height) * (Y1 - Y0);
    infobulle(`Glycémie ${nb(a, 0)}, IMC ${nb(b, 0)}<br>Le modèle voit <b>${pct(100 * f([a, b]), 0)}</b> de risque`, e.clientX, e.clientY);
  };
  surf.onpointerleave = () => infobulle(null);

  const score = (tr, te) => {
    for (const [j, s, v] of [["#jTr", "#sTr", tr], ["#jTe", "#sTe", te]]) { $(j, el).style.width = `${v}%`; $(s, el).textContent = nb(v, 0); }
  };
  const etat = (t) => { $("#etat", el).textContent = t; };
  const allumer = (k) => $$("#membres figure", el).forEach((q, i) => { q.classList.toggle("la", i < k); q.classList.toggle("nouveau", i === k - 1); });

  // ---- L'apprentissage, image par image
  const jouer = () => {
    arret();
    if (!surf.clientWidth) return;
    const G = grille(surf, PAS), X = D[vus];
    if (calme()) return fin();
    if (sorte === "arbre") {
      const E = Array.from({ length: prof + 1 }, (_, q) => arbreSeul(D.train, q).final);
      let der = -1;
      arret = animer(900 * (prof + 1), (u) => {
        const q = Math.min(prof, Math.floor(u * (prof + 1)));
        if (q === der || !surf.isConnected) return;
        der = q; dessiner(G, G.P.map(E[q]), X.map(E[q])); score(exactitude(E[q], D.train), exactitude(E[q], D.test));
        etat(q ? `Question ${q} sur ${prof}` : "Aucune question");
      }, fin);
      return;
    }
    if (sorte === "stacking") {
      let der = -1;
      const bases = m.membres;
      arret = animer(4200, (u) => {
        const q = Math.min(4, Math.floor(u * 5));
        if (q === der || !surf.isConnected) return;
        der = q; allumer(q + 1);
        const g = q < 4 ? bases[q] : f;
        dessiner(G, G.P.map(g), X.map(g)); score(exactitude(g, D.train), exactitude(g, D.test));
        etat(q < 4 ? `Avis ${q + 1} : ${m.noms[q].toLowerCase()}` : "L'arbitre décide");
      }, fin);
      return;
    }
    const somme = m.sorte === "somme", tr = courbe(m, D.train), te = courbe(m, D.test), base = somme ? m.base : 0, pas = somme ? m.pas : 1;
    const cg = new Float64Array(G.P.length).fill(base), cx = new Float64Array(X.length).fill(base);
    let k = 0;
    const avis = (v) => (somme ? sig(v) : v / k);
    arret = animer(Math.min(7000, 1400 + n * 110), (u) => {
      const but = Math.max(1, Math.ceil(n * u ** 1.6));      // lent au début, pour voir les premiers arbres
      if (but === k || !surf.isConnected) return;
      for (; k < but; k++) { const a = m.arbres[k]; G.P.forEach((x, i) => { cg[i] += pas * lire(a, x); }); X.forEach((x, i) => { cx[i] += pas * lire(a, x); }); }
      dessiner(G, Array.from(cg, avis), Array.from(cx, avis)); score(tr[k - 1], te[k - 1]); allumer(k);
      etat(`Arbre ${k} sur ${n}`);
    }, fin);
  };
  const fin = () => {
    fige(); score(exactitude(f, D.train), exactitude(f, D.test)); allumer(99);
    $$("#membres figure", el).forEach((q) => q.classList.remove("nouveau"));
    etat(sorte === "arbre" ? `${prof} question${prof > 1 ? "s" : ""}` : sorte === "stacking" ? "Quatre avis, un arbitre" : `${n} arbre${n > 1 ? "s" : ""}`);
  };

  const graphe = () => {
    const z = $("#graphe", el);
    if (!m.arbres || n < 2) { z.innerHTML = `<p class="note">La courbe apparaît avec le bagging et le boosting.</p>`; return; }
    const tr = courbe(m, D.train), te = courbe(m, D.test), W = 560, H = 210, a = Math.floor(Math.min(...tr, ...te) / 5) * 5, b = 100;
    const X = (i) => 34 + (i / (n - 1)) * (W - 44), Y = (v) => 12 + ((b - v) / (b - a)) * (H - 40);
    const trace = (t, c) => `<polyline pathLength="1" class="trace" fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round" points="${t.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ")}"/>`;
    z.innerHTML = `<h3>Bonnes réponses au fil des arbres (%)</h3><svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Bonnes réponses selon le nombre d'arbres">
      ${[a, (a + b) / 2, b].map((v) => `<line x1="34" x2="${W - 10}" y1="${Y(v)}" y2="${Y(v)}" stroke="#d5deee"/><text x="28" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="#52607f">${nb(v, v % 1 ? 1 : 0)}</text>`).join("")}
      <text x="34" y="${H - 6}" font-size="12" fill="#52607f">1 arbre</text><text x="${W - 10}" y="${H - 6}" font-size="12" text-anchor="end" fill="#52607f">${n} arbres</text>
      ${trace(tr, "#8595b8")}${trace(te, "#0f1b3d")}
      ${tr.map((v, i) => `<rect x="${X(i) - (W - 44) / n / 2}" y="8" width="${(W - 44) / n + 0.5}" height="${H - 34}" fill="transparent" data-info="<b>${i + 1} arbre${i ? "s" : ""}</b><br>Déjà vues : ${pct(v)}<br>Jamais vues : ${pct(te[i])}"/>`).join("")}</svg>
      <p class="legende"><span><i class="pt" style="background:#8595b8"></i>Déjà vues</span><span><i class="pt n"></i>Jamais vues</span></p>`;
  };
  const membres = () => {
    const z = $("#membres", el), arb = sorte === "arbre";
    $("#equipe", el).hidden = arb;
    if (arb) { z.innerHTML = ""; return; }
    const max = m.poids && Math.max(...m.poids.map(Math.abs));
    $("#tMembres", el).textContent = sorte === "stacking" ? "Les quatre avis, et la confiance que l'arbitre leur accorde" : sorte === "bagging" ? "Les six premiers votants : chacun a son propre avis" : "Les six premières corrections";
    z.innerHTML = m.membres.map((_, i) => `<figure><canvas aria-hidden="true"></canvas><figcaption>${m.noms ? m.noms[i] : `Arbre ${i + 1}`}${m.poids ? `<div class="bar"><i style="width:${(66 * Math.max(0, m.poids[i])) / max}%"></i>${nb(m.poids[i], 2)}</div>` : ""}</figcaption></figure>`).join("");
    z.style.setProperty("--n", m.membres.length);
    vignettes();
  };
  const vignettes = () => $$("#membres canvas", el).forEach((c, i) => { if (!c.clientWidth) return; const [g, w, h] = toile(c), G = grille(c, 3); peindre(g, w, h, G, G.P.map(m.membres[i])); });

  const maj = (anime) => {
    arret();
    m = sorte === "arbre" ? arbreSeul(D.train, prof) : sorte === "bagging" ? bagging(D.train, prof, n) : sorte === "boosting" ? boosting(D.train, prof, n) : stacking(D.train, prof, n, normer);
    f = m.final;
    $("#lN", el).hidden = sorte === "arbre" || sorte === "stacking";
    $("#oN", el).textContent = n; $("#oP", el).textContent = prof;
    for (const [id, v, a, b] of [["#rN", n, 1, 100], ["#rP", prof, 1, 7]]) { const r = $(id, el); r.value = v; r.style.setProperty("--p", `${(100 * (v - a)) / (b - a)}%`); }
    graphe(); membres();
    if (anime) jouer(); else fin();
  };
  const lecon = () => { const t = LECONS[sorte]; $("#lecon", el).innerHTML = `<div class="entre"><h2>${t.titre}</h2><p>${t.texte}</p></div>`; };
  const boutons = () => choix($("#sorte", el), Object.entries(LECONS).map(([k, v]) => [k, v.nom]), sorte, (v) => { sorte = v; n = Math.min(n, 25); prof = 3; lecon(); maj(true); });
  let attente;
  const bientot = () => { cancelAnimationFrame(attente); attente = requestAnimationFrame(() => maj(false)); };
  boutons(); lecon();
  choix($("#vus", el), [["train", "Déjà vues"], ["test", "Jamais vues"]], vus, (v) => { vus = v; arret(); fin(); });
  $("#jouer", el).onclick = jouer;
  $("#rN", el).oninput = (e) => { n = +e.target.value; bientot(); };
  $("#rP", el).oninput = (e) => { prof = +e.target.value; bientot(); };
  $$("[data-e]", el).forEach((b) => (b.onclick = () => {
    const [s, a, p] = b.dataset.e.split(","); sorte = s; n = +a; prof = +p; boutons(); lecon();
    $("#sorte", el).scrollIntoView({ block: "start", behavior: calme() ? "auto" : "smooth" });
    maj(true);
  }));
  maj(true);
  let w0 = surf.clientWidth;
  surTaille(surf, () => { if (surf.clientWidth === w0) return; w0 = surf.clientWidth; arret(); fin(); vignettes(); });
}
