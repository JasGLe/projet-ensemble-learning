// Petites méthodes ensemblistes entraînées en direct dans le navigateur (page « Apprendre »).
// Données : lignes [x1, x2, y]. Un modèle est une fonction (x1, x2) -> probabilité d'être malade.

/** Générateur aléatoire à graine fixe, pour que chacun voie la même chose. */
export function hasard(graine) {
  let s = graine >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Arbre qui prédit `cible` en réduisant l'erreur quadratique. feuille(indices) donne la valeur d'une feuille. */
function arbre(X, cible, idx, prof, feuille, mini = 5) {
  if (prof === 0 || idx.length < 2 * mini) return { v: feuille(idx) };
  let tot = 0;
  for (const i of idx) tot += cible[i];
  let mieux = null, gain = 1e-9 + (tot * tot) / idx.length;
  for (const f of [0, 1]) {
    const o = [...idx].sort((a, b) => X[a][f] - X[b][f]);
    let g = 0;
    for (let k = 1; k < o.length; k++) {
      g += cible[o[k - 1]];
      const a = X[o[k - 1]][f], b = X[o[k]][f];
      if (a === b || k < mini || o.length - k < mini) continue;
      const s = (g * g) / k + ((tot - g) ** 2) / (o.length - k);
      if (s > gain) { gain = s; mieux = { f, t: (a + b) / 2 }; }
    }
  }
  if (!mieux) return { v: feuille(idx) };
  const G = [], D = [];
  for (const i of idx) (X[i][mieux.f] <= mieux.t ? G : D).push(i);
  return { ...mieux, g: arbre(X, cible, G, prof - 1, feuille, mini), d: arbre(X, cible, D, prof - 1, feuille, mini) };
}
export const lire = (a, x) => { while (a.v === undefined) a = x[a.f] <= a.t ? a.g : a.d; return a.v; };
const sig = (z) => 1 / (1 + Math.exp(-z));
const moyenne = (y) => (idx) => idx.reduce((s, i) => s + y[i], 0) / Math.max(1, idx.length);

export function arbreSeul(X, prof) {
  const y = X.map((l) => l[2]);
  const a = arbre(X, y, X.map((_, i) => i), prof, moyenne(y));
  return { etapes: [(x) => lire(a, x)], membres: [(x) => lire(a, x)], final: (x) => lire(a, x) };
}

export function bagging(X, prof, n, graine = 7) {
  const y = X.map((l) => l[2]), h = hasard(graine), A = [];
  for (let t = 0; t < n; t++) A.push(arbre(X, y, X.map(() => Math.floor(h() * X.length)), prof, moyenne(y)));
  const p = (k) => (x) => { let s = 0; for (let t = 0; t < k; t++) s += lire(A[t], x); return s / k; };
  return { arbres: A, sorte: "moyenne", membres: A.slice(0, 6).map((a) => (x) => lire(a, x)), final: p(n) };
}

export function boosting(X, prof, n, pas = 0.2) {
  const y = X.map((l) => l[2]), p0 = moyenne(y)(X.map((_, i) => i)), base = Math.log(p0 / (1 - p0));
  const F = y.map(() => base), A = [], tous = X.map((_, i) => i);
  for (let t = 0; t < n; t++) {
    const p = F.map(sig), r = y.map((v, i) => v - p[i]);
    const a = arbre(X, r, tous, prof, (idx) => {
      let g = 0, q = 0;
      for (const i of idx) { g += r[i]; q += p[i] * (1 - p[i]); }
      return g / Math.max(q, 1e-6);
    });
    X.forEach((x, i) => { F[i] += pas * lire(a, x); });
    A.push(a);
  }
  const p = (x) => { let s = base; for (const a of A) s += pas * lire(a, x); return sig(s); };
  // Aperçu d'un membre : 0,5 = ne corrige rien, plus haut = pousse vers « malade ».
  return { arbres: A, sorte: "somme", base, pas, membres: A.slice(0, 6).map((a) => (x) => sig(lire(a, x))), final: p };
}

function logistique(Z, y, iter = 400, pas = 0.5) {
  const w = new Array(Z[0].length + 1).fill(0);
  for (let t = 0; t < iter; t++) {
    const g = new Array(w.length).fill(0);
    Z.forEach((z, i) => { const e = sig(w[0] + z.reduce((s, v, j) => s + v * w[j + 1], 0)) - y[i]; g[0] += e; z.forEach((v, j) => { g[j + 1] += e * v; }); });
    g.forEach((v, j) => { w[j] -= (pas * v) / Z.length + (j ? 0.0005 * w[j] : 0); });
  }
  return { w, p: (z) => sig(w[0] + z.reduce((s, v, j) => s + v * w[j + 1], 0)) };
}

export function stacking(X, prof, n, normer) {
  const y = X.map((l) => l[2]);
  const fabriques = {
    "Arbre": (D) => arbreSeul(D, prof).final,
    "Bagging": (D) => bagging(D, prof, n).final,
    "Voisins (15)": (D) => { const U = D.map((l) => [...normer(l), l[2]]); return (x) => { const [a, b] = normer(x); const d = U.map((u) => [(u[0] - a) ** 2 + (u[1] - b) ** 2, u[2]]).sort((p, q) => p[0] - q[0]); let s = 0; for (let i = 0; i < 15; i++) s += d[i][1]; return s / 15; }; },
    "Régression logistique": (D) => { const m = logistique(D.map(normer), D.map((l) => l[2])); return (x) => m.p(normer(x)); },
  };
  const noms = Object.keys(fabriques), h = hasard(3), pli = X.map(() => Math.floor(h() * 5));
  const Z = X.map(() => []);
  for (const f of noms) for (let k = 0; k < 5; k++) {      // prédictions hors pli : l'arbitre n'apprend jamais sur des réponses déjà vues
    const m = fabriques[f](X.filter((_, i) => pli[i] !== k));
    X.forEach((x, i) => { if (pli[i] === k) Z[i].push(m(x)); });
  }
  const bases = noms.map((f) => fabriques[f](X));
  const arbitre = logistique(Z.map((z) => z.map((v) => v * 4 - 2)), y);
  const final = (x) => arbitre.p(bases.map((b) => b(x) * 4 - 2));
  return { noms, poids: arbitre.w.slice(1), membres: bases, final };
}

/** Exactitude après 1, 2, … n arbres, calculée en une seule passe. */
export function courbe(m, D) {
  const cumul = D.map(() => (m.sorte === "somme" ? m.base : 0));
  return m.arbres.map((a, t) => {
    let ok = 0;
    D.forEach((x, i) => { cumul[i] += lire(a, x) * (m.sorte === "somme" ? m.pas : 1); ok += (m.sorte === "somme" ? cumul[i] >= 0 : cumul[i] / (t + 1) >= 0.5) === !!x[2]; });
    return (100 * ok) / D.length;
  });
}
export const exactitude = (f, D) => (100 * D.filter((x) => f(x) >= 0.5 === !!x[2]).length) / D.length;
