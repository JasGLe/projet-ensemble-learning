"""Améliorations par rapport au protocole de l'article (notebook 3).

Niveaux évalués, chacun ajoutant une étape au précédent :
  N0  protocole de l'article (notebook 2)                         données « article », GridSearchCV exactitude
  N1  données corrigées                                            sans doublons, sans variables fuyantes, découpage par lésion (HAM10000)
  N2  + préparation commune et réglage amélioré                   log1p + standardisation + one-hot, RandomizedSearchCV, critère équilibré
  N3  + gestion du déséquilibre                                    class_weight / SMOTE choisis par validation croisée, seuil de décision optimisé
  N4  + nouveaux ensembles                                         Voting souple et pondéré, Blending, Stacking diversifié
"""
from __future__ import annotations

import time
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from catboost import CatBoostClassifier
from imblearn.over_sampling import SMOTE
from imblearn.pipeline import Pipeline as ImbPipeline
from lightgbm import LGBMClassifier
from scipy.stats import loguniform, randint, uniform
from sklearn.base import BaseEstimator, ClassifierMixin, clone
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import ExtraTreesClassifier, RandomForestClassifier, StackingClassifier, VotingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, balanced_accuracy_score
from sklearn.model_selection import (RandomizedSearchCV, StratifiedGroupKFold, StratifiedKFold,
                                     TunedThresholdClassifierCV, cross_val_predict, train_test_split)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, OneHotEncoder, StandardScaler
from sklearn.utils.multiclass import unique_labels
from xgboost import XGBClassifier

from .ensembles import RANDOM_STATE, stacking_classique
from .evaluation import charger_jeu, mesurer

warnings.filterwarnings("ignore")


# --------------------------------------------------------------------------- N1 : données corrigées
def charger_jeu_corrige(dossier: Path, cle: str, meta: dict):
    """Version corrigée d'un jeu :
    - variables fuyantes retirées (métadonnée `fuite`) ;
    - doublons exacts supprimés (sur les variables et la cible), puis nouveau découpage stratifié 80/20 ;
    - HAM10000 : découpage **par lésion** (aucune lésion à la fois en train et en test).
    Retourne X_train, X_test, y_train, y_test, les métadonnées corrigées et un résumé des corrections."""
    X_tr, X_te, y_tr, y_te, meta = charger_jeu(dossier, cle, meta)
    X = pd.concat([X_tr, X_te]); y = pd.concat([y_tr, y_te])
    fuite, ids = meta.get("fuite", []), meta.get("ids", [])
    meta_c = {**meta, **{r: [c for c in meta[r] if c not in fuite] for r in ["num", "log", "binaires", "cat"]},
              "fuite": []}
    X = X.drop(columns=fuite)
    variables = [c for c in X.columns if c not in ids]
    complet = X.assign(cible=y.values)
    # Jeu groupé (HAM10000) : un doublon = une même lésion photographiée plusieurs fois. Deux lésions différentes
    # peuvent avoir les mêmes métadonnées (âge, sexe, localisation) sans être des doublons : on dédoublonne
    # donc à l'intérieur de chaque lésion, ce qui garde une image par lésion.
    groupe = ["lesion_id"] if "lesion_id" in ids else []
    doublons = complet.duplicated(subset=variables + ["cible"] + groupe)
    X, y = X[~doublons.values], y[~doublons.values]
    if ids and "lesion_id" in ids:
        # Découpage par groupe : 1 pli sur 5 pour le test, stratifié sur la cible
        sgkf = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
        i_tr, i_te = next(sgkf.split(X, y, groups=X["lesion_id"]))
        X_tr, X_te, y_tr, y_te = X.iloc[i_tr], X.iloc[i_te], y.iloc[i_tr], y.iloc[i_te]
        mode = "par lésion"
    elif doublons.any():
        X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, stratify=y, random_state=RANDOM_STATE)
        mode = "nouveau découpage 80/20"
    else:
        X_tr, X_te = X.loc[X.index.isin(X_tr.index)], X.loc[X.index.isin(X_te.index)]
        y_tr, y_te = y.loc[X_tr.index], y.loc[X_te.index]
        mode = "découpage du notebook 1"
    resume = {"doublons_retires": int(doublons.sum()), "variables_retirees": len(fuite), "decoupage": mode,
              "n_train": len(X_tr), "n_test": len(X_te)}
    return X_tr, X_te, y_tr.astype(int), y_te.astype(int), meta_c, resume


