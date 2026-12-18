"""Phase 3 : explicabilité (XAI) des meilleurs modèles du niveau N3.

- `modele_n3` reconstruit, sans nouvelle recherche, le meilleur modèle N3 d'un jeu à partir des
  hyperparamètres enregistrés dans results/03_ameliorations.csv (choix sur le score de validation
  croisée, jamais sur le test).
- `valeurs_shap` calcule les valeurs SHAP : TreeExplainer (exact et rapide) pour les forêts et le
  boosting, PermutationExplainer (agnostique) pour le stacking.
- `importance_permutation` mesure la perte d'exactitude équilibrée quand on mélange une variable
  d'origine sur le jeu de test.
- `explications_jeu` assemble tout pour un jeu ; `lancer_explications` met les résultats en cache.
"""
from __future__ import annotations

import ast
import re
import time
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
import shap
from imblearn.over_sampling import SMOTE
from sklearn.inspection import permutation_importance

from .ameliorations import RANDOM_STATE, avec_seuil, charger_jeu_corrige, mesurer_plus, pipeline_candidat
from .evaluation import charger_jeu

warnings.filterwarnings("ignore")
ARBRES = {"RF", "ET", "Cat", "LGBM", "XGB"}


# --------------------------------------------------------------------------- Reconstruction du modèle N3
def lire_params(texte) -> dict:
    """Les hyperparamètres sont enregistrés sous forme de texte (« np.float64(0.1) » compris)."""
    if not isinstance(texte, str) or not texte:
        return {}
    return ast.literal_eval(re.sub(r"np\.\w+\(([^)]*)\)", r"\1", texte))


def choisir_modele(res: pd.DataFrame, cle: str) -> pd.Series:
    """Meilleur modèle N3 d'un jeu selon le score de validation croisée (le test reste intact)."""
    n3 = res[(res["jeu"] == cle) & (res["niveau"] == "N3")]
    return n3.sort_values("cv_score", ascending=False).iloc[0]


def modele_n3(ligne: pd.Series, X_tr, y_tr, meta):
    """Réentraîne le pipeline N3 (préparation commune + SMOTE éventuel + modèle + seuil réglé en binaire)."""
    params = lire_params(ligne["params"])
    smote = params.pop("smote", "str")
    pipe, _ = pipeline_candidat(ligne["modele"], meta, y_tr.nunique(), equilibrage=True)
    pipe.set_params(smote=SMOTE(random_state=RANDOM_STATE, k_neighbors=3) if smote == "SMOTE" else "passthrough",
                    **params)
    pipe.fit(X_tr, y_tr)
    return pipe, avec_seuil(pipe, X_tr, y_tr)


# --------------------------------------------------------------------------- Variables
def variables_origine(meta: dict) -> list[str]:
    return [c for r in ("num", "log", "binaires", "cat") for c in meta.get(r, [])]


def vers_origine(noms_transformes, meta) -> list[str]:
    """Nom transformé (ex. « cp_typique » après one-hot) -> variable d'origine (« cp »)."""
    cats = sorted(meta.get("cat", []), key=len, reverse=True)
    out = []
    for n in noms_transformes:
        out.append(next((c for c in cats if n.startswith(c + "_")), n))
    return out


# --------------------------------------------------------------------------- SHAP
def _vers_tableau(v, n_classes):
    """Uniformise les sorties SHAP : binaire -> (n, f) pour la classe malade ; multiclasse -> (n, f, k)."""
    v = np.asarray(v.values if hasattr(v, "values") else v)
    if isinstance(v, list):
        v = np.stack(v, axis=-1)
    if n_classes == 2 and v.ndim == 3:
        v = v[..., 1] if v.shape[-1] == 2 else v[..., 0]
    return v


def valeurs_shap(pipe, X_tr, X_te, n_classes, n_max=200, n_fond=50):
    """Valeurs SHAP dans l'espace des variables transformées.
    Retourne (valeurs, données transformées expliquées, noms des variables transformées, unité)."""
    prep, clf, code = pipe.named_steps["prep"], pipe.named_steps["clf"], None
    noms = list(prep.get_feature_names_out())
    Z_tr = pd.DataFrame(prep.transform(X_tr), columns=noms)
    Z_te = pd.DataFrame(prep.transform(X_te), columns=noms)
    Z = Z_te.sample(min(n_max, len(Z_te)), random_state=RANDOM_STATE)
    if type(clf).__name__ in ("RandomForestClassifier", "ExtraTreesClassifier", "CatBoostClassifier",
                              "LGBMClassifier", "XGBClassifier"):
        expl = shap.TreeExplainer(clf)
        v = expl.shap_values(Z)
        unite = "probabilité" if type(clf).__name__ in ("RandomForestClassifier", "ExtraTreesClassifier") else "log-odds"
    else:
        fond = Z_tr.sample(min(n_fond, len(Z_tr)), random_state=RANDOM_STATE)
        f = (lambda A: clf.predict_proba(A)[:, 1]) if n_classes == 2 else clf.predict_proba
        expl = shap.PermutationExplainer(f, shap.maskers.Independent(fond.values), seed=RANDOM_STATE)
        v = expl(Z.values, silent=True).values
        unite = "probabilité"
    return _vers_tableau(v, n_classes), Z, noms, unite


