import { $, charger, nb, pct } from "./outils.js";
import { JEUX, MODELES, variable } from "./libelles.js";

export default async function explications(el) {
  const R = await charger("resultats");
  const AFFAIRES = [
    { titre: "Insuffisance cardiaque", q: "L'article annonce 99 % pour prédire le décès. Une de ces variables n'est connue qu'une fois l'histoire terminée. Laquelle ?",
      vars: R.audit.heart_failure, unite: "de l'importance",
      fin: "La durée de suivi est plus courte quand le patient décède. Le modèle ne prédit pas le décès, il le constate. Sans elle, notre meilleure exactitude tombe à 75 %." },
    { titre: "Cancer du foie", q: "100 % annoncés. Certaines de ces variables ne sont remplies qu'après le diagnostic. Trouvez-en une.",
      vars: R.audit.covid_liver, unite: "de l'importance",
      fin: "Le stade de la tumeur, l'étiologie ou le suivi ne sont renseignés que pour une des deux classes : une case vide donne la réponse. Sans ces variables, l'exactitude passe de 98,9 à 87,8 %." },
    { titre: "Calculs rénaux", q: "100 % annoncés avec 7 variables. Or l'analyse d'urine n'en compte que 6. Quelle est l'intruse ?",
      vars: [["gravity"], ["ph"], ["osmo"], ["Numéro de ligne", 0, true], ["cond"], ["urea"], ["calc"]],
      fin: "Le fichier est trié : tous les sains d'abord, puis tous les malades. Le numéro de ligne suffit donc à répondre. Une forêt aléatoire obtient 94,4 % avec ce numéro, et 72,2 % sans lui." },
  ];
  el.innerHTML = `
  <section class="bande nuit">
    <div class="intro"><h1>Trouvez la variable qui triche</h1><p>Un score presque parfait cache souvent une fuite : une information que le médecin n'aurait pas au moment de décider. Trois cas de l'article sont à résoudre.</p></div>
    <div class="enquete"><div class="verdict-enquete" id="cas" aria-live="polite"></div><div class="suspects" id="suspects"></div></div>
  </section>
  <section class="bande">
    <div class="intro"><h2>Ce que regarde chaque modèle</h2><p>SHAP mesure la part de chaque variable dans les décisions. La permutation mesure ce que perd le modèle quand on mélange cette variable. Si les deux sont d'accord, le résultat est solide.</p></div>
    <div class="outils"><label>Jeu de données <select id="jeu"></select></label><p class="note" id="info"></p></div>
    <div class="importances" id="imp"></div>
    <p class="note" style="margin-top:24px">En <span class="connu">rose</span> : facteur de risque connu, d'après la liste établie pour les 16 jeux de l'article. En moyenne, 2,8 des 3 premières variables en font partie. SHAP explique le modèle, pas la cause de la maladie.</p>
  </section>`;

  let n = 0, trouves = 0;
  const cas = (choisi = null) => {
    const a = AFFAIRES[n], fini = choisi !== null, gagne = fini && a.vars[choisi][2];
    const ordre = a.vars.map((v, i) => [v, i]);
    if (!fini && n < 2) ordre.sort((p, q) => variable(p[0][0]).localeCompare(variable(q[0][0]), "fr"));      // sinon l'ordre donne la réponse
    $("#cas", el).innerHTML = `<p class="note">Cas ${n + 1} sur ${AFFAIRES.length}</p><h2>${a.titre}</h2>
      ${fini ? `<h3>${gagne ? "Bien vu." : `Ce n'est pas celle-ci. La réponse : ${a.vars.filter((v) => v[2]).slice(0, 2).map((v) => variable(v[0]).toLowerCase()).join(" ou ")}.`}</h3><p class="chapo">${a.fin}</p>
        ${a.unite ? `<p class="legende"><span><i class="pt m"></i>Variable qui triche</span><span><i class="pt s"></i>Variable légitime</span></p>` : ""}
        <button class="bouton" id="suite">${n < AFFAIRES.length - 1 ? "Cas suivant" : "Rejouer"}</button>${n === AFFAIRES.length - 1 ? `<p class="chapo">Vous avez trouvé ${trouves} fuite${trouves > 1 ? "s" : ""} sur 3.</p>` : ""}`
        : `<p class="chapo">${a.q}</p>`}`;
    const max = Math.max(...a.vars.map((v) => v[1] ?? 0));
    $("#suspects", el).innerHTML = ordre.map(([v, i]) => `<button class="suspect ${fini && v[2] ? "coupable" : ""} ${i === choisi ? "choisi" : ""}" data-i="${i}" ${fini ? "disabled" : ""}><span>${variable(v[0])}</span>${fini && a.unite ? `<span class="bar"><i class="${v[2] ? "r" : ""}" style="width:${(78 * v[1]) / max}%"></i>${pct(v[1], 0)}</span>` : fini && v[2] ? "<span>L'intruse</span>" : ""}</button>`).join("")
      + (fini && a.unite ? `<p class="note">Part de chaque variable dans les décisions (SHAP) d'une forêt aléatoire entraînée sur les données non corrigées.</p>` : "");
    if (fini) { const b = $("#suite", el); b.onclick = () => { n = (n + 1) % AFFAIRES.length; if (!n) trouves = 0; cas(); }; b.focus({ preventScroll: true }); }
  };
  $("#suspects", el).onclick = (e) => { const b = e.target.closest("button:not(:disabled)"); if (!b) return; const i = +b.dataset.i; if (AFFAIRES[n].vars[i][2]) trouves++; cas(i); };
  cas();

  const s = $("#jeu", el), cats = [...new Set(R.jeux.map((j) => j.cat))];
  s.innerHTML = cats.map((c) => `<optgroup label="${c}">${R.jeux.filter((j) => j.cat === c).map((j) => `<option value="${j.cle}">${JEUX[j.cle][0]}</option>`).join("")}</optgroup>`).join("");
  const imp = () => {
    const j = R.jeux.find((q) => q.cle === s.value), V = j.xai.vars, a = Math.max(...V.map((v) => v[1])), b = Math.max(0.01, ...V.map((v) => v[2]));
    const n3 = V.slice(0, 3).filter((v) => j.xai.attendus.includes(v[0])).length;
    $("#info", el).textContent = `Modèle expliqué : ${MODELES[j.xai.modele][0]}.${j.id ? ` ${n3} des 3 premières variables sont des facteurs de risque connus.` : ""}`;
    $("#imp", el).innerHTML = `<span class="th">Variable</span><span class="th">Part dans les décisions (SHAP)</span><span class="th">Points perdus si on la mélange</span>` + V.map(([v, p, q]) => `<span class="${j.xai.attendus.includes(v) ? "connu" : ""}">${variable(v)}</span><span class="bar"><i class="${j.xai.attendus.includes(v) ? "r" : ""}" style="width:${(80 * p) / a}%"></i>${pct(p, p < 10 ? 1 : 0)}</span><span class="bar"><i class="a" style="width:${(80 * Math.max(0, q)) / b}%"></i>${nb(q, 1)}</span>`).join("");
  };
  s.value = "pima"; s.onchange = imp; imp();
}
