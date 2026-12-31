"""Exporte vers webapp/data/ les résultats du projet et les modèles du niveau N3, pour l'application web.

Aucun nouveau réglage : les modèles sont reconstruits à partir des hyperparamètres enregistrés dans
results/03_ameliorations.csv, exactement comme dans le notebook 4. À lancer depuis la racine du dépôt :
    python webapp/scripts/exporter.py
"""
import json
import sys
import tempfile
from pathlib import Path

import numpy as np
import pandas as pd
import shap
from sklearn.model_selection import GridSearchCV, StratifiedKFold
from sklearn.pipeline import Pipeline

RACINE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RACINE))
from src.ameliorations import charger_jeu_corrige  # noqa: E402
from src.ensembles import FAMILLE_DE, ORDRE, variante  # noqa: E402
from src.evaluation import ARTICLE_EXACTITUDE, ARTICLE_MEILLEURS, charger_metadonnees, preprocesseur_article  # noqa: E402
from src.explicabilite import audit_fuite, choisir_modele, modele_n3, vers_origine  # noqa: E402

PREP, RES, SORTIE = RACINE / "data" / "processed", RACINE / "results", RACINE / "webapp" / "data"
META = charger_metadonnees(PREP)
N14 = pd.read_csv(RES / "03_ameliorations.csv")
DEMOS = ["heart_comprehensive", "ilpd", "pima", "ckd", "dermatology", "stroke"]


def r(x, n=4):
    return None if x is None or pd.isna(x) else float(f"{float(x):.{n}g}")


def ecrire(nom, obj):
    f = SORTIE / nom
    f.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")
    print(f"{nom:32s} {f.stat().st_size / 1024:8.0f} Ko")


# ------------------------------------------------------------------ arbres : format commun aux 3 bibliothèques
def arbres_sklearn(clf):
    """Un arbre = variable f (-1 : feuille), seuil t, fils g (oui) et d (non), effectif c, valeur v (probabilités)."""
    out = []
    for e in clf.estimators_:
        t = e.tree_
        v = t.value[:, 0, :]
        v = v / v.sum(axis=1, keepdims=True)
        v = v[:, 1:] if v.shape[1] == 2 else v
        feuille = t.children_left == -1
        out.append({"f": [-1 if q else int(a) for a, q in zip(t.feature, feuille)],
                    "t": [0 if q else float(a) for a, q in zip(t.threshold, feuille)],
                    "g": [0 if q else int(a) for a, q in zip(t.children_left, feuille)],
                    "d": [0 if q else int(a) for a, q in zip(t.children_right, feuille)],
                    "c": [r(a, 6) for a in t.weighted_n_node_samples],
                    "v": [[r(b, 5) for b in a] if q else 0 for a, q in zip(v, feuille)]})
    return out


def arbres_catboost(clf):
    """Les arbres symétriques de CatBoost deviennent des arbres binaires ordinaires (x > seuil : à droite)."""
    with tempfile.TemporaryDirectory() as d:
        clf.save_model(f"{d}/m.json", format="json")
        m = json.loads(Path(f"{d}/m.json").read_text())
    echelle, biais = m["scale_and_bias"][0], m["scale_and_bias"][1][0]
    out = []
    for a in m["oblivious_trees"]:
        s, T = a["splits"], {k: [] for k in "ftgdcv"}

        def noeud(niveau, indice):
            i = len(T["f"])
            for k in "ftgdcv":
                T[k].append(0)
            if niveau < 0:
                T["f"][i], T["c"][i], T["v"][i] = -1, r(a["leaf_weights"][indice], 7), [r(a["leaf_values"][indice] * echelle, 7)]
                return i
            T["f"][i], T["t"][i] = s[niveau]["float_feature_index"], r(s[niveau]["border"], 8)
            T["g"][i] = noeud(niveau - 1, indice)
            T["d"][i] = noeud(niveau - 1, indice | (1 << niveau))
            T["c"][i] = T["c"][T["g"][i]] + T["c"][T["d"][i]]
            return i
        noeud(len(s) - 1, 0)
        out.append(T)
    return out, biais