def importance_shap(valeurs, noms, meta) -> pd.Series:
    """Importance globale = moyenne des |SHAP|, sommée sur les colonnes one-hot d'une même variable et sur
    les classes en multiclasse, puis normalisée (somme = 1) pour comparer les jeux."""
    a = np.abs(valeurs)
    if a.ndim == 3:
        a = a.sum(axis=2)
    s = pd.Series(a.mean(axis=0), index=vers_origine(noms, meta)).groupby(level=0).sum()
    return (s / s.sum()).sort_values(ascending=False)


# --------------------------------------------------------------------------- Permutation
def importance_permutation(modele, X_te, y_te, meta, n_repeats=10) -> pd.Series:
    """Perte d'exactitude équilibrée (points) quand on mélange une variable d'origine du jeu de test."""
    cols = [c for c in variables_origine(meta) if c in X_te.columns]
    r = permutation_importance(modele, X_te, y_te, scoring="balanced_accuracy", n_repeats=n_repeats,
                               random_state=RANDOM_STATE, n_jobs=-1)
    s = pd.Series(r.importances_mean, index=X_te.columns) * 100
    return s[cols].sort_values(ascending=False)


# --------------------------------------------------------------------------- Un jeu, plusieurs jeux
def explications_jeu(dossier: Path, cle: str, meta: dict, res: pd.DataFrame) -> dict:
    X_tr, X_te, y_tr, y_te, meta_c, _ = charger_jeu_corrige(dossier, cle, meta)
    ligne = choisir_modele(res, cle)
    t0 = time.perf_counter()
    pipe, final = modele_n3(ligne, X_tr, y_tr, meta_c)
    n_classes = y_tr.nunique()
    v, Z, noms, unite = valeurs_shap(pipe, X_tr, X_te, n_classes)
    imp_s = importance_shap(v, noms, meta_c)
    imp_p = importance_permutation(final, X_te, y_te, meta_c)
    m = mesurer_plus(final, X_te, y_te)
    return {"jeu": cle, "modele": ligne["modele"], "unite": unite, "temps_s": round(time.perf_counter() - t0, 1),
            "ba_phase2": ligne["balanced_accuracy"], "ba_refait": m["balanced_accuracy"],
            "shap": imp_s, "permutation": imp_p, "valeurs": v, "Z": Z, "noms": noms,
            "pipe": pipe, "final": final, "X_tr": X_tr, "X_te": X_te, "y_te": y_te, "meta": meta_c}


def lancer_explications(dossier: Path, cles: list[str], metas: dict, res: pd.DataFrame, cache: Path,
                        verbeux=True) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Importances SHAP et permutation pour chaque jeu, avec cache (results/04_importances.csv et
    results/04_modeles.csv). Seuls les jeux absents du cache sont calculés."""
    cache = Path(cache)
    cache_mod = cache.with_name(cache.stem.replace("importances", "modeles") + ".csv")
    imp = pd.read_csv(cache) if cache.exists() else pd.DataFrame()
    mod = pd.read_csv(cache_mod) if cache_mod.exists() else pd.DataFrame()
    faits = set(mod["jeu"]) if len(mod) else set()
    for cle in cles:
        if cle in faits:
            continue
        e = explications_jeu(dossier, cle, metas[cle], res)
        t = pd.DataFrame({"shap": e["shap"], "permutation": e["permutation"]}).fillna(0.0)
        t = t.rename_axis("variable").reset_index().assign(jeu=cle)
        imp = pd.concat([imp, t], ignore_index=True)
        mod = pd.concat([mod, pd.DataFrame([{k: e[k] for k in ("jeu", "modele", "unite", "temps_s", "ba_phase2",
                                                              "ba_refait")}])], ignore_index=True)
        imp.to_csv(cache, index=False); mod.to_csv(cache_mod, index=False)
        if verbeux:
            print(f"{cle:22s} {e['modele']:5s} {e['temps_s']:6.1f} s | 1re variable : {e['shap'].index[0]}", flush=True)
    return imp[imp["jeu"].isin(cles)].reset_index(drop=True), mod[mod["jeu"].isin(cles)].reset_index(drop=True)


# --------------------------------------------------------------------------- XAI comme outil d'audit
def audit_fuite(dossier: Path, cle: str, meta: dict) -> pd.Series:
    """Random Forest entraînée sur le jeu NON corrigé (variables fuyantes incluses) : l'importance SHAP
    montre si le modèle s'appuie sur la fuite."""
    from sklearn.ensemble import RandomForestClassifier
    from sklearn.pipeline import Pipeline
    from .ameliorations import preprocesseur_commun
    X_tr, X_te, y_tr, y_te, meta_o = charger_jeu(dossier, cle, meta)
    pipe = Pipeline([("prep", preprocesseur_commun(meta_o)),
                     ("clf", RandomForestClassifier(300, random_state=RANDOM_STATE, n_jobs=-1))]).fit(X_tr, y_tr)
    v, _, noms, _ = valeurs_shap(pipe, X_tr, X_te, y_tr.nunique())
    return importance_shap(v, noms, meta_o)
