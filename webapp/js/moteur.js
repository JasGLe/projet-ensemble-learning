// Moteur de prédiction : exécute dans le navigateur les modèles exportés par scripts/exporter.py.
// - predire : probabilités du modèle ; - expliquer : valeurs SHAP exactes (algorithme TreeSHAP, Lundberg et al. 2020).

const sigmoide = (z) => 1 / (1 + Math.exp(-z));

/** Valeurs brutes (objet nom -> nombre ou null) -> colonnes transformées, comme le pipeline scikit-learn. */
export function transformer(m, brut) {
  return m.prep.map((c) => {
    const x = brut[c.o] ?? c.i;
    let z = x;
    if (c.k === "log") z = Math.log1p(x);
    if (c.k === "num" || c.k === "log") z = (z - c.m) / c.s;
    if (c.k === "cat") z = x === c.e ? 1 : 0;
    return Math.fround(z);
  });
}

/** Sortie brute : probabilité(s) pour les forêts, log-odds pour CatBoost. */
function sortie(m, z) {
  const nb = m.arbres[0].v.find((v) => v).length;
  const s = new Array(nb).fill(0);
  for (const a of m.arbres) {
    let i = 0;
    while (a.f[i] >= 0) i = z[a.f[i]] <= a.t[i] ? a.g[i] : a.d[i];
    for (let k = 0; k < nb; k++) s[k] += a.v[i][k];
  }
  return m.sortie === "logit" ? [s[0] + m.biais] : s.map((v) => v / m.arbres.length);
}

/** Probabilités : [p(malade)] en binaire, une par classe en multiclasse. */
export function predire(m, brut) {
  const s = sortie(m, transformer(m, brut));
  return m.sortie === "logit" ? s.map(sigmoide) : s;
}

// ---------------------------------------------------------------- TreeSHAP
function etendre(ch, l, pz, po, pi) {
  ch[l] = { d: pi, z: pz, o: po, w: l === 0 ? 1 : 0 };
  for (let i = l - 1; i >= 0; i--) {
    ch[i + 1].w += (po * ch[i].w * (i + 1)) / (l + 1);
    ch[i].w = (pz * ch[i].w * (l - i)) / (l + 1);
  }
}
function retirer(ch, l, k) {
  const { o, z } = ch[k];
  let n = ch[l].w;
  for (let i = l - 1; i >= 0; i--) {
    if (o !== 0) {
      const t = ch[i].w;
      ch[i].w = (n * (l + 1)) / ((i + 1) * o);
      n = t - (ch[i].w * z * (l - i)) / (l + 1);
    } else ch[i].w = (ch[i].w * (l + 1)) / (z * (l - i));
  }
  for (let i = k; i < l; i++) { ch[i].d = ch[i + 1].d; ch[i].z = ch[i + 1].z; ch[i].o = ch[i + 1].o; }
}
function sommeRetiree(ch, l, k) {
  const { o, z } = ch[k];
  let n = ch[l].w, tot = 0;
  for (let i = l - 1; i >= 0; i--) {
    if (o !== 0) {
      const t = (n * (l + 1)) / ((i + 1) * o);
      tot += t;
      n = ch[i].w - (t * z * (l - i)) / (l + 1);
    } else tot += ch[i].w / ((z * (l - i)) / (l + 1));
  }
  return tot;
}
function shapArbre(a, z, phi, k) {
  const rec = (n, parent, l0, pz, po, pi) => {
    const ch = parent.slice(0, l0).map((e) => ({ ...e }));
    let l = l0;
    etendre(ch, l, pz, po, pi);
    if (a.f[n] < 0) {
      for (let i = 1; i <= l; i++) phi[ch[i].d] += sommeRetiree(ch, l, i) * (ch[i].o - ch[i].z) * a.v[n][k];
      return;
    }
    const f = a.f[n], chaud = z[f] <= a.t[n] ? a.g[n] : a.d[n], froid = chaud === a.g[n] ? a.d[n] : a.g[n];
    let iz = 1, io = 1;
    for (let i = 1; i <= l; i++) if (ch[i].d === f) { iz = ch[i].z; io = ch[i].o; retirer(ch, l, i); l--; break; }
    const c = a.c[n] || 1;
    // Une branche jamais visitée pendant l'apprentissage et par ce patient ne contribue pas.
    if (a.c[chaud] || io) rec(chaud, ch, l + 1, (iz * a.c[chaud]) / c, io, f);
    if (a.c[froid]) rec(froid, ch, l + 1, (iz * a.c[froid]) / c, 0, f);
  };
  rec(0, [], 0, 1, 1, -1);
}

/** Contribution SHAP de chaque colonne transformée (classe k en multiclasse). */
export function shapColonnes(m, brut, k = 0) {
  const phi = new Float64Array(m.prep.length), z = transformer(m, brut);
  for (const a of m.arbres) shapArbre(a, z, phi, k);
  return m.sortie === "logit" ? [...phi] : [...phi].map((v) => v / m.arbres.length);
}

/** Contributions regroupées par variable d'origine, triées par importance. */
export function expliquer(m, brut, k = 0) {
  const phi = shapColonnes(m, brut, k), par = {};
  m.prep.forEach((c, i) => { par[c.o] = (par[c.o] ?? 0) + phi[i]; });
  return Object.entries(par).map(([nom, v]) => ({ nom, v })).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
}

/** Patient n° i du jeu de test, sous forme d'objet nom -> valeur. */
export const patientTest = (m, i) => Object.fromEntries(m.variables.map((v, j) => [v.nom, m.test.x[i][j]]));

/** Matrice de confusion binaire pour un seuil donné (malade si p >= seuil). */
export function confusion(p, y, seuil) {
  const c = { vp: 0, fn: 0, fp: 0, vn: 0 };
  p.forEach((q, i) => { c[y[i] ? (q >= seuil ? "vp" : "fn") : q >= seuil ? "fp" : "vn"]++; });
  return c;
}
