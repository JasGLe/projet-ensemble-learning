import { $, $$, charger, choix, nb, pct, signe, compter, histoire, quandVisible, suite } from "./outils.js";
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
  const tri = art.map((j) => ({ j, a: Math.max(...SIX.map((m) => j.article[m])), r: maxi(Object.fromEntries(SIX.map((m) => [m, j.n0[m]]))), c: Math.max(...["N1", "N2", "N3", "N4"].map((n) => maxi(j.niveaux[n]))) }));

  const moy = (q) => tri.reduce((t, l) => t + l[q], 0) / tri.length;
  const rappel = (j, n) => META.rappel.f(j.niveaux[n]);
  const tetes = ["Bagging", "Boosting", "Stacking"].map((f) => { const L = R.variantes.filter((v) => v.famille === f); return { f, nous: L.reduce((a, b) => (b.nous > a.nous ? b : a)), art: L.reduce((a, b) => (b.article > a.article ? b : a)) }; });
  const CENT = { stroke: "AVC", heart_failure: "Insuffisance cardiaque", pima: "Diabète", ilpd: "Foie" };

  el.innerHTML = `
  <section class="bande nuit">
    <div class="scene-r"><div>
      <div id="recitR"></div>
      <div class="moyenne"><b id="moy"></b><span>de réponses justes en moyenne, avec le meilleur modèle de chaque jeu</span></div>
    </div>
    <div class="colonnes" id="colonnes" role="group" aria-label="Score de chaque jeu de données">${tri.map(({ j }, i) => `<button type="button" data-c="${j.cle}" style="--i:${i}" aria-label="${nom(j)}"><b></b><span class="tube"><u></u><i></i></span><small>${j.id}</small></button>`).join("")}</div></div>
    <p class="legende legende-r"><span><i class="pt m"></i>Baisse de 5 points ou plus</span><span><i class="contour"></i>Score de l'article</span><span>Exactitude du meilleur modèle de chaque jeu, en %. Les colonnes partent de 50 %.</span></p>
    <details class="calcul"><summary>Comment ces moyennes sont-elles calculées ?</summary><p>Pour chaque jeu, nous gardons le meilleur de six modèles (forêt aléatoire, Extra Trees, CatBoost, LightGBM, XGBoost, stacking), chez l'article comme chez nous. La moyenne des 16 jeux passe ainsi de 93 à 87 %. À la dernière étape, ce sont nos meilleurs modèles après correction des données et améliorations.</p><p>Si l'on compare plutôt les 15 méthodes une à une, la moyenne passe de 88 à 85 %, et l'écart sur les 14 jeux proches n'est que de +0,4 point. Un record est plus difficile à retrouver qu'une moyenne.</p></details>
    <div class="fiche-r" id="fiche" aria-live="polite"></div>
  </section>

  <section class="bande">
    <div class="deux"><div class="intro" style="margin:0"><h2>Aucune méthode ne gagne toujours</h2>
      <p>L'article place le stacking en tête. En refaisant ses expériences, nous trouvons trois familles au coude à coude.</p>
      <p class="note">Nombre de fois où la meilleure méthode de chaque famille arrive première, sur 96 comparaisons (16 jeux, 6 mesures), ex æquo compris.</p></div>
    <div class="podium" id="podium">${tetes.map(({ f, nous, art: a }) => `<div><h3>${f}</h3><div class="bar"><i class="a" style="--w:${a.article * 1.5}%"></i>${a.article}</div><div class="bar"><i style="--w:${nous.nous * 1.5}%"></i>${nous.nous}<small>${MODELES[nous.code][0]}</small></div></div>`).join("")}
      <p class="legende"><span><i class="pt" style="background:#a9b8d6"></i>Dans l'article</span><span><i class="pt s"></i>Dans notre reproduction</span></p></div></div>
  </section>

  <section class="bande ciel">
    <div class="intro"><h2>Ce qui aide le plus : apprendre les cas rares</h2><p>Sur 100 malades, combien le modèle en repère-t-il ? Comparez avant et après avoir donné plus de poids aux malades.</p></div>
    <div class="deux"><div>
      <div class="outils"><div id="cent"></div></div>
      <div class="outils"><div id="quand"></div></div>
      <p class="phrase" id="phrase" aria-live="polite"></p>
      <p class="note">Moyenne de six modèles, sur des patients jamais vus. Le gain n'est pas garanti : pour le foie, les malades sont déjà majoritaires et le rappel baisse.</p>
    </div>
    <div class="foule" id="foule" role="img" aria-label="Cent malades, colorés s'ils sont repérés">${Array.from({ length: 100 }, (_, i) => `<svg viewBox="0 0 20 30" style="--i:${i}"><circle cx="10" cy="7" r="5.5"/><path d="M1 29v-6a9 9 0 0 1 18 0v6z"/></svg>`).join("")}</div></div>
  </section>

  <section class="bande">
    <div class="intro"><h2>Tous les détails</h2><p>Pour vérifier nos chiffres ou préparer vos questions.</p></div>
    <details class="plus"><summary>Les 15 méthodes, une par une</summary>
      <div class="familles" id="familles"></div>
      <p class="note" style="margin-top:20px">Nombre de premières places sur 16 jeux et 6 mesures, ex æquo compris. Le stacking demande environ dix fois plus de calcul que le boosting.</p>
    </details>
    <details class="plus"><summary>Les 240 expériences de la reproduction</summary>
      <p class="note" style="margin-bottom:16px">15 méthodes sur 16 jeux. Le meilleur score de chaque ligne est souligné. Survolez une case pour comparer avec l'article.</p>
      <div class="outils"><div id="vue"></div><label id="lMetr">Mesure <select id="metr">${Object.entries(METR).map(([i, t]) => `<option value="${i}">${t}</option>`).join("")}</select></label></div>
      <table class="carte" id="carte"></table>
    </details>
    <details class="plus"><summary>Nos trois améliorations, sur les 27 jeux</summary>
      <div class="verdicts">
      <div><b>+0,4 point</b><h3>Mieux régler les modèles</h3><p>Écart trop faible pour conclure (p = 0,073).</p></div>
      <div class="oui"><b>+3,0 points</b><h3>Gérer le déséquilibre</h3><p>19 jeux sur 27 progressent, 3 reculent (p = 0,0013). À nuancer, voir ci-dessous.</p></div>
      <div><b>+1,6 point</b><h3>Combiner encore plus de modèles</h3><p>Pas de gain démontré (p = 0,35).</p></div>
    </div>
    <div class="intro" style="margin:32px 0 0;max-width:none"><h3>Ce gain est-il solide ?</h3><p>Ces trois gains comparent les meilleurs modèles, choisis sur le jeu de test, ce qui est optimiste. En moyenne sur les six modèles, gérer le déséquilibre rapporte encore +3,2 points (p = 0,001). Mais si l'on choisit le modèle par validation croisée, le gain est d'environ +2,3 points et n'est plus significatif (p supérieur à 0,1).</p></div>
    <p class="note" style="margin-top:22px">Gain moyen d'exactitude équilibrée par rapport au départ, sur 27 jeux. Test de Wilcoxon apparié, unilatéral.</p>
      <div class="outils" style="margin-top:34px"><div id="mesure"></div></div>
      <div class="cote"><div>
        <p class="legende" style="margin:0 0 10px 10px"><span><i class="pt s"></i>Départ</span><span><i class="pt m"></i>Déséquilibre géré</span></p>
        <div class="lignes" id="gains"></div>
        <div class="axe"><div></div><div>${[0, 25, 50, 75, 100].map((v) => `<span style="left:${v}%">${v} %</span>`).join("")}</div></div>
        <p class="note" id="noteG" style="margin-top:14px"></p>
      </div><aside class="fiche" id="ficheG" aria-live="polite"></aside></div>
    </details>
  </section>
  ${suite("explications", "Suite : l'enquête", "D'où venaient les scores proches de 100 % ?")}`;

  // ---- l'histoire en trois temps : article, reproduction, données corrigées
  let temps = 0, ouvert = null;
  const Q = ["a", "r", "c"], haut = (v) => Math.max(3, ((v - 50) / 50) * 100);
  const colonnes = () => {
    $$("#colonnes button", el).forEach((b, i) => {
      const t = tri[i], v = t[Q[temps]], avant = temps ? t[Q[temps - 1]] : v;
      $("i", b).style.height = `${haut(v)}%`;
      $("u", b).style.height = `${haut(t.a)}%`;
      b.classList.toggle("chute", avant - v >= 5);
      compter($("b", b), v);
      b.setAttribute("aria-label", `${nom(t.j)}, ${pct(v, 0)}`);
    });
    compter($("#moy", el), moy(Q[temps]), (v) => pct(v, 0));
  };
  const fiche = () => {
    const t = tri.find((q) => q.j.cle === ouvert);
    $$("#colonnes button", el).forEach((b) => b.setAttribute("aria-pressed", b.dataset.c === ouvert));
    $("#fiche", el).innerHTML = t ? `<div class="entre"><h3>${nom(t.j)}</h3><p>${JEUX[ouvert][1]}</p></div><dl><div><dt>Article</dt><dd>${pct(t.a, 0)}</dd></div><div><dt>Refait par nous</dt><dd>${pct(t.r, 0)}</dd></div><div><dt>Données corrigées</dt><dd>${pct(t.c, 0)}</dd></div></dl>` : `<p>Cliquez sur une colonne pour savoir ce qui s'est passé dans ce jeu de données.</p>`;
  };
  $("#colonnes", el).onclick = (e) => { const b = e.target.closest("button"); if (b) { ouvert = b.dataset.c === ouvert ? null : b.dataset.c; fiche(); } };
  fiche();
  histoire($("#recitR", el), [
    { titre: "L'article annonce des scores superbes", texte: `Chaque colonne est un jeu de données médical. ${tri.filter((t) => t.a >= 99).length} sur 16 atteignent 99 ou 100 %. Presque trop beau.`, suite: "Refaire" },
    { titre: "Nous refaisons l'expérience", texte: "Les calculs rénaux (D14) et la peau (D15) s'effondrent : ils causent à eux seuls les deux tiers de la baisse. En moyenne, les 14 autres jeux restent proches de l'article.", suite: "Corriger" },
    { titre: "Puis nous corrigeons les données", texte: "Patients en double, réponses cachées dans les variables : 8 scores sur 16 étaient gonflés. Voici ce que valent vraiment les modèles." },
  ], (i) => { temps = i; colonnes(); }, "h1");

  quandVisible($("#podium", el), () => $("#podium", el).classList.add("vu"));

  // ---- cent malades
  let qui = "stroke", quand = "N1";
  const foule = () => {
    const j = R.jeux.find((q) => q.cle === qui), v = Math.round(rappel(j, quand));
    $$("#foule svg", el).forEach((s, i) => s.classList.toggle("vu", i < v));
    $("#phrase", el).innerHTML = `<b></b> malades repérés sur 100`;
    const b = $("#phrase b", el); b._val = foule.v ?? 0; foule.v = v; compter(b, v);
  };
  choix($("#cent", el), Object.entries(CENT), qui, (v) => { qui = v; foule(); });
  const boutonsQuand = () => choix($("#quand", el), [["N1", "Avant"], ["N3", "Après"]], quand, (v) => { quand = v; foule(); });
  boutonsQuand(); foule();
  quandVisible($("#foule", el), () => setTimeout(() => { if (quand === "N1") { quand = "N3"; boutonsQuand(); foule(); } }, 900), 0.6);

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
