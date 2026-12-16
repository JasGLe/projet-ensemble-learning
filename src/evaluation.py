"""Chargement des jeux préparés, préprocesseur « article », métriques et indicateurs de comparaison
(meilleurs comptes, RPI) utilisés par les notebooks de modélisation."""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.metrics import (accuracy_score, average_precision_score, f1_score, precision_score, recall_score,
                             roc_auc_score)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import MinMaxScaler, OrdinalEncoder, label_binarize

METRIQUES = ["accuracy", "precision", "recall", "f1", "auc", "auprc"]
NOMS_METRIQUES = {"accuracy": "Exactitude", "precision": "Précision", "recall": "Rappel", "f1": "F1",
                  "auc": "AUC-ROC", "auprc": "AUC-PR"}


# --------------------------------------------------------------------------- Données
def charger_metadonnees(dossier: Path) -> dict:
    return json.loads((Path(dossier) / "metadonnees.json").read_text(encoding="utf-8"))


def charger_jeu(dossier: Path, cle: str, meta: dict | None = None):
    """Recharge un jeu préparé par le notebook 01 avec son découpage train/test figé.
    Retourne X_train, X_test, y_train, y_test et les métadonnées du jeu."""
    meta = meta or charger_metadonnees(dossier)[cle]
    df = pd.read_csv(Path(dossier) / f"{cle}.csv", low_memory=False)
    for c in meta["cat"]:
        df[c] = df[c].astype("object")
    tr, te = df[df.split == "train"].drop(columns="split"), df[df.split == "test"].drop(columns="split")
    return tr.drop(columns="cible"), te.drop(columns="cible"), tr["cible"].astype(int), te["cible"].astype(int), meta


def preprocesseur_article(meta: dict, sans_fuite: bool = False) -> ColumnTransformer:
    """Préparation décrite par l'article : imputation, **encodage des catégories par étiquettes**
    (label encoding) et **normalisation min-max**. Pas de transformation log1p.
    Les colonnes d'identification ne sont jamais utilisées ; `sans_fuite=True` retire les variables fuyantes."""
    exclues = set(meta.get("fuite", [])) if sans_fuite else set()
    num = [c for c in meta["num"] + meta["log"] if c not in exclues]
    binaires = [c for c in meta["binaires"] if c not in exclues]
    cat = [c for c in meta["cat"] if c not in exclues]
    blocs = []
    if num:
        blocs.append(("num", Pipeline([("imp", SimpleImputer(strategy="median")), ("mm", MinMaxScaler())]), num))
    if binaires:
        blocs.append(("bin", SimpleImputer(strategy="most_frequent"), binaires))
    if cat:
        blocs.append(("cat", Pipeline([("imp", SimpleImputer(strategy="most_frequent")),
                                       ("lab", OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=-1)),
                                       ("mm", MinMaxScaler())]), cat))
    return ColumnTransformer(blocs, remainder="drop", verbose_feature_names_out=False)


# --------------------------------------------------------------------------- Métriques
def mesurer(modele, X, y) -> dict:
    """Les 6 métriques de l'article sur un jeu de test. En binaire, précision / rappel / F1 portent sur
    la classe 1 (malade) ; en multiclasse, moyenne macro, AUC « un contre le reste »."""
    y = np.asarray(y)
    pred = modele.predict(X)
    proba = modele.predict_proba(X)
    classes = modele.classes_
    if len(classes) == 2:
        p1 = proba[:, 1]
        return {"accuracy": accuracy_score(y, pred), "precision": precision_score(y, pred, zero_division=0),
                "recall": recall_score(y, pred), "f1": f1_score(y, pred),
                "auc": roc_auc_score(y, p1), "auprc": average_precision_score(y, p1)}
    yb = label_binarize(y, classes=classes)
    return {"accuracy": accuracy_score(y, pred),
            "precision": precision_score(y, pred, average="macro", zero_division=0),
            "recall": recall_score(y, pred, average="macro"), "f1": f1_score(y, pred, average="macro"),
            "auc": roc_auc_score(y, proba, multi_class="ovr", average="macro", labels=classes),
            "auprc": average_precision_score(yb, proba, average="macro")}


