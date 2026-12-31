import { $, charger, choix, toile, pct, nb, calme, surTaille } from "./outils.js";
import { confusion } from "./moteur.js";

export default async function accueil(el) {
  const [avant, apres, res] = await Promise.all(["avc_avant", "modele_stroke", "resultats"].map(charger));
  const y = apres.test.y, modeles = {
    avant: { p: avant.p, seuil: 0.5 },
    apres: { p: apres.test.p.map((v) => v[0]), seuil: apres.seuil },
  };
  const rappel = (n) => { const v = res.jeux.flatMap((j) => ["RF", "ET", "Cat", "LGBM", "XGB", "CS"].map((m) => j.niveaux[n][m][2])); return v.reduce((a, b) => a + b, 0) / v.length; };

  el.innerHTML = `
  <section class="bande nuit heros">
    <div class="haut">
      <h1>95 % d'exactitude, et aucun AVC détecté</h1>
      <p class="chapo">Chaque point est un patient de notre jeu de test. Le modèle de départ les déclare presque tous sains et a donc raison 95 fois sur 100. Changez de modèle, puis déplacez le seuil.</p>
    </div>
    <div class="champ">
      <div class="zones"><div>Déclarés sains<span id="nS"></span></div><div>Déclarés malades<span id="nM"></span></div></div>
      <canvas id="champ" role="img" aria-label="Patients de test répartis selon la décision du modèle"></canvas>
    </div>
    <p class="legende" style="margin-top:10px"><span><i class="pt m"></i>A eu un AVC (50)</span><span><i class="pt s"></i>N'en a pas eu (972)</span></p>
    <div class="reglages">
      <div id="modele"></div>
      <label for="seuil">Seuil de décision<input type="range" id="seuil" min="0" max="1" step="0.01"><output id="vSeuil"></output></label>
    </div>
    <div class="bilan" aria-live="polite">
      <div><b id="bVp"></b><span>AVC détectés</span></div>
      <div><b id="bFp"></b><span>fausses alertes</span></div>
      <div><b id="bEx"></b><span>d'exactitude</span></div>
    </div>
  </section>

  <section class="bande">
    <div class="intro"><h2>Trois questions posées à un article scientifique</h2>
      <p>Une étude de 2024 compare 15 méthodes ensemblistes sur 16 jeux de données médicaux et annonce souvent 99 ou 100 % d'exactitude. Nous l'avons refaite, puis étendue à 27 jeux.</p></div>
    <div class="reponses">
      <a href="#resultats"><b>14 sur 16</b><div><h3>Retrouve-t-on ses résultats ?</h3><p>Sur 14 jeux, nos scores sont proches de ceux de l'article : l'écart moyen est de +0,4 point. Les deux autres passent de 100 % à environ 72 %.</p></div><span class="aller">Voir les résultats</span></a>
      <a href="#explications"><b>8 sur 16</b><div><h3>Peut-on croire les scores proches de 100 % ?</h3><p>Pas toujours. Huit scores sont gonflés par des patients en double, des variables qui donnent la réponse ou des fichiers triés.</p></div><span class="aller">Mener l'enquête</span></a>
      <a href="#resultats"><b>${nb(rappel("N1"), 0)} → ${pct(rappel("N3"), 0)}</b><div><h3>Peut-on détecter plus de malades ?</h3><p>Oui en moyenne, en tenant compte du fait que les malades sont rares. Le gain est fort sur certains jeux, comme l'AVC, et nul ou négatif sur d'autres.</p></div><span class="aller">Voir les améliorations</span></a>
    </div>
  </section>

  <section class="bande ciel"><div class="duo">
    <div><h2>Comprendre la méthode</h2><p>Entraînez un arbre, une forêt, un boosting ou un stacking sur de vrais patients, et regardez la frontière de décision changer.</p><a class="bouton" href="#apprendre">Entraîner un modèle</a></div>
    <div><h2>Essayer nos modèles</h2><p>Choisissez une maladie, chargez un patient de test ou modifiez ses mesures. Le modèle répond et montre pourquoi.</p><a class="bouton" href="#patient">Tester un patient</a></div>
  </div></section>`;

  const c = $("#champ", el), curseur = $("#seuil", el);
  let actuel = "avant", seuil = 0.5, cibles = [], pos = null, anim = 0;

  const placer = (declare) => {
    const w = c.clientWidth, h = c.clientHeight, out = new Array(y.length);
    const pas = Math.max(9, Math.min(14.2, Math.sqrt((w * 0.62 * h) / y.length) * 0.985));
    for (const cote of [0, 1]) {
      const ids = y.map((_, i) => i).filter((i) => declare[i] === cote).sort((a, b) => y[b] - y[a]);
      const x0 = cote ? w * 0.65 : 0, larg = cote ? w * 0.35 : w * 0.62;
      // Si une zone déborde (seuil extrême), on resserre les points.
      let q = pas;
      while (Math.ceil(ids.length / Math.floor(larg / q)) * q > h) q *= 0.97;
      const lignes = Math.floor(h / q);
      ids.forEach((i, k) => { out[i] = [x0 + Math.floor(k / lignes) * q + q / 2, (k % lignes) * q + q / 2, q * 0.37]; });
    }
    return out;
  };
  const dessiner = () => {
    const [g, w, h] = toile(c);
    g.fillStyle = "#33457a";
    g.fillRect(w * 0.635, 0, 1.5, h);
    for (const cl of [0, 1]) {
      g.fillStyle = cl ? "#ff6d9d" : "#6aa9f5";
      g.beginPath();
      pos.forEach(([a, b, r], i) => { if (y[i] === cl) { g.moveTo(a + r, b); g.arc(a, b, cl ? r * 1.15 : r, 0, 7); } });
      g.fill();
    }
  };
  const maj = (anime = true) => {
    const m = modeles[actuel], s = seuil, k = confusion(m.p, y, s);
    curseur.style.setProperty("--p", `${s * 100}%`);
    $("#vSeuil", el).textContent = nb(s, 2);
    $("#nS", el).textContent = `${nb(k.vn + k.fn, 0)} patients`;
    $("#nM", el).textContent = `${nb(k.vp + k.fp, 0)} patients`;
    $("#bVp", el).textContent = `${k.vp} sur 50`;
    $("#bFp", el).textContent = k.fp;
    $("#bEx", el).textContent = pct((100 * (k.vp + k.vn)) / y.length);
    cancelAnimationFrame(anim);
    if (!c.clientWidth || !c.clientHeight) return; // page quittée avant l'affichage
    cibles = placer(m.p.map((p) => (p >= s ? 1 : 0)));
    if (!pos || !anime || calme()) { pos = cibles; return dessiner(); }
    const dep = pos, t0 = performance.now();
    const pasAnim = (t) => {
      const u = Math.min(1, (t - t0) / 750), e = 1 - (1 - u) ** 3;
      pos = cibles.map((b, i) => b.map((v, j) => dep[i][j] + (v - dep[i][j]) * e));
      dessiner();
      if (u < 1 && c.isConnected) anim = requestAnimationFrame(pasAnim);
    };
    anim = requestAnimationFrame(pasAnim);
  };
  const changer = (v) => { actuel = v; seuil = modeles[v].seuil; curseur.value = seuil; maj(); };
  choix($("#modele", el), [["avant", "Modèle de départ"], ["apres", "Déséquilibre géré"]], "avant", changer);
  curseur.oninput = () => { seuil = +curseur.value; maj(); };
  curseur.value = 0.5;
  surTaille(c, () => maj(false));
}