# --------------------------------------------------------------------------- N2 : préparation commune
def preprocesseur_commun(meta: dict) -> ColumnTransformer:
    """Pipeline commun du notebook 1 : imputation médiane / mode, log1p des variables asymétriques,
    standardisation, one-hot des nominales. Les identifiants ne sont jamais utilisés."""
    blocs = []
    if meta["num"]:
        blocs.append(("num", Pipeline([("imp", SimpleImputer(strategy="median")), ("sc", StandardScaler())]), meta["num"]))
    if meta["log"]:
        blocs.append(("log", Pipeline([("imp", SimpleImputer(strategy="median")),
                                       ("log", FunctionTransformer(np.log1p, feature_names_out="one-to-one")),
                                       ("sc", StandardScaler())]), meta["log"]))
    if meta["binaires"]:
        blocs.append(("bin", SimpleImputer(strategy="most_frequent"), meta["binaires"]))
    if meta["cat"]:
        blocs.append(("cat", Pipeline([("imp", SimpleImputer(strategy="most_frequent")),
                                       ("oh", OneHotEncoder(handle_unknown="ignore", sparse_output=False))]), meta["cat"]))
    return ColumnTransformer(blocs, remainder="drop", verbose_feature_names_out=False)


# --------------------------------------------------------------------------- Modèles candidats et espaces de recherche
CANDIDATS = ["RF", "ET", "Cat", "LGBM", "XGB", "CS"]


def candidat(code: str, n_classes: int, equilibrage: bool, n_variables: int = 0):
    """Modèle et espace de recherche (RandomizedSearchCV). Avec `equilibrage=True`, l'espace inclut
    la pondération des classes quand le modèle la permet ; SMOTE est ajouté par `pipeline_candidat`."""
    rs = RANDOM_STATE
    poids = {"clf__class_weight": [None, "balanced"]} if equilibrage else {}
    if code == "RF":
        return RandomForestClassifier(n_estimators=300, random_state=rs, n_jobs=1), {
            "clf__max_depth": [None, 5, 10, 20], "clf__min_samples_leaf": randint(1, 10),
            "clf__max_features": ["sqrt", "log2", 0.5], **poids}
    if code == "ET":
        return ExtraTreesClassifier(n_estimators=300, random_state=rs, n_jobs=1), {
            "clf__max_depth": [None, 5, 10, 20], "clf__min_samples_leaf": randint(1, 10),
            "clf__max_features": ["sqrt", "log2", 0.5], **poids}
    if code == "Cat":
        if n_variables > 200:      # très grande dimension (Parkinson, 751 variables) : arbres moins profonds, sinon des heures de calcul
            return CatBoostClassifier(iterations=200, verbose=0, random_seed=rs, thread_count=1, allow_writing_files=False), {
                "clf__depth": randint(3, 5), "clf__learning_rate": loguniform(0.03, 0.3),
                "clf__l2_leaf_reg": loguniform(1, 10),
                **({"clf__auto_class_weights": [None, "Balanced"]} if equilibrage else {})}
        return CatBoostClassifier(iterations=300, verbose=0, random_seed=rs, thread_count=1, allow_writing_files=False), {
            "clf__depth": randint(3, 8), "clf__learning_rate": loguniform(0.02, 0.3),
            "clf__l2_leaf_reg": loguniform(1, 10),
            **({"clf__auto_class_weights": [None, "Balanced"]} if equilibrage else {})}
    if code == "LGBM":
        return LGBMClassifier(n_estimators=300, random_state=rs, n_jobs=1, verbose=-1), {
            "clf__num_leaves": randint(7, 63), "clf__learning_rate": loguniform(0.01, 0.2),
            "clf__min_child_samples": randint(5, 40), "clf__subsample": uniform(0.6, 0.4), "clf__subsample_freq": [1],
            "clf__colsample_bytree": uniform(0.5, 0.5), **poids}
    if code == "XGB":
        return XGBClassifier(n_estimators=300, random_state=rs, n_jobs=1, verbosity=0), {
            "clf__max_depth": randint(2, 8), "clf__learning_rate": loguniform(0.01, 0.3),
            "clf__subsample": uniform(0.6, 0.4), "clf__colsample_bytree": uniform(0.5, 0.5),
            "clf__min_child_weight": randint(1, 10)}
    if code == "CS":
        return stacking_classique(), {"clf__final_estimator__C": loguniform(0.01, 100),
                                      **({"clf__final_estimator__class_weight": [None, "balanced"]} if equilibrage else {})}
    raise ValueError(code)


