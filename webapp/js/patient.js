import { $, $$, charger, choix, toile, nb, pct, signe, infobulle, borner, surTaille } from "./outils.js";
import { predire, expliquer, patientTest, confusion } from "./moteur.js";
import { MODELES, variable, unite, codes } from "./libelles.js";

const DEMOS = {
  pima: { onglet: "Diabète", m: "diabétique", s: "non diabétique", quoi: "768 femmes d'origine Pima, en Arizona. Le modèle estime le risque de diabète dans les cinq ans." },
  heart_comprehensive: { onglet: "Cœur", m: "malade du cœur", s: "sain", quoi: "918 patients distincts, issus de cinq bases hospitalières réunies. Le modèle cherche une maladie cardiaque." },
  ilpd: { onglet: "Foie", m: "malade du foie", s: "sain", quoi: "570 patients d'Andhra Pradesh, en Inde. C'est l'un des jeux les plus difficiles." },
  ckd: { onglet: "Rein", m: "malade du rein", s: "sain", quoi: "400 patients d'un hôpital indien. Les analyses séparent presque parfaitement les deux groupes." },
  dermatology: { onglet: "Peau", quoi: "366 patients et 34 signes notés de 0 à 3. Le modèle choisit entre six maladies qui se ressemblent.",
    classes: ["Psoriasis", "Dermatite séborrhéique", "Lichen plan", "Pityriasis rosé", "Dermatite chronique", "Pityriasis rubra pilaire"] },
  stroke: { onglet: "AVC", m: "à risque d'AVC", s: "pas de risque élevé", vm: "a eu un AVC", vs: "n'a pas eu d'AVC", quoi: "5 109 patients, dont 5 % ont eu un AVC. Le modèle détecte 40 AVC sur 50, au prix de nombreuses fausses alertes." },
};
const LIE = { chol_manquant: "cholesterol", bmi_manquant: "bmi" };      // indicateur -> mesure absente

