import { $, $$, charger, choix, toile, nb, pct, signe, infobulle, surTaille, animer, doux, suite } from "./outils.js";
import { predire, expliquer, patientTest, confusion } from "./moteur.js";
import { MODELES, variable, unite, codes } from "./libelles.js";

const DEMOS = {
  pima: { onglet: "Diabète", m: "diabétique", s: "non diabétique", quoi: "768 femmes d'origine Pima, en Arizona. Le modèle estime le risque de diabète dans les cinq ans." },
  heart_comprehensive: { onglet: "Cœur", m: "malade du cœur", s: "sain", quoi: "918 patients distincts, issus de cinq bases hospitalières réunies. Le modèle cherche une maladie cardiaque." },
  ilpd: { onglet: "Foie", m: "malade du foie", s: "sain", quoi: "570 patients d'Andhra Pradesh, en Inde. C'est l'un des jeux les plus difficiles." },
  ckd: { onglet: "Rein", m: "malade du rein", s: "sain", quoi: "400 patients d'un hôpital indien. Les analyses séparent presque parfaitement les deux groupes." },
  dermatology: { onglet: "Peau", quoi: "366 patients et 34 signes notés de 0 à 3. Le modèle choisit entre six maladies qui se ressemblent.",
    classes: ["Psoriasis", "Dermatite séborrhéique", "Lichen plan", "Pityriasis rosé", "Dermatite chronique", "Pityriasis rubra pilaire"] },
  stroke: { onglet: "AVC", m: "à risque d'AVC", s: "sans risque élevé", vm: "a eu un AVC", vs: "n'a pas eu d'AVC", quoi: "5 109 patients, dont 5 % ont eu un AVC. Le modèle détecte 40 AVC sur 50, au prix de nombreuses fausses alertes." },
};
const LIE = { chol_manquant: "cholesterol", bmi_manquant: "bmi" };      // indicateur -> mesure absente