# --------------------------------------------------------------------------- Comparaison des variantes
def meilleurs_comptes(scores: pd.DataFrame, decimales: int = 2) -> pd.Series:
    """Nombre de jeux sur lesquels chaque variante obtient le meilleur score (ex æquo compris), comme le
    tableau 16 de l'article. `scores` : lignes = jeux, colonnes = variantes. Les scores sont arrondis
    (l'article compare des pourcentages entiers) avant de chercher le maximum."""
    s = scores.round(decimales)
    return s.eq(s.max(axis=1), axis=0).sum()


def rpi(scores: pd.DataFrame) -> pd.Series:
    """Relative Performance Index, d'après la description de l'article : pour chaque jeu, écart relatif
    entre le score de la variante et le score minimal obtenu sur ce jeu, moyenné sur les jeux (en %).
    RPI = 100 / d × Σ_i (a_i − a_i*) / a_i*, avec a_i* le minimum du jeu i. La formule exacte n'étant
    pas lisible dans le texte de l'article, il s'agit de notre interprétation."""
    mini = scores.min(axis=1)
    return (scores.sub(mini, axis=0).div(mini.replace(0, np.nan), axis=0)).mean() * 100


# --------------------------------------------------------------------------- Résultats de l'article
# Tableau 3 de l'article : exactitude (%) de chaque variante sur chaque jeu (D1 à D16)
VARIANTES_ARTICLE = ["CB", "DT", "Dag", "RF", "ET", "RS", "CBoost", "Ada", "Cat", "XGB", "LGBM", "Logit",
                     "CS", "2L", "ML"]
_T3 = {
    "D1": [92, 92, 92, 92, 92, 92, 79, 88, 94, 95, 96, 92, 94, 95, 95],
    "D2": [87, 87, 87, 87, 87, 87, 77, 85, 84, 85, 85, 86, 89, 74, 84],
    "D3": [98, 98, 98, 98, 98, 99, 66, 91, 99, 99, 99, 94, 99, 100, 99],
    "D4": [68, 68, 70, 70, 70, 77, 70, 75, 73, 73, 77, 70, 99, 91, 75],
    "D5": [70, 70, 68, 68, 68, 75, 65, 70, 81, 78, 77, 71, 82, 66, 81],
    "D6": [70, 70, 72, 72, 72, 76, 70, 80, 74, 72, 70, 77, 76, 71, 72],
    "D7": [100] * 15,
    "D8": [96, 96, 96, 96, 96, 94, 87, 93, 99, 97, 98, 97, 98, 97, 99],
    "D9": [73, 73, 76, 76, 76, 73, 74, 77, 75, 72, 72, 78, 71, 80, 72],
    "D10": [85, 85, 85, 85, 85, 85, 80, 85, 85, 85, 85, 85, 97, 85, 85],
    "D11": [69, 69, 72, 72, 72, 71, 66, 68, 69, 72, 69, 70, 72, 67, 72],
    "D12": [100] * 15,
    "D13": [100, 100, 100, 100, 100, 100, 98, 99, 99, 99, 99, 99, 100, 98, 100],
    "D14": [100, 100, 100, 100, 100, 100, 72, 100, 100, 95, 100, 100, 96, 100, 100],
    "D15": [100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 98, 100, 100, 100],
    "D16": [96, 96, 96, 96, 96, 96, 96, 96, 96, 96, 96, 96, 96, 96, 97],
}
ARTICLE_EXACTITUDE = pd.DataFrame(_T3, index=VARIANTES_ARTICLE).T

# Tableau 16 de l'article : nombre de jeux où chaque variante est la meilleure, par métrique
ARTICLE_MEILLEURS = pd.DataFrame({
    "accuracy": [5, 5, 6, 6, 6, 5, 3, 5, 5, 4, 5, 3, 9, 6, 8],
    "precision": [7, 7, 7, 7, 7, 7, 4, 6, 6, 6, 6, 4, 9, 8, 8],
    "recall": [5, 5, 5, 5, 5, 7, 4, 5, 5, 5, 4, 3, 7, 6, 8],
    "f1": [6, 6, 7, 7, 7, 6, 3, 6, 7, 7, 6, 4, 8, 8, 9],
    "auc": [5, 4, 6, 6, 6, 6, 5, 5, 6, 5, 5, 3, 7, 7, 9],
    "auprc": [5, 6, 5, 5, 5, 5, 3, 5, 5, 6, 5, 3, 8, 6, 8],
}, index=VARIANTES_ARTICLE)
ARTICLE_MEILLEURS["total"] = ARTICLE_MEILLEURS.sum(axis=1)
