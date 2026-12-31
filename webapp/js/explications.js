import { $, $$, charger, nb, pct, choix, suite } from "./outils.js";
import { JEUX, MODELES, variable } from "./libelles.js";

export default async function explications(el) {
  const R = await charger("resultats");
  const AFFAIRES = [
    { titre: "Insuffisance cardiaque", score: "99 %", q: "Le modèle prédit presque parfaitement quels patients vont décéder. Une de ces informations n'est connue qu'une fois l'histoire terminée.",
      vars: R.audit.heart_failure, indice: "Celle-ci est connue dès la consultation. Cherchez ce que le médecin ne peut pas encore savoir.",
      fin: "La durée de suivi est plus courte quand le patient décède. Le modèle ne prédit pas le décès, il le constate. Sans elle, le meilleur score tombe à 75 %." },
    { titre: "Cancer du foie", score: "100 %", q: "Un score parfait. Mais certaines de ces informations ne sont notées qu'après le diagnostic. Trouvez-en une.",
      vars: R.audit.covid_liver, indice: "Celle-ci est connue avant le diagnostic. Cherchez ce que l'on remplit seulement quand la maladie est déjà trouvée.",
      fin: "Ces cases ne sont remplies que pour une partie des patients. Une case vide donne donc la réponse. Sans elles, le score passe de 98,9 à 87,8 %." },
    { titre: "Calculs rénaux", score: "100 %", q: "Une analyse d'urine compte 6 mesures. Ce fichier contient 7 colonnes. Laquelle est l'intruse ?",
      vars: [["gravity"], ["ph"], ["osmo"], ["Numéro de ligne", 0, true], ["cond"], ["urea"], ["calc"]], indice: "Celle-ci est une vraie mesure de l'urine.",
      fin: "Le fichier est trié : les sains d'abord, les malades ensuite. Le numéro de ligne suffit à répondre. Avec lui, une forêt aléatoire obtient 94,4 %. Sans lui, 72,2 %." },
  ];
  const RAPIDE = { pima: "Diabète", heart_comprehensive: "Cœur", ilpd: "Foie", ckd: "Rein", stroke: "AVC" };
  el.innerHTML = `
  <section class="bande nuit">
    <div class="intro"><h1>Un score trop beau peut cacher une triche</h1><p>Le modèle a parfois sous les yeux une information que le médecin n'aurait pas. À&nbsp;vous de la trouver.</p></div>
    <div class="enquete"><div class="dossier" id="cas" aria-live="polite"></div><div class="suspects" id="suspects"></div></div>
  </section>
  <section class="bande">
    <div class="intro"><h2>Et sans triche, que regarde le modèle ?</h2><p>Plus la barre est longue, plus l'information pèse dans ses décisions. En <span class="connu">rose</span>, les facteurs de risque déjà connus des médecins : c'est bon signe quand ils sont en tête.</p></div>
    <div class="outils"><div id="rapide"></div><label>ou un autre jeu <select id="jeu"></select></label></div>
    <div class="course" id="course"></div>
    <p class="phrase-info" id="info" aria-live="polite"></p>
    <details class="plus"><summary>Vérifier avec une deuxième méthode</summary>
      <p class="note" style="margin-bottom:18px">SHAP mesure la part de chaque variable dans les décisions. La permutation mesure les points perdus quand on mélange une variable. Quand les deux sont d'accord, le résultat est plus solide. SHAP explique le modèle, pas la cause de la maladie. Les facteurs connus viennent de la liste établie pour les 16 jeux de l'article.</p>
      <div class="importances" id="imp"></div></details>
  </section>
  ${suite("patient", "Suite : à vous de jouer", "Ferez-vous mieux que le modèle ?")}`;

  // ---- l'enquête : on cherche jusqu'à trouver
  let n = 0, essais = [], premiers = 0;
  const dossier = (trouve, rate) => {
    const a = AFFAIRES[n], der = n === AFFAIRES.length - 1;
    $("#cas", el).innerHTML = `<div class="etapes-cas">${AFFAIRES.map((_, i) => `<i class="${i < n || (i === n && trouve) ? "fait" : i === n ? "ici" : ""}"></i>`).join("")}<span>Affaire ${n + 1} sur ${AFFAIRES.length}</span></div>
      <div class="${rate ? "" : "entre"}"><h2>${a.titre} <em>${a.score}</em></h2><p class="chapo">${trouve ? a.fin : a.q}</p></div>
      ${trouve ? `<p class="tampon">Trouvé ${essais.length === 1 ? "du premier coup" : `en ${essais.length} essais`}</p><button class="bouton" id="suite">${der ? "Rejouer" : "Affaire suivante"}</button>${der ? `<p class="chapo">Bilan : ${premiers} affaire${premiers > 1 ? "s" : ""} sur 3 résolue${premiers > 1 ? "s" : ""} du premier coup.</p>` : ""}` : rate ? `<p class="indice">${a.indice}</p>` : ""}`;
    if (trouve) { const b = $("#suite", el); b.onclick = () => { n = (n + 1) % AFFAIRES.length; essais = []; if (!n) premiers = 0; ouvrir(); }; b.focus({ preventScroll: true }); }
  };
  const ouvrir = () => {
    const a = AFFAIRES[n], ordre = a.vars.map((v, i) => [v, i]);
    if (n < 2) ordre.sort((p, q) => variable(p[0][0]).localeCompare(variable(q[0][0]), "fr"));      // sinon l'ordre donne la réponse
    dossier(false);
    $("#suspects", el).innerHTML = ordre.map(([v, i], k) => `<button class="suspect" data-i="${i}" style="--i:${k}"><span>${variable(v[0])}</span></button>`).join("");
  };
  $("#suspects", el).onclick = (e) => {
    const b = e.target.closest("button:not(:disabled)");
    if (!b) return;
    const a = AFFAIRES[n], i = +b.dataset.i;
    essais.push(i);
    if (!a.vars[i][2]) { b.disabled = true; b.classList.add("innocent"); return dossier(false, true); }
    if (essais.length === 1) premiers++;
    const max = Math.max(...a.vars.map((v) => v[1] ?? 0));
    $$(".suspect", el).forEach((s) => {
      const v = a.vars[+s.dataset.i]; s.disabled = true; s.classList.remove("innocent"); s.classList.toggle("coupable", !!v[2]);
      if (max) s.insertAdjacentHTML("beforeend", `<span class="bar"><i class="${v[2] ? "r" : ""}" style="--w:${(70 * v[1]) / max}%"></i>${pct(v[1], 0)}</span>`);
    });
    if (max) $("#suspects", el).insertAdjacentHTML("beforeend", `<p class="note">Poids de chaque information dans les décisions du modèle, avant correction. En rose, celles qui trichent.</p>`);
    dossier(true);
  };
  ouvrir();

  // ---- la course des variables
  const s = $("#jeu", el), cats = [...new Set(R.jeux.map((j) => j.cat))];
  s.innerHTML = cats.map((c) => `<optgroup label="${c}">${R.jeux.filter((j) => j.cat === c).map((j) => `<option value="${j.cle}">${JEUX[j.cle][0]}</option>`).join("")}</optgroup>`).join("");
  const imp = () => {
    const j = R.jeux.find((q) => q.cle === s.value), V = j.xai.vars, a = Math.max(...V.map((v) => v[1])), b = Math.max(0.01, ...V.map((v) => v[2])), su = (v) => j.xai.attendus.includes(v);
    const n3 = V.slice(0, 3).filter((v) => su(v[0])).length;
    $("#course", el).innerHTML = V.slice(0, 6).map(([v, p], i) => `<div style="--i:${i}"><span class="${su(v) ? "connu" : ""}">${variable(v)}</span><span class="bar"><i class="${su(v) ? "r" : ""}" style="--w:${(86 * p) / a}%"></i>${pct(p, 0)}</span></div>`).join("");
    $("#info", el).textContent = j.id ? `Parmi les trois premières, ${n3 === 3 ? "les trois sont des facteurs de risque connus" : n3 === 1 ? "une est un facteur de risque connu" : n3 ? "deux sont des facteurs de risque connus" : "aucune n'est un facteur de risque connu"}. Modèle : ${MODELES[j.xai.modele][0]}.` : `Pour ce jeu ajouté par nous, aucune liste de facteurs connus n'a été établie. Modèle : ${MODELES[j.xai.modele][0]}.`;
    $("#imp", el).innerHTML = `<span class="th">Variable</span><span class="th">Part dans les décisions (SHAP)</span><span class="th">Points perdus si on la mélange</span>` + V.map(([v, p, q]) => `<span class="${su(v) ? "connu" : ""}">${variable(v)}</span><span class="bar"><i class="${su(v) ? "r" : ""}" style="width:${(80 * p) / a}%"></i>${pct(p, p < 10 ? 1 : 0)}</span><span class="bar"><i class="a" style="width:${(80 * Math.max(0, q)) / b}%"></i>${nb(q, 1)}</span>`).join("");
  };
  const boutons = () => choix($("#rapide", el), Object.entries(RAPIDE), s.value, (v) => { s.value = v; imp(); });
  s.value = "pima"; s.onchange = () => { boutons(); imp(); }; boutons(); imp();
}