def pipeline_candidat(code, meta, n_classes, equilibrage):
    n_variables = sum(len(meta.get(r, [])) for r in ("num", "log", "binaires", "cat"))
    modele, espace = candidat(code, n_classes, equilibrage, n_variables)
    etapes = [("prep", preprocesseur_commun(meta))]
    if equilibrage:
        etapes.append(("smote", "passthrough"))
        espace = {**espace, "smote": ["passthrough", SMOTE(random_state=RANDOM_STATE, k_neighbors=3)]}
    etapes.append(("clf", modele))
    return ImbPipeline(etapes), espace


def critere(n_classes):
    return "balanced_accuracy" if n_classes == 2 else "f1_macro"


def regler(code, X_tr, y_tr, meta, equilibrage, n_iter=12, n_jobs=-1):
    """RandomizedSearchCV (5 plis stratifiés, critère = exactitude équilibrée en binaire, F1 macro en
    multiclasse). Retourne le meilleur pipeline réentraîné et son score de validation croisée."""
    n_classes = y_tr.nunique()
    pipe, espace = pipeline_candidat(code, meta, n_classes, equilibrage)
    cv = StratifiedKFold(5, shuffle=True, random_state=RANDOM_STATE)
    if code == "CS":
        n_iter = min(n_iter, 4)          # stacking : peu d'hyperparamètres et coût élevé
    rech = RandomizedSearchCV(pipe, espace, n_iter=n_iter, cv=cv, scoring=critere(n_classes), n_jobs=n_jobs,
                              random_state=RANDOM_STATE, refit=True, error_score=np.nan)
    rech.fit(X_tr, y_tr)
    return rech.best_estimator_, rech.best_score_, rech.best_params_


def avec_seuil(modele, X_tr, y_tr):
    """Binaire : seuil de décision choisi par validation croisée pour maximiser l'exactitude équilibrée."""
    if y_tr.nunique() != 2:
        return modele
    t = TunedThresholdClassifierCV(clone(modele), scoring="balanced_accuracy",
                                   cv=StratifiedKFold(5, shuffle=True, random_state=RANDOM_STATE), n_jobs=-1)
    return t.fit(X_tr, y_tr)


# --------------------------------------------------------------------------- N4 : nouveaux ensembles
class BlendingClassifier(ClassifierMixin, BaseEstimator):
    """Blending : les modèles de base sont entraînés sur 80 % du train ; le méta-apprenant (régression
    logistique) apprend sur leurs probabilités pour les 20 % restants ; les bases sont ensuite
    réentraînées sur tout le train."""

    def __init__(self, estimators, holdout=0.2, random_state=RANDOM_STATE):
        self.estimators = estimators
        self.holdout = holdout
        self.random_state = random_state

    def _probas(self, modeles, X):
        P = [m.predict_proba(X) for m in modeles]
        return np.hstack([p[:, 1:] if p.shape[1] == 2 else p for p in P])

    def fit(self, X, y):
        self.classes_ = unique_labels(y)
        X_a, X_b, y_a, y_b = train_test_split(X, y, test_size=self.holdout, stratify=y, random_state=self.random_state)
        bases = [clone(e).fit(X_a, y_a) for _, e in self.estimators]
        self.meta_ = LogisticRegression(max_iter=5000).fit(self._probas(bases, X_b), y_b)
        self.estimators_ = [clone(e).fit(X, y) for _, e in self.estimators]
        return self

    def predict_proba(self, X):
        return self.meta_.predict_proba(self._probas(self.estimators_, X))

    def predict(self, X):
        return self.classes_[np.argmax(self.predict_proba(X), axis=1)]