export default async function patient(el) {
  const R = await charger("resultats");
  let cle = "pima", M, V, val, verite = null, vu = false, tout = false, seuil, P, numero = null, tour = 0;
  el.innerHTML = `
  <section class="bande" style="padding-bottom:48px">
    <div class="intro"><h1>Le modèle a-t-il raison ?</h1><p>Chargez un patient que le modèle n'a jamais vu, faites votre propre pronostic, puis comparez. Vous pouvez aussi modifier chaque mesure et voir la décision changer.</p></div>
    <div class="outils"><div id="demo"></div></div>
    <div id="corps"></div>
  </section>
  <section class="bande ciel population" id="pop"></section>`;

  const fmt = (v, x) => (x === null ? "non mesuré" : `${nb(x, v.ent || Math.abs(x) >= 100 ? 0 : v.nom === "sg" ? 3 : Math.abs(x) < 10 ? 2 : 1)}${unite(v.nom) ? ` ${unite(v.nom)}` : ""}`);

  const champ = (v) => {
    const x = val[v.nom];
    if (v.genre !== "num" || (cle === "dermatology" && v.nom !== "Age")) {
      const opts = v.genre === "num" ? Array.from({ length: v.max + 1 }, (_, i) => [i, i]) : v.genre === "cat" ? v.valeurs.map((q) => [q, codes(v.nom)[q]]) : [[0, codes(v.nom)[0]], [1, codes(v.nom)[1]]];
      return `<div class="champ-v"><span>${variable(v.nom)}${x === null ? ` <small style="color:var(--gris)">(non mesuré)</small>` : ""}</span><div class="choix" role="group" aria-label="${variable(v.nom)}">${opts.map(([q, t]) => `<button type="button" data-n="${v.nom}" data-x="${q}" aria-pressed="${q === x}">${t}</button>`).join("")}</div></div>`;
    }
    const a = Math.min(v.q[0], x ?? v.q[0]), b = Math.max(v.q[1], x ?? v.q[1]), pas = v.ent ? 1 : v.nom === "sg" ? 0.005 : b - a > 50 ? 0.5 : b - a > 5 ? 0.1 : 0.01;
    const y = x ?? v.def;
    return `<label>${variable(v.nom)}<output>${fmt(v, x)}</output><input type="range" data-n="${v.nom}" min="${a}" max="${b}" step="${pas}" value="${y}" style="--p:${(100 * (y - a)) / (b - a)}%"></label>`;
  };
  const champs = () => {
    const L = tout ? V : V.slice(0, 8);
    $("#champs", el).innerHTML = L.map(champ).join("");
    const b = $("#plus", el);
    b.hidden = V.length <= 8;
    b.textContent = tout ? "Afficher seulement les plus importantes" : `Afficher les ${V.length} mesures`;
  };

  const verdict = () => {
    const D = DEMOS[cle], p = predire(M, val), multi = M.classes > 2, k = multi ? p.indexOf(Math.max(...p)) : 0, dit = p[0] >= seuil;
    const E = expliquer(M, val, k).slice(0, 7), max = Math.max(...E.map((e) => Math.abs(e.v)), 1e-9), log = M.sortie === "logit";
    let haut;
    if (multi) haut = `<p class="dit">${D.classes[k]}</p><div class="classes">${D.classes.map((c, i) => `<div class="${i === k ? "top" : ""}"><span>${c}</span><i style="width:${100 * p[i]}%"></i><span>${pct(100 * p[i], 0)}</span></div>`).join("")}</div>`;
    else haut = `<p class="dit">Le modèle dit : ${dit ? D.m : D.s}</p><div class="jauge ${dit ? "malade" : ""}"><i style="width:${100 * p[0]}%"></i><u style="left:${100 * seuil}%"></u><span style="left:${100 * seuil}%">seuil ${nb(seuil, 2)}</span></div><p>Score de risque : <b>${pct(100 * p[0], 0)}</b></p>`;
    let bas = `<p class="note">Profil modifié ou type : il n'y a pas de vrai diagnostic à comparer.</p>`;
    if (verite !== null) {
      const juste = multi ? k === verite : dit === !!verite;
      bas = vu ? `<p><b>${juste ? "Le modèle a raison." : "Le modèle se trompe."}</b> Vrai diagnostic : ${multi ? D.classes[verite].toLowerCase() : verite ? D.vm ?? D.m : D.vs ?? D.s}.</p>` : `<p style="margin-bottom:12px">Et vous, qu'auriez-vous dit ?</p><button class="bouton" id="voir">Voir le vrai diagnostic</button>`;
    }
    $("#resultat", el).innerHTML = `${haut}
      <div><h3 style="margin-bottom:10px">Pourquoi cette réponse ?</h3><div class="apports">${E.map((e) => `<div class="apport"><span>${variable(e.nom)}</span><div><i class="${e.v < 0 ? "moins" : ""}" style="width:${(49 * Math.abs(e.v)) / max}%"></i></div><span>${log ? signe(e.v, 2) : signe(100 * e.v, Math.abs(100 * e.v) < 10 ? 1 : 0)}</span></div>`).join("")}</div>
      <p class="note" style="margin-top:12px"><i class="pt m"></i>pousse vers « ${multi ? D.classes[k].toLowerCase() : "malade"} » <i class="pt s" style="margin-left:14px"></i>pousse dans l'autre sens<br>${log ? "Valeurs SHAP, en log-odds." : "Valeurs SHAP, en points de probabilité."} Modèle : ${MODELES[M.modele][0]}.</p></div>
      <div class="verite">${bas}</div>`;
    const b = $("#voir", el);
    if (b) b.onclick = () => { vu = true; verdict(); popul(); };
  };

  // ---- tous les patients de test, rangés par score
  const popul = () => {
    const c = $("#nuage", el);
    if (!c) return;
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
    if (numero !== null) { const q = c._pts.find((t) => t[2] === numero); g.beginPath(); g.arc(q[0], q[1], r + 4, 0, 7); g.lineWidth = 3; g.strokeStyle = "#0f1b3d"; g.stroke(); }
    const k = confusion(P, y, seuil), D = [["Malades détectés", k.vp], ["Malades manqués", k.fn], ["Fausses alertes", k.fp], ["Sains reconnus", k.vn]];
    $("#matrice", el).innerHTML = D.map(([t, v]) => `<div><b>${v}</b><span>${t}</span></div>`).join("");
    $("#vS", el).textContent = nb(seuil, 2);
    $("#rS", el).style.setProperty("--p", `${100 * seuil}%`);
    $("#dit", el).textContent = `${pct((100 * k.vp) / (k.vp + k.fn), 0)} des malades détectés, ${pct((100 * k.fp) / (k.fp + k.vn), 0)} des sains alertés à tort.`;
  };

  const prendre = (i) => { numero = i; val = patientTest(M, i); verite = M.test.y[i]; vu = false; champs(); verdict(); popul(); };
  const auHasard = (filtre) => { const L = M.test.y.map((_, i) => i).filter((i) => i !== numero && filtre(i)); if (L.length) prendre(L[Math.floor(Math.random() * L.length)]); };
  const errone = (i) => (M.classes > 2 ? M.test.p[i].indexOf(Math.max(...M.test.p[i])) !== M.test.y[i] : P[i] >= M.seuil !== !!M.test.y[i]);
  const modifier = () => { numero = null; verite = null; verdict(); popul(); };

  const ouvrir = async () => {
    const moi = ++tour, m = await charger(`modele_${cle}`);
    if (moi !== tour) return;
    M = m; seuil = M.seuil; tout = false; numero = null;
    const D = DEMOS[cle], ordre = R.jeux.find((j) => j.cle === cle).xai.vars.map((v) => v[0]);
    const rang = (v) => { const i = ordre.indexOf(v.nom); return i < 0 ? 99 : i; };
    V = [...M.variables].sort((a, b) => rang(a) - rang(b));
    // L'indicateur « non mesuré » suit toujours la mesure à laquelle il se rapporte.
    for (const [ind, mes] of Object.entries(LIE)) { const i = V.findIndex((v) => v.nom === ind); if (i >= 0) { const [q] = V.splice(i, 1); V.splice(V.findIndex((v) => v.nom === mes) + 1, 0, q); } }
    P = M.test.p.map((p) => p[0]);
    const erreurs = M.test.y.filter((_, i) => errone(i)).length;
    $("#corps", el).innerHTML = `<div class="labo"><div>
        <p style="margin-bottom:18px;max-width:64ch">${D.quoi}</p>
        <div class="outils"><button class="bouton" id="reel">Charger un patient</button><button class="bouton second" id="faux" ${erreurs ? "" : "hidden"}>Un cas où le modèle se trompe</button><button class="lien" id="type">Profil médian</button></div>
        <div class="champs" id="champs"></div><button class="lien" id="plus" style="margin-top:18px"></button>
      </div><aside class="resultat nuit" id="resultat" aria-live="polite"></aside></div>`;
    const pop = $("#pop", el);
    pop.hidden = M.classes > 2;
    pop.innerHTML = M.classes > 2 ? "" : `<div class="intro"><h2>Où placer le seuil ?</h2><p>Voici les ${nb(M.test.y.length, 0)} patients de test, rangés selon le score que le modèle leur donne. Un seuil plus bas détecte plus de malades, mais alerte plus de personnes saines.</p></div>
      <p class="legende" style="margin-bottom:8px"><span><i class="pt m"></i>Vrai malade</span><span><i class="pt s"></i>Vrai sain</span><span>Cercle noir : le patient chargé</span></p>
      <canvas id="nuage" role="img" aria-label="Patients de test selon leur score de risque"></canvas>
      <label for="rS">Seuil<input type="range" id="rS" min="0.01" max="0.99" step="0.01" value="${seuil}"><output id="vS"></output></label>
      <div class="outils" style="margin:12px 0 0"><p id="dit" aria-live="polite"></p><button class="lien" id="regle">Revenir au seuil réglé (${nb(M.seuil, 2)})</button></div>
      <div class="matrice" id="matrice"></div>
      <p class="note" style="margin-top:20px">Le seuil de l'étude a été choisi par validation croisée sur les patients d'apprentissage, jamais sur ceux-ci. Ce curseur sert à explorer.</p>`;
    $("#reel", el).onclick = () => auHasard(() => true);
    $("#faux", el).onclick = () => auHasard(errone);
    $("#type", el).onclick = () => { val = Object.fromEntries(M.variables.map((v) => [v.nom, v.nom in LIE ? 0 : v.def])); champs(); modifier(); };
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
      c.onclick = (e) => { const t = proche(e); if (t) { prendre(t[2]); vu = true; verdict(); $("#resultat", el).scrollIntoView({ block: "center", behavior: "smooth" }); } };
      surTaille(c, popul);
    }
    // Premier patient : un vrai malade bien détecté, au score modéré.
    const L = M.test.y.map((_, i) => i).filter((i) => (M.classes > 2 || M.test.y[i]) && !errone(i)).sort((a, b) => (M.classes > 2 ? 0 : P[a] - P[b]));
    prendre(L[Math.floor(L.length / 2)]);
  };
  choix($("#demo", el), Object.entries(DEMOS).map(([k, d]) => [k, d.onglet]), cle, (v) => { cle = v; ouvrir(); });
  await ouvrir();
}
