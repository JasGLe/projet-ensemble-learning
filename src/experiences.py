"""Protocole de reproduction de l'article : réglage par GridSearchCV (validation croisée stratifiée à
5 plis sur le train, critère = exactitude), réentraînement sur tout le train, évaluation unique sur le test.
Les résultats sont mis en cache dans un CSV pour ne pas tout recalculer à chaque exécution."""
from __future__ import annotations

import time
import warnings
from pathlib import Path

import pandas as pd
from sklearn.model_selection import GridSearchCV, StratifiedKFold
from sklearn.pipeline import Pipeline

from .ensembles import FAMILLE_DE, ORDRE, RANDOM_STATE, variante
from .evaluation import charger_jeu, charger_metadonnees, mesurer, preprocesseur_article


def evaluer(dossier: Path, cle: str, code: str, meta: dict, sans_fuite: bool = False, n_jobs: int = -1) -> dict:
    X_tr, X_te, y_tr, y_te, meta = charger_jeu(dossier, cle, meta)
    modele, grille = variante(code, n_classes=y_tr.nunique())
    pipe = Pipeline([("prep", preprocesseur_article(meta, sans_fuite)), ("clf", modele)])
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
    recherche = GridSearchCV(pipe, {f"clf__{k}": v for k, v in grille.items()}, cv=cv, scoring="accuracy",
                             n_jobs=n_jobs, refit=True, error_score="raise")
    t0 = time.perf_counter()
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        recherche.fit(X_tr, y_tr)
    duree = time.perf_counter() - t0
    res = {"jeu": cle, "article": meta.get("article"), "categorie": meta.get("categorie"), "variante": code,
           "famille": FAMILLE_DE[code], "cv_accuracy": recherche.best_score_, "temps_s": round(duree, 2),
           "params": str({k.replace("clf__", ""): v for k, v in recherche.best_params_.items()})}
    res.update(mesurer(recherche.best_estimator_, X_te, y_te))
    return res


def lancer(dossier: Path, cles: list[str], fichier_cache: Path, variantes: list[str] = ORDRE,
           sans_fuite: bool = False, recalculer: bool = False, verbeux: bool = True) -> pd.DataFrame:
    """Évalue toutes les combinaisons (jeu, variante) absentes du cache et les y ajoute au fur et à mesure."""
    fichier_cache = Path(fichier_cache)
    cache = pd.read_csv(fichier_cache) if fichier_cache.exists() and not recalculer else pd.DataFrame()
    faits = set(zip(cache.get("jeu", []), cache.get("variante", [])))
    metas = charger_metadonnees(dossier)
    lignes = []
    for cle in cles:
        for code in variantes:
            if (cle, code) in faits:
                continue
            r = evaluer(dossier, cle, code, metas[cle], sans_fuite)
            lignes.append(r)
            if verbeux:
                print(f"{cle:22s} {code:7s} exactitude test = {r['accuracy']:.3f}  ({r['temps_s']:.1f} s)", flush=True)
            pd.concat([cache, pd.DataFrame(lignes)], ignore_index=True).to_csv(fichier_cache, index=False)
    res = pd.concat([cache, pd.DataFrame(lignes)], ignore_index=True)
    return res[res["jeu"].isin(cles) & res["variante"].isin(variantes)].reset_index(drop=True)
