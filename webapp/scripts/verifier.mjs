// Compare le moteur JavaScript aux bibliothèques Python (probabilités et valeurs SHAP).
//   python webapp/scripts/exporter.py ref.json && node webapp/scripts/verifier.mjs ref.json
import { readFileSync } from "node:fs";
import { predire, shapColonnes, patientTest, confusion } from "../js/moteur.js";
const ref = JSON.parse(readFileSync(process.argv[2]));
let ok = true;
for (const [cle, r] of Object.entries(ref)) {
  const m = JSON.parse(readFileSync(new URL(`../data/modele_${cle}.json`, import.meta.url)));
  let eP = 0, eS = 0;
  const bin = m.classes === 2, P = [];
  m.test.x.forEach((_, i) => {
    const p = predire(m, patientTest(m, i));
    P.push(p[0]);
    (bin ? [r.proba[i][1]] : r.proba[i]).forEach((q, k) => { eP = Math.max(eP, Math.abs(q - p[k])); });
  });
  const t0 = performance.now();
  r.shap.forEach((ligne, i) => {
    for (let k = 0; k < (bin ? 1 : m.classes); k++)
      shapColonnes(m, patientTest(m, i), k).forEach((v, j) => { eS = Math.max(eS, Math.abs(v - (bin ? ligne[j] : ligne[j][k]))); });
  });
  const ms = (performance.now() - t0) / r.shap.length / (bin ? 1 : m.classes);
  const c = bin ? confusion(P, m.test.y, m.seuil) : null;
  const bon = eP < 1e-3 && eS < 1e-3;
  ok &&= bon;
  console.log(bon ? "OK " : "KO ", cle.padEnd(20), "écart max proba", eP.toExponential(1), "| SHAP", eS.toExponential(1), `| ${ms.toFixed(0)} ms`, JSON.stringify(c), m.seuil);
}
process.exit(ok ? 0 : 1);