export default async function patient(el) {
  const R = await charger("resultats");
  let cle = "pima", M, V, val, verite = null, tout = false, seuil, P, numero = null, tour = 0;
  // mode : « deviner » (le modèle attend votre pronostic), « revele » (réponses affichées), « libre » (mesures modifiées)
  let mode = "deviner", moi = null, vous = 0, lui = 0, parties = 0, arret = () => {};
  el.innerHTML = `
  <section class="bande" style="padding-bottom:48px">
    <div class="intro"><h1>Ferez-vous mieux que le modèle ?</h1><p>Voici un vrai patient que le modèle n'a jamais vu. Regardez ses mesures, donnez votre avis, puis comparez. C'est un jeu pour apprendre, pas un outil médical.</p></div>
    <div class="outils"><div id="demo"></div></div>
    <div id="corps"></div>
  </section>
  <section class="bande ciel population" id="pop"></section>
  ${suite("accueil", "Retour au début", "Revoir l'histoire des 50 AVC")}`;

  const fmt = (v, x) => (x === null ? "non mesuré" : `${nb(x, v.ent || Math.abs(x) >= 100 ? 0 : v.nom === "sg" ? 3 : Math.abs(x) < 10 ? 2 : 1)}${unite(v.nom) ? ` ${unite(v.nom)}` : ""}`);

  const champ = (v) => {
    const x = val[v.nom];
    if (v.genre !== "num" || (cle === "dermatology" && v.nom !== "Age")) {
      const opts = v.genre === "num" ? Array.from({ length: v.max + 1 }, (_, i) => [i, i]) : v.genre === "cat" ? v.valeurs.map((q) => [q, codes(v.nom)[q]]) : [[0, codes(v.nom)[0]], [1, codes(v.nom)[1]]];
      return `<div class="champ-v"><span>${variable(v.nom)}${x === null ? ` <small style="color:var(--gris)">(non mesuré)</small>` : ""}</span><div class="choix" role="group" aria-label="${variable(v.nom)}">${opts.map(([q, t]) => `<button type="button" data-n="${v.nom}" data-x="${q}" aria-pressed="${q === x}">${t}</button>`).join("")}</div></div>`;
    }
    const a = Math.min(v.q[0], x ?? v.q[0]), b = Math.max(v.q[1], x ?? v.q[1]), pas = v.ent ? 1 : v.nom === "sg" ? 0.005 : b - a > 50 ? 0.5 : b - a > 5 ? 0.1 : 0.01;
    const y = x ?? v.def;
    return `<label style="--t:${(v.def - a) / (b - a)}">${variable(v.nom)}<output>${fmt(v, x)}</output><input type="range" data-n="${v.nom}" min="${a}" max="${b}" step="${pas}" value="${y}" style="--p:${(100 * (y - a)) / (b - a)}%"></label>`;
  };
  const champs = () => {
    const L = tout ? V : V.slice(0, 6);
    $("#champs", el).innerHTML = L.map(champ).join("");
    const b = $("#plus", el);
    b.hidden = V.length <= 6;
    b.textContent = tout ? "Garder seulement les plus importantes" : `Voir les ${V.length} mesures`;
  };

  // ---- le panneau de droite : votre pronostic, puis la réponse du modèle et la vérité
  const calcul = () => {
    const p = predire(M, val), multi = M.classes > 2, k = multi ? p.indexOf(Math.max(...p)) : 0;
    return { p, multi, k, dit: p[0] >= seuil };
  };
  const pourquoi = (k, multi) => {
    const E = expliquer(M, val, k).slice(0, 4), max = Math.max(...E.map((e) => Math.abs(e.v)), 1e-9), log = M.sortie === "logit";
    return `<div class="pourquoi"><h3>Ce qui a pesé dans sa réponse</h3><div class="apports">${E.map((e, i) => `<div class="apport" style="--i:${i}" data-info="${log ? `SHAP : ${signe(e.v, 2)} (log-odds)` : `SHAP : ${signe(100 * e.v, 1)} point${Math.abs(100 * e.v) >= 2 ? "s" : ""}`}"><span>${variable(e.nom)}</span><div><i class="${e.v < 0 ? "moins" : ""}" style="--w:${(49 * Math.abs(e.v)) / max}%"></i></div></div>`).join("")}</div>
      <p class="note"><i class="pt s"></i>${multi ? "contre cette réponse" : "rassure le modèle"} <i class="pt m" style="margin-left:14px"></i>${multi ? "pour cette réponse" : "l'inquiète"}</p></div>`;
  };
  const jauge = (p, dit) => `<div class="jauge ${dit ? "malade" : ""}"><i id="barre" style="width:${100 * p}%"></i><u style="left:${100 * seuil}%"></u><span style="left:${100 * seuil}%">limite d'alerte</span></div><p>Risque estimé par le modèle : <b id="risque">${pct(100 * p, 0)}</b></p>`;
  const verdict = (neuf = false) => {
    arret();
    const D = DEMOS[cle], z = $("#resultat", el), { p, multi, k, dit } = calcul(), nomDe = (m) => (m ? D.m : D.s);
    const classes = () => `<div class="classes">${D.classes.map((c, i) => `<div class="${i === k ? "top" : ""}"><span>${c}</span><i style="width:${100 * p[i]}%"></i><span>${pct(100 * p[i], 0)}</span></div>`).join("")}</div>`;
    if (mode === "deviner") {
      z.innerHTML = `<div class="entre"><p class="dit">${multi ? "Quelle maladie ?" : "Votre pronostic ?"}</p><p class="chapo">${multi ? "Six maladies de peau se ressemblent beaucoup. Laissez faire le modèle." : "Regardez les mesures à gauche, puis choisissez. Il n'y a pas de piège : un patient sur deux est malade dans ce jeu."}</p></div>
        <div class="paris">${multi ? `<button class="bouton" data-p="x">Demander au modèle</button>` : `<button class="pari malade" data-p="1">${D.m[0].toUpperCase() + D.m.slice(1)}</button><button class="pari sain" data-p="0">${D.s[0].toUpperCase() + D.s.slice(1)}</button>`}</div>
        ${tableau()}`;
      return;
    }
    if (mode === "libre") {
      z.innerHTML = `<p class="dit">${multi ? D.classes[k] : `Le modèle dit : ${dit ? D.m : D.s}`}</p>${multi ? classes() : jauge(p[0], dit)}${pourquoi(k, multi)}
        <div class="verite"><p class="note" style="margin-bottom:12px">Vous avez changé les mesures : ce patient n'existe pas, il n'y a donc pas de vrai diagnostic.</p><button class="bouton" data-p="suivant">Revenir à un vrai patient</button></div>`;
      return;
    }
    const juste = multi ? k === verite : dit === !!verite, vrai = multi ? D.classes[verite].toLowerCase() : verite ? D.vm ?? D.m : D.vs ?? D.s;
    const ligne = (qui, quoi, ok, i) => `<div class="${ok === null ? "" : ok ? "ok" : "ko"}" style="--i:${i}"><span>${qui}</span><b>${quoi}</b>${ok === null ? "" : `<em>${ok ? "Juste" : "Faux"}</em>`}</div>`;
    z.innerHTML = `${multi ? classes() : jauge(p[0], dit)}
      <div class="comparaison ${neuf ? "neuf" : ""}">${moi === null ? "" : ligne("Vous", nomDe(moi), moi === !!verite, 0)}${ligne("Le modèle", multi ? D.classes[k].toLowerCase() : nomDe(dit), juste, 1)}${ligne("En réalité", vrai, null, 2)}</div>
      <button class="bouton" data-p="suivant">Patient suivant</button>${tableau()}${pourquoi(k, multi)}`;
    if (neuf && !multi) {
      const b = $("#barre", el), r = $("#risque", el);
      b.style.transition = "none";
      arret = animer(1000, (u) => { b.style.width = `${100 * p[0] * doux(u)}%`; r.textContent = pct(100 * p[0] * doux(u), 0); }, () => { b.style.transition = ""; });
    }
  };
  const tableau = () => (parties ? `<div class="tableau"><div><b>${vous}</b><span>Vous</span></div><div><b>${lui}</b><span>Modèle</span></div><p>${parties} patient${parties > 1 ? "s" : ""} joué${parties > 1 ? "s" : ""}</p></div>` : "");
  const parier = (v) => {
    const { multi, dit } = calcul();
    if (!multi) { moi = v === "1"; parties++; vous += moi === !!verite; lui += dit === !!verite; }
    mode = "revele"; verdict(true); popul();
    $("#resultat [data-p=suivant]", el).focus({ preventScroll: true });
  };

  // ---- tous les patients de test, rangés par score
  const popul = () => {
    const c = $("#nuage", el);
    if (!c) return;
    if (!c.clientWidth) return bilan();      // volet fermé
    const [g, w, h] = toile(c), y = M.test.y, base = h - 24, bacs = 100, pile = {};
    const par = {};
    P.forEach((p, i) => { (par[Math.min(bacs - 1, Math.floor(p * bacs))] ??= []).push(i); });
    const haut = Math.max(...Object.values(par).map((v) => v.length)), pas = Math.min(((w - 20) / bacs) * 0.98, (base - 22) / haut), r = Math.max(1.6, (w / bacs) * 0.42);
    g.strokeStyle = "#a9b8d6"; g.beginPath(); g.moveTo(0, base + 0.5); g.lineTo(w, base + 0.5); g.stroke();
    c._pts = [];
    for (const [b, ids] of Object.entries(par)) ids.sort((i, j) => y[j] - y[i]).forEach((i, k) => {
      const X = 10 + ((+b + 0.5) / bacs) * (w - 20), Y = base - pas * (k + 0.5);
      g.beginPath(); g.arc(X, Y, r, 0, 7); g.fillStyle = y[i] ? "#e2407a" : "#1f6fd0"; g.fill();
      c._pts.push([X, Y, i]);
    });
    const sx = 10 + seuil * (w - 20);
    g.fillStyle = "#0f1b3d"; g.fillRect(sx - 1, 0, 2, base);
    g.font = "500 13px Poppins, sans-serif"; g.textAlign = "right"; g.fillText("déclarés sains", sx - 10, 12); g.textAlign = "left"; g.fillText("déclarés malades", sx + 10, 12);
    g.font = "13px Poppins, sans-serif"; g.fillStyle = "#52607f"; g.fillText("0 %", 0, h - 5); g.textAlign = "center"; g.fillText("50 %", w / 2, h - 5); g.textAlign = "right"; g.fillText("100 %", w, h - 5);
    if (numero !== null && mode !== "deviner") { const q = c._pts.find((t) => t[2] === numero); g.beginPath(); g.arc(q[0], q[1], r + 4, 0, 7); g.lineWidth = 3; g.strokeStyle = "#0f1b3d"; g.stroke(); }
    bilan();
  };
  const bilan = () => {
    const y = M.test.y, k = confusion(P, y, seuil), D = [["Malades détectés", k.vp], ["Malades manqués", k.fn], ["Fausses alertes", k.fp], ["Sains reconnus", k.vn]];
    $("#matrice", el).innerHTML = D.map(([t, v]) => `<div><b>${v}</b><span>${t}</span></div>`).join("");
    $("#vS", el).textContent = nb(seuil, 2);
    $("#rS", el).style.setProperty("--p", `${100 * seuil}%`);
    $("#dit", el).textContent = `${pct((100 * k.vp) / (k.vp + k.fn), 0)} des malades détectés, ${pct((100 * k.fp) / (k.fp + k.vn), 0)} des sains alertés à tort.`;
  };

  const prendre = (i) => { numero = i; val = patientTest(M, i); verite = M.test.y[i]; mode = "deviner"; moi = null; champs(); const z = $("#champs", el); z.classList.remove("arrive"); void z.offsetWidth; z.classList.add("arrive"); verdict(); popul(); };
  const parmi = (L) => L[Math.floor(Math.random() * L.length)];
  const auHasard = (filtre) => { const L = M.test.y.map((_, i) => i).filter((i) => i !== numero && filtre(i)); if (L.length) prendre(parmi(L)); };
  // Malades et sains à parts égales, sinon il suffirait de toujours répondre « sain ».
  const suivant = () => { const m = Math.random() < 0.5 ? 1 : 0; auHasard((i) => M.classes > 2 || M.test.y[i] === m); };
  const errone = (i) => (M.classes > 2 ? M.test.p[i].indexOf(Math.max(...M.test.p[i])) !== M.test.y[i] : P[i] >= M.seuil !== !!M.test.y[i]);
  const modifier = () => { numero = null; verite = null; mode = "libre"; verdict(); popul(); };

  const ouvrir = async () => {
    const ici = ++tour, m = await charger(`modele_${cle}`);
    if (ici !== tour) return;
    M = m; seuil = M.seuil; tout = false; numero = null;
    const D = DEMOS[cle], ordre = R.jeux.find((j) => j.cle === cle).xai.vars.map((v) => v[0]);
    const rang = (v) => { const i = ordre.indexOf(v.nom); return i < 0 ? 99 : i; };
    V = [...M.variables].sort((a, b) => rang(a) - rang(b));
    // L'indicateur « non mesuré » suit toujours la mesure à laquelle il se rapporte.
    for (const [ind, mes] of Object.entries(LIE)) { const i = V.findIndex((v) => v.nom === ind); if (i >= 0) { const [q] = V.splice(i, 1); V.splice(V.findIndex((v) => v.nom === mes) + 1, 0, q); } }
    P = M.test.p.map((p) => p[0]);
    const erreurs = M.test.y.filter((_, i) => errone(i)).length;
    $("#corps", el).innerHTML = `<div class="labo"><div>
        <p class="note" style="margin-bottom:20px">${D.quoi}</p>
        <div class="champs" id="champs"></div>
        <p class="note repere" ${cle === "dermatology" ? "hidden" : ""}><i></i>valeur typique dans ce jeu de données</p>
        <div class="outils" style="margin:18px 0 0"><button class="lien" id="plus"></button><button class="lien" id="faux" ${erreurs ? "" : "hidden"}>Voir une erreur du modèle</button></div>
        <p class="note" style="margin-top:10px">Vous pouvez aussi changer les mesures : le modèle répond aussitôt.</p>
      </div><aside class="resultat nuit" id="resultat" aria-live="polite"></aside></div>`;
    const pop = $("#pop", el);
    pop.hidden = M.classes > 2;
    pop.innerHTML = M.classes > 2 ? "" : `<details class="plus" id="volet"><summary>Aller plus loin : où placer la limite d'alerte ?</summary>
      <p style="max-width:70ch;margin-bottom:18px">Voici les ${nb(M.test.y.length, 0)} patients de test, rangés selon leur risque estimé. Une limite plus basse repère plus de malades, mais alerte plus de personnes saines.</p>
      <p class="legende" style="margin-bottom:8px"><span><i class="pt m"></i>Vrai malade</span><span><i class="pt s"></i>Vrai sain</span><span>Cercle noir : le patient affiché</span></p>
      <canvas id="nuage" role="img" aria-label="Patients de test selon leur risque estimé"></canvas>
      <label for="rS">Limite<input type="range" id="rS" min="0.01" max="0.99" step="0.01" value="${seuil}"><output id="vS"></output></label>
      <div class="outils" style="margin:12px 0 0"><p id="dit" aria-live="polite"></p><button class="lien" id="regle">Revenir au réglage de l'étude (${nb(M.seuil, 2)})</button></div>
      <div class="matrice" id="matrice"></div>
      <p class="note" style="margin-top:20px">Le réglage de l'étude a été choisi par validation croisée sur les patients d'apprentissage, jamais sur ceux-ci. Modèle : ${MODELES[M.modele][0]}.</p></details>`;
    $("#faux", el).onclick = () => { auHasard(errone); mode = "revele"; verdict(true); popul(); };
    $("#resultat", el).onclick = (e) => { const b = e.target.closest("[data-p]"); if (!b) return; if (b.dataset.p === "suivant") suivant(); else parier(b.dataset.p); };
    $("#plus", el).onclick = () => { tout = !tout; champs(); };
    const z = $("#champs", el);
    z.oninput = (e) => {
      const n = e.target.dataset.n, v = V.find((q) => q.nom === n);
      val[n] = +e.target.value;
      e.target.style.setProperty("--p", `${(100 * (e.target.value - e.target.min)) / (e.target.max - e.target.min)}%`);
      $("output", e.target.parentElement).textContent = fmt(v, val[n]);
      const ind = Object.keys(LIE).find((q) => LIE[q] === n && val[q] === 1);
      if (ind) { val[ind] = 0; $$(`[data-n="${ind}"]`, z).forEach((b) => b.setAttribute("aria-pressed", b.dataset.x === "0")); }
      modifier();
    };
    z.onclick = (e) => {
      const b = e.target.closest("button[data-n]");
      if (!b) return;
      const { n, x } = b.dataset;
      val[n] = +x;
      if (LIE[n]) val[LIE[n]] = +x ? null : V.find((v) => v.nom === LIE[n]).def;
      champs(); modifier();
      $(`button[data-n="${n}"][data-x="${x}"]`, z)?.focus({ preventScroll: true });
    };
    if (M.classes === 2) {
      const c = $("#nuage", el), regler = (s) => { seuil = s; verdict(); popul(); };
      $("#rS", el).oninput = (e) => regler(+e.target.value);
      $("#regle", el).onclick = () => { $("#rS", el).value = M.seuil; regler(M.seuil); };
      const proche = (e) => { const r = c.getBoundingClientRect(), a = e.clientX - r.left, b = e.clientY - r.top; let m = null, d = 90; for (const t of c._pts ?? []) { const q = (t[0] - a) ** 2 + (t[1] - b) ** 2; if (q < d) { d = q; m = t; } } return m; };
      c.onpointermove = (e) => { const t = proche(e); c.style.cursor = t ? "pointer" : "default"; infobulle(t ? `Score ${pct(100 * P[t[2]], 0)}, ${M.test.y[t[2]] ? "vrai malade" : "vrai sain"}<br>Cliquez pour charger ce patient` : null, e.clientX, e.clientY); };
      c.onpointerleave = () => infobulle(null);
      c.onclick = (e) => { const t = proche(e); if (t) { prendre(t[2]); mode = "revele"; verdict(true); popul(); $("#resultat", el).scrollIntoView({ block: "center", behavior: "smooth" }); } };
      surTaille(c, popul);
    }
    suivant();
  };
  choix($("#demo", el), Object.entries(DEMOS).map(([k, d]) => [k, d.onglet]), cle, (v) => { cle = v; ouvrir(); });
  await ouvrir();
}