def choisir_bases_diverses(modeles: dict, scores: dict, X_tr, y_tr, k=4):
    """Stacking diversifié : on part du meilleur modèle (score de validation croisée), puis on ajoute
    à chaque étape le candidat dont les erreurs (prédictions hors pli) sont les moins corrélées à
    celles des modèles déjà choisis. Retourne les codes choisis et la matrice de corrélation des erreurs."""
    cv = StratifiedKFold(5, shuffle=True, random_state=RANDOM_STATE)
    erreurs = {c: (np.ravel(cross_val_predict(clone(m), X_tr, y_tr, cv=cv, n_jobs=-1)) != y_tr.values).astype(float)
               for c, m in modeles.items()}
    E = pd.DataFrame(erreurs)
    corr = E.corr().fillna(1.0)
    choisis = [max(scores, key=scores.get)]
    while len(choisis) < min(k, len(modeles)):
        reste = [c for c in modeles if c not in choisis]
        choisis.append(min(reste, key=lambda c: corr.loc[c, choisis].mean()))
    return choisis, corr


def nouveaux_ensembles(modeles: dict, scores: dict, X_tr, y_tr):
    """Construit les 4 nouveaux ensembles à partir des candidats réglés (pipelines complets)."""
    arbres = [c for c in ["RF", "ET", "Cat", "LGBM", "XGB"] if c in modeles]
    vote = VotingClassifier([(c, clone(modeles[c])) for c in arbres], voting="soft")
    poids = np.array([max(scores[c], 1e-3) for c in arbres])
    poids = (poids - poids.min() + 0.01) / (poids.max() - poids.min() + 0.01)      # écarte les moins bons
    vote_p = VotingClassifier([(c, clone(modeles[c])) for c in arbres], voting="soft", weights=list(poids))
    blend = BlendingClassifier([(c, clone(modeles[c])) for c in arbres])
    choisis, corr = choisir_bases_diverses(modeles, scores, X_tr, y_tr)
    stack = StackingClassifier([(c, clone(modeles[c])) for c in choisis],
                               final_estimator=LogisticRegression(max_iter=5000),
                               cv=StratifiedKFold(5, shuffle=True, random_state=RANDOM_STATE), n_jobs=1)
    return {"Vote": vote, "VoteP": vote_p, "Blend": blend, "StackDiv": stack}, choisis, corr


# --------------------------------------------------------------------------- Mesures
def mesurer_plus(modele, X, y) -> dict:
    """Métriques de l'article + exactitude équilibrée et score de Brier (calibration des probabilités)."""
    r = mesurer(modele, X, y)
    proba = modele.predict_proba(X)
    r["balanced_accuracy"] = balanced_accuracy_score(y, np.ravel(modele.predict(X)))
    if proba.shape[1] == 2:
        r["brier"] = brier_score_loss(y, proba[:, 1])
    else:
        Y = np.eye(proba.shape[1])[np.searchsorted(modele.classes_, np.asarray(y))]
        r["brier"] = float(np.mean(np.sum((proba - Y) ** 2, axis=1)))
    return r


