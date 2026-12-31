import { $, $$, charger, choix, nb, pct, signe } from "./outils.js";
import { JEUX, MODELES, FAMILLES } from "./libelles.js";

const SIX = ["RF", "ET", "Cat", "LGBM", "XGB", "CS"];
const METR = { 0: "Exactitude", 1: "Précision", 2: "Rappel", 3: "F1", 4: "AUC-ROC", 5: "AUC-PR" };
const META = {
  rappel: { nom: "Malades détectés", i: 2, f: (o) => SIX.reduce((s, m) => s + o[m][2], 0) / 6, note: "Rappel moyen des six modèles, sur le jeu de test. Pour les jeux à plusieurs maladies, moyenne des classes." },
  equilibre: { nom: "Exactitude équilibrée", i: 6, f: (o) => Math.max(...Object.values(o).map((v) => v[6])), note: "Meilleur modèle de chaque niveau, sur le jeu de test. L'exactitude équilibrée donne le même poids aux malades et aux sains." },
};
const maxi = (o, i = 0) => Math.max(...Object.values(o).map((v) => v[i]));

export default async function resultats(el) {
  const R = await charger("resultats"), art = R.jeux.filter((j) => j.id);
  const nom = (j) => JEUX[j.cle][0];
  const tri = art.map((j) => ({ j, a: Math.max(...Object.values(j.article)), r: maxi(Object.fromEntries(SIX.map((m) => [m, j.n0[m]]))), c: Math.max(...["N1", "N2", "N3", "N4"].map((n) => maxi(j.niveaux[n]))) }));

  el.innerHTML = `
  <section class="bande">
    <div class="intro"><h1>Ce que valent vraiment les scores</h1>
      <p>Pour chaque jeu : le score annoncé par l'article, celui que nous retrouvons en refaisant l'expérience, puis celui qui reste une fois les données corrigées. Cliquez sur une ligne pour comprendre l'écart.</p></div>
    <div class="cote"><div>
      <p class="legende" style="margin:0 0 10px 10px"><span><i class="pt m"></i>Article</span><span><i class="pt s"></i>Notre reproduction</span><span><i class="pt n"></i>Données corrigées</span></p>
      <div class="lignes" id="bilan"></div>
      <div class="axe"><div></div><div>${[65, 70, 80, 90, 100].map((v) => `<span style="left:${((v - 65) / 35) * 100}%">${v} %</span>`).join("")}</div></div>
    </div><aside class="fiche" id="fiche" aria-live="polite"></aside></div>
    <p class="note" style="margin-top:22px">Meilleure exactitude sur le jeu de test. L'axe commence à 65 %. Quand des points se superposent, les scores sont égaux.</p>
  </section>

  <section class="bande ciel">
    <div class="intro"><h2>Aucune famille ne domine</h2><p>L'article conclut que le stacking est le meilleur. Dans notre reproduction, les trois familles se tiennent, et le stacking demande environ dix fois plus de calcul que le boosting.</p></div>
    <div class="familles" id="familles"></div>
    <p class="note" style="margin-top:20px">Nombre de fois où chaque méthode obtient le meilleur score, sur 16 jeux et 6 mesures, ex æquo compris.</p>
  </section>

  <section class="bande">
    <div class="intro"><h2>Les 240 expériences de la reproduction</h2><p>15 méthodes sur 16 jeux. Le meilleur score de chaque ligne est souligné. Survolez une case pour comparer avec l'article.</p></div>
    <div class="outils"><div id="vue"></div><label id="lMetr">Mesure <select id="metr">${Object.entries(METR).map(([i, t]) => `<option value="${i}">${t}</option>`).join("")}</select></label></div>
    <table class="carte" id="carte"></table>
  </section>

  <section class="bande nuit">
    <div class="intro"><h2>Gérer le déséquilibre est ce qui aide le plus</h2><p>Sur les données corrigées, nous avons testé trois améliorations. Chaque ligne montre le passage du modèle de départ au modèle qui tient compte de la rareté des malades.</p></div>
    <div class="outils"><div id="mesure"></div></div>
    <div class="cote"><div>
      <p class="legende" style="margin:0 0 10px 10px"><span><i class="pt s"></i>Départ</span><span><i class="pt m"></i>Déséquilibre géré</span></p>
      <div class="lignes" id="gains"></div>
      <div class="axe"><div></div><div>${[0, 25, 50, 75, 100].map((v) => `<span style="left:${v}%">${v} %</span>`).join("")}</div></div>
      <p class="note" id="noteG" style="margin-top:14px"></p>
    </div><aside class="fiche" id="ficheG" aria-live="polite"></aside></div>
    <div class="verdicts">
      <div><b>+0,4 point</b><h3>Mieux régler les modèles</h3><p>Écart trop faible pour conclure (p = 0,073).</p></div>
      <div class="oui"><b>+3,0 points</b><h3>Gérer le déséquilibre</h3><p>19 jeux sur 27 progressent, 3 reculent (p = 0,0013). À nuancer, voir ci-dessous.</p></div>
      <div><b>+1,6 point</b><h3>Combiner encore plus de modèles</h3><p>Pas de gain démontré (p = 0,35).</p></div>
    </div>
    <div class="intro" style="margin:32px 0 0"><h3>Ce gain est-il solide ?</h3><p>Ces trois gains comparent les meilleurs modèles, choisis sur le jeu de test, ce qui est optimiste. En moyenne sur les six modèles, gérer le déséquilibre rapporte encore +3,2 points (p = 0,001). Mais si l'on choisit le modèle par validation croisée, le gain est d'environ +2,3 points et n'est plus significatif (p supérieur à 0,1).</p></div>
    <p class="note" style="margin-top:22px">Gain moyen d'exactitude équilibrée par rapport au départ, sur 27 jeux. Test de Wilcoxon apparié, unilatéral.</p>
  </section>`;

  // ---- article, reproduction, correction
  const x = (v) => ((v - 65) / 35) * 100;
  $("#bilan", el).innerHTML = tri.map(({ j, a, r, c }) => `<button class="ligne" data-c="${j.cle}" aria-pressed="false"><span><small>${j.id}</small>${nom(j)}</span><span class="rail"><u style="left:${x(Math.min(a, r, c))}%;width:${x(Math.max(a, r, c)) - x(Math.min(a, r, c))}%"></u><i style="left:${x(a)}%;background:var(--rose)"></i><i style="left:${x(r)}%;background:var(--bleu)"></i><i style="left:${x(c)}%;background:var(--encre)"></i></span></button>`).join("");
  const fiche = (cle) => {
    const { j, a, r, c } = tri.find((t) => t.j.cle === cle);
    $$("#bilan .ligne", el).forEach((b) => b.setAttribute("aria-pressed", b.dataset.c === cle));
    $("#fiche", el).innerHTML = `<div><h3>${nom(j)}</h3><p class="note">${j.cat}, ${nb(j.n, 0)} lignes, ${j.p} variables</p></div>
      <p>${JEUX[cle][1]}</p>
      <dl><dt><i class="pt m"></i>Article</dt><dd>${pct(a, 0)}</dd><dt><i class="pt s"></i>Notre reproduction</dt><dd>${pct(r)}</dd><dt><i class="pt n"></i>Données corrigées</dt><dd>${pct(c)}</dd></dl>
      <p class="note">Évalué sur ${nb(j.corr.n_test, 0)} patients de test après correction. Sur ce jeu, un patient pèse ${nb(100 / j.corr.n_test, 1)} point${100 / j.corr.n_test >= 2 ? "s" : ""}.</p>`;
  };
  $("#bilan", el).onclick = (e) => { const b = e.target.closest(".ligne"); if (b) fiche(b.dataset.c); };
  fiche("heart_1025");

  // ---- familles
  $("#familles", el).innerHTML = Object.entries(FAMILLES).map(([f, t]) => `<div><h3>${f}</h3><p>${t}</p>${R.variantes.filter((v) => v.famille === f).map((v) => `<div class="double" data-info="<b>${MODELES[v.code][0]}</b><br>${MODELES[v.code][1]}<br>Calcul : ${nb(v.temps, 0)} s pour 16 jeux" tabindex="0"><span>${MODELES[v.code][0]}</span><div><div class="bar"><i style="width:${v.nous * 1.5}%"></i>${v.nous}</div><div class="bar"><i class="a" style="width:${v.article * 1.5}%"></i>${v.article}</div></div></div>`).join("")}</div>`).join("")
    + `<p class="legende" style="grid-column:1/-1;margin:0"><span><i class="pt s"></i>Notre reproduction</span><span><i class="pt" style="background:#a9b8d6"></i>Article</span></p>`;

  // ---- carte de chaleur
  let vue = "score", metr = 0;
  const melange = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join()})`;
  const carte = () => {
    const V = R.variantes;
    $("#lMetr", el).hidden = vue === "ecart";
    $("#carte", el).innerHTML = `<thead><tr><th></th><th colspan="6">Bagging</th><th colspan="6">Boosting</th><th colspan="3">Stacking</th></tr><tr><th></th>${V.map((v) => `<th scope="col" tabindex="0" data-info="<b>${MODELES[v.code][0]}</b><br>${MODELES[v.code][1]}">${v.code}</th>`).join("")}</tr></thead><tbody>` + art.map((j) => {
      const val = V.map((v) => (vue === "ecart" ? j.n0[v.code][0] - j.article[v.code] : j.n0[v.code][metr])), m = Math.max(...val);
      return `<tr><th scope="row" title="${nom(j)}">${j.id}&ensp;${nom(j)}</th>${val.map((q, i) => {
        const v = V[i].code;
        const t = vue === "ecart" ? Math.min(1, Math.abs(q) / 25) : Math.max(0, (q - 50) / 50);
        const fondC = vue === "ecart" ? melange([240, 242, 247], q < 0 ? [226, 64, 122] : [31, 111, 208], t) : melange([238, 244, 252], [31, 111, 208], t ** 1.6);
        return `<td class="${vue === "score" && Math.abs(q - m) < 0.005 ? "top" : ""}" style="background:${fondC};color:${t > (vue === "ecart" ? 0.62 : 0.72) ? "#fff" : "var(--encre)"}" data-info="<b>${MODELES[v][0]}</b>, ${j.id}<br>Notre exactitude : ${pct(j.n0[v][0])}<br>Article : ${pct(j.article[v], 0)}">${vue === "ecart" ? signe(Math.round(q), 0) : nb(q, 0)}</td>`;
      }).join("")}</tr>`;
    }).join("") + "</tbody>";
  };
  choix($("#vue", el), [["score", "Nos scores"], ["ecart", "Écart avec l'article"]], vue, (v) => { vue = v; carte(); });
  $("#metr", el).onchange = (e) => { metr = +e.target.value; carte(); };
  carte();

  // ---- gains
  let mes = "rappel", sel = "stroke";
  const gains = () => {
    const M = META[mes];
    $("#noteG", el).textContent = M.note;
    const L = R.jeux.map((j) => ({ j, a: M.f(j.niveaux.N1), b: M.f(j.niveaux.N3) })).sort((p, q) => q.b - q.a - (p.b - p.a));
    $("#gains", el).innerHTML = L.map(({ j, a, b }) => `<button class="ligne" data-c="${j.cle}" aria-pressed="${j.cle === sel}" data-info="${nom(j)}<br>${pct(a)} → <b>${pct(b)}</b> (${signe(b - a)})"><span>${nom(j)}</span><span class="rail"><u style="left:${Math.min(a, b)}%;width:${Math.abs(b - a)}%"></u><i style="left:${a}%;background:var(--bleu-nuit)"></i><i style="left:${b}%;background:var(--rose-nuit)"></i></span></button>`).join("");
    const { j, a, b } = L.find((l) => l.j.cle === sel);
    $("#ficheG", el).innerHTML = `<div><h3>${nom(j)}</h3><p class="note">${j.tache === "binaire" ? `Classe majoritaire : ${nb(j.ratio, 1)} fois plus fréquente` : `${j.tache.match(/\d/)[0]} classes, jusqu'à ${nb(j.ratio, 1)} fois plus fréquentes l'une que l'autre`}</p></div>
      <p>${M.nom} : ${pct(a)} au départ, <b>${pct(b)}</b> avec la gestion du déséquilibre.</p>
      <div class="modeles">${[...SIX, "StackDiv", "VoteP", "Vote", "Blend"].map((m) => { const o = j.niveaux[SIX.includes(m) ? "N3" : "N4"][m]; return `<div class="double" data-info="<b>${MODELES[m][0]}</b><br>${MODELES[m][1]}<br>Exactitude : ${pct(o[0])}<br>Rappel : ${pct(o[2])}<br>Exactitude équilibrée : ${pct(o[6])}"><span>${MODELES[m][0]}</span><div class="bar"><i style="width:${o[M.i] * 0.68}%"></i>${nb(o[M.i], 0)}</div></div>`; }).join("")}</div>
      <p class="note">${M.nom}, modèle par modèle (%). Les quatre derniers sont les ensembles que nous avons ajoutés.</p>`;
  };
  choix($("#mesure", el), Object.entries(META).map(([k, v]) => [k, v.nom]), mes, (v) => { mes = v; gains(); });
  $("#gains", el).onclick = (e) => { const b = e.target.closest(".ligne"); if (b) { sel = b.dataset.c; gains(); $(`#gains [data-c="${sel}"]`, el).focus({ preventScroll: true }); } };
  gains();
}