def preparation(prep, meta, noms):
    """Paramètres de la préparation commune, appris sur l'apprentissage : une entrée par colonne transformée."""
    col = []
    for bloc, tr, cols in prep.transformers_:
        if bloc in ("num", "log"):
            for c, med, m, s in zip(cols, tr[0].statistics_, tr[-1].mean_, tr[-1].scale_):
                col.append({"o": c, "k": bloc, "i": float(med), "m": float(m), "s": float(s)})
        elif bloc == "bin":
            col += [{"o": c, "k": "bin", "i": float(m)} for c, m in zip(cols, tr.statistics_)]
        elif bloc == "cat":
            for c, mode, cats in zip(cols, tr[0].statistics_, tr[1].categories_):
                col += [{"o": c, "k": "cat", "i": float(mode), "e": float(q)} for q in cats]
    assert [c["o"] for c in col] == vers_origine(noms, meta)
    return col


def exporter_demo(cle):
    X_tr, X_te, y_tr, y_te, meta, _ = charger_jeu_corrige(PREP, cle, META[cle])
    ligne = choisir_modele(N14, cle)
    pipe, final = modele_n3(ligne, X_tr, y_tr, meta)
    prep, clf = pipe.named_steps["prep"], pipe.named_steps["clf"]
    noms = list(prep.get_feature_names_out())
    k = y_tr.nunique()
    cat = ligne["modele"] == "Cat"
    arbres, biais = arbres_catboost(clf) if cat else (arbres_sklearn(clf), 0.0)
    P = pipe.predict_proba(X_te)
    ba = np.mean([(np.ravel(final.predict(X_te))[y_te.values == c] == c).mean() for c in sorted(y_te.unique())])
    assert abs(ba - ligne["balanced_accuracy"]) < 1e-9, (cle, ba, ligne["balanced_accuracy"])
    cols = [c for q in ("num", "log", "binaires", "cat") for c in meta[q]]
    variables = []
    for c in cols:
        genre = "bin" if c in meta["binaires"] else "cat" if c in meta["cat"] else "num"
        x = pd.to_numeric(X_tr[c]).dropna()
        v = {"nom": c, "genre": genre, "def": r(x.median() if genre == "num" else x.mode()[0], 6)}
        if genre == "cat":
            v["valeurs"] = sorted(float(a) for a in x.unique())
        elif genre == "num":
            tous = pd.concat([x, pd.to_numeric(X_te[c]).dropna()])
            v.update(min=r(tous.min(), 6), max=r(tous.max(), 6), ent=bool((tous % 1 == 0).all()),
                     q=[r(x.quantile(a), 5) for a in (.01, .99)])
        variables.append(v)
    ref = {}
    # Valeurs de référence pour tester le moteur JavaScript (webapp/scripts/verifier.mjs)
    Z = pd.DataFrame(prep.transform(X_te.iloc[:12]), columns=noms)
    s = np.asarray(shap.TreeExplainer(clf).shap_values(Z))
    if s.ndim == 3 and k == 2:
        s = s[..., 1]
    ref = {"proba": P.tolist(), "shap": s.tolist()}
    ecrire(f"modele_{cle}.json", {
        "cle": cle, "modele": ligne["modele"], "classes": k, "sortie": "logit" if cat else "proba", "biais": biais,
        "seuil": None if k > 2 else float(final.best_threshold_), "prep": preparation(prep, meta, noms),
        "variables": variables, "arbres": arbres, "n_train": len(X_tr),
        "test": {"x": [[r(a, 7) for a in l] for l in X_te[cols].astype(float).values.tolist()], "y": y_te.tolist(),
                 "p": [[r(a, 5) for a in l] for l in (P[:, 1:] if k == 2 else P).tolist()]}})
    return ref


def exporter_avc_avant():
    """AVC au niveau N1 (protocole de l'article) avec la même famille de modèle : Extra Trees, seuil 0,5."""
    X_tr, X_te, y_tr, y_te, meta, _ = charger_jeu_corrige(PREP, "stroke", META["stroke"])
    m, grille = variante("ET")
    g = GridSearchCV(Pipeline([("prep", preprocesseur_article(meta)), ("clf", m)]),
                     {f"clf__{a}": b for a, b in grille.items()}, scoring="accuracy", n_jobs=-1,
                     cv=StratifiedKFold(5, shuffle=True, random_state=42)).fit(X_tr, y_tr)
    p = g.predict_proba(X_te)[:, 1]
    ref = N14[(N14.jeu == "stroke") & (N14.niveau == "N1") & (N14.modele == "ET")].iloc[0]
    acc, rap = float((g.predict(X_te) == y_te).mean()), float((p[y_te.values == 1] > .5).mean())
    assert abs(acc - ref["accuracy"]) < 1e-9 and rap == ref["recall"], (acc, rap)
    ecrire("avc_avant.json", {"p": [r(a, 4) for a in p], "y": y_te.tolist()})