# --------------------------------------------------------------------------- Exécution des niveaux N1 à N4
def executer_jeu(dossier: Path, cle: str, meta: dict, candidats=CANDIDATS) -> tuple[list[dict], dict]:
    """Évalue un jeu aux niveaux N1 à N4. Retourne les lignes de résultats et le résumé des corrections."""
    from sklearn.model_selection import GridSearchCV
    from .ensembles import variante
    from .evaluation import preprocesseur_article

    X_tr, X_te, y_tr, y_te, meta_c, resume = charger_jeu_corrige(dossier, cle, meta)
    lignes = []

    def ajouter(niveau, nom, modele, t0, cv=np.nan, params=""):
        r = {"jeu": cle, "niveau": niveau, "modele": nom, "cv_score": cv, "temps_s": round(time.perf_counter() - t0, 2),
             "params": params}
        r.update(mesurer_plus(modele, X_te, y_te))
        lignes.append(r)

    # N1 : données corrigées, protocole de l'article (préparation « article », GridSearchCV, exactitude)
    for code in candidats:
        t0 = time.perf_counter()
        modele, grille = variante(code)
        pipe = Pipeline([("prep", preprocesseur_article(meta_c)), ("clf", modele)])
        g = GridSearchCV(pipe, {f"clf__{k}": v for k, v in grille.items()}, scoring="accuracy", n_jobs=-1,
                         cv=StratifiedKFold(5, shuffle=True, random_state=RANDOM_STATE)).fit(X_tr, y_tr)
        ajouter("N1", code, g.best_estimator_, t0, g.best_score_)

    # N2 : préparation commune + RandomizedSearchCV sur un critère équilibré
    for code in candidats:
        t0 = time.perf_counter()
        m, s, p = regler(code, X_tr, y_tr, meta_c, equilibrage=False)
        ajouter("N2", code, m, t0, s, str(p))

    # N3 : + déséquilibre (class_weight / SMOTE dans l'espace de recherche) + seuil de décision
    regles, scores = {}, {}
    for code in candidats:
        t0 = time.perf_counter()
        m, s, p = regler(code, X_tr, y_tr, meta_c, equilibrage=True)
        regles[code], scores[code] = m, s
        ajouter("N3", code, avec_seuil(m, X_tr, y_tr), t0, s,
                str({k: (type(v).__name__ if k == "smote" else v) for k, v in p.items()}))

    # N4 : nouveaux ensembles construits sur les candidats réglés au niveau N3
    t0 = time.perf_counter()
    ens, choisis, corr = nouveaux_ensembles(regles, scores, X_tr, y_tr)
    for nom, e in ens.items():
        t1 = time.perf_counter()
        e.fit(X_tr, y_tr)
        ajouter("N4", nom, avec_seuil(e, X_tr, y_tr) if nom != "Blend" else e, t1,
                params=str(choisis) if nom == "StackDiv" else "")
    resume.update({"jeu": cle, "bases_stacking_diversifie": ", ".join(choisis)})
    return lignes, resume


def lancer_ameliorations(dossier: Path, cles: list[str], metas: dict, cache: Path, cache_corr: Path, verbeux=True):
    cache, cache_corr = Path(cache), Path(cache_corr)
    res = pd.read_csv(cache) if cache.exists() else pd.DataFrame()
    corr = pd.read_csv(cache_corr) if cache_corr.exists() else pd.DataFrame()
    faits = set(res["jeu"]) if len(res) else set()
    for cle in cles:
        if cle in faits:
            continue
        t0 = time.perf_counter()
        lignes, resume = executer_jeu(dossier, cle, metas[cle])
        res = pd.concat([res, pd.DataFrame(lignes)], ignore_index=True)
        corr = pd.concat([corr, pd.DataFrame([resume])], ignore_index=True)
        res.to_csv(cache, index=False); corr.to_csv(cache_corr, index=False)
        if verbeux:
            meilleur = pd.DataFrame(lignes).sort_values("balanced_accuracy").iloc[-1]
            print(f"{cle:22s} {time.perf_counter() - t0:6.0f} s | meilleur : {meilleur['niveau']} {meilleur['modele']} "
                  f"(exactitude équilibrée {meilleur['balanced_accuracy']:.3f})", flush=True)
    return res[res["jeu"].isin(cles)].reset_index(drop=True), corr[corr["jeu"].isin(cles)].reset_index(drop=True)