def exporter_atelier():
    """Atelier « Apprendre » : Pima réduit à deux variables (glycémie, IMC), patients complets seulement."""
    d = pd.read_csv(PREP / "pima.csv").dropna(subset=["Glucose", "BMI"])
    ecrire("atelier.json", {s: d[d.split == s][["Glucose", "BMI", "cible"]].astype(float).values.tolist()
                            for s in ("train", "test")})


def exporter_resultats():
    num = lambda k: int(META[k]["article"][1:]) if META[k]["article"] else 99
    cles = sorted(META, key=lambda k: (num(k), list(META).index(k)))
    N0 = pd.concat([pd.read_csv(RES / "02_reproduction_article.csv"), pd.read_csv(RES / "03_niveau0_jeux_ajoutes.csv")])
    N0 = N0.rename(columns={"variante": "modele"})
    corr = pd.read_csv(RES / "03_corrections.csv").set_index("jeu")
    mc = pd.read_csv(PREP / "meta_caracteristiques.csv").set_index("clé")
    imp = pd.read_csv(RES / "04_importances.csv")
    mod = pd.read_csv(RES / "04_modeles.csv").set_index("jeu")
    clin = pd.read_csv(RES / "04_coherence_clinique.csv")
    clin["id"] = clin["jeu"].str.split(" ").str[0]
    clin = clin.set_index("id")
    six = ["accuracy", "precision", "recall", "f1", "auc", "auprc"]
    pc = lambda d, cols: [None if pd.isna(d[c]) else round(100 * float(d[c]), 2) for c in cols]
    jeux = []
    for k in cles:
        a, m, c = META[k]["article"], mc.loc[k], corr.loc[k]
        t = imp[imp.jeu == k].sort_values("shap", ascending=False)
        attendus = clin.loc[a, "facteurs attendus"].split(", ") if a else []
        jeux.append({
            "cle": k, "id": a, "nom": META[k]["nom"], "cat": META[k]["categorie"], "tache": META[k]["tache"],
            "n": int(m["n"]), "p": int(m["p"]), "ratio": float(m["ratio_déséq."]),
            "corr": {"doublons": int(c["doublons_retires"]), "variables": int(c["variables_retirees"]),
                     "decoupage": c["decoupage"], "n_train": int(c["n_train"]), "n_test": int(c["n_test"])},
            "n0": {l.modele: pc(l._asdict(), six) for l in N0[N0.jeu == k].itertuples()},
            "article": {v: int(ARTICLE_EXACTITUDE.loc[a, v]) for v in ORDRE} if a else None,
            "niveaux": {n: {l.modele: pc(l._asdict(), six + ["balanced_accuracy"])
                            for l in N14[(N14.jeu == k) & (N14.niveau == n)].itertuples()} for n in ("N1", "N2", "N3", "N4")},
            "xai": {"modele": mod.loc[k, "modele"], "attendus": attendus,
                    "vars": [[l.variable, round(100 * l.shap, 1), round(l.permutation, 2)] for l in t.head(10).itertuples()]}})
    t16 = pd.read_csv(RES / "02_tableau16_meilleurs_comptes.csv", header=[0, 1], index_col=0)
    ecrire("resultats.json", {
        "variantes": [{"code": v, "famille": FAMILLE_DE[v], "nous": int(t16.loc[v, ("nous", "total")]),
                       "article": int(ARTICLE_MEILLEURS.loc[v, "total"]),
                       "temps": round(float(N0[(N0.modele == v) & N0.jeu.isin([k for k in cles if META[k]["article"]])].temps_s.sum()), 1)}
                      for v in ORDRE],
        "jeux": jeux,
        "audit": {k: [[v, round(100 * s, 1), v in META[k]["fuite"]] for v, s in audit_fuite(PREP, k, META[k]).head(8).items()]
                  for k in ("heart_failure", "covid_liver")}})


if __name__ == "__main__":
    SORTIE.mkdir(exist_ok=True)
    exporter_resultats()
    exporter_avc_avant()
    exporter_atelier()
    refs = {k: exporter_demo(k) for k in DEMOS}
    if len(sys.argv) > 1:      # valeurs de référence pour verifier.mjs
        Path(sys.argv[1]).write_text(json.dumps(refs))
