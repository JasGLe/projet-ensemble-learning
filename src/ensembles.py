"""Les 15 variantes ensemblistes de l'article de référence (Mahajan et al., 2024).

Familles et variantes (ordre et abréviations du tableau 3 de l'article) :

- Bagging  : CB (bagging classique), DT (arbre de décision), Dag (dagging), RF (forêt aléatoire),
             ET (extra trees), RS (sous-espaces aléatoires)
- Boosting : CBoost (boosting classique = gradient boosting), Ada (AdaBoost), Cat (CatBoost),
             XGB (XGBoost), LGBM (LightGBM), Logit (LogitBoost)
- Stacking : CS (stacking classique), 2L (stacking à deux niveaux), ML (stacking multi-niveaux)

L'article ne précise ni les apprenants de base ni les grilles d'hyperparamètres : les choix faits ici
sont documentés variante par variante et constituent des hypothèses de reproduction.
"""
from __future__ import annotations

import numpy as np
from catboost import CatBoostClassifier
from lightgbm import LGBMClassifier
from sklearn.base import BaseEstimator, ClassifierMixin, clone
from sklearn.ensemble import (AdaBoostClassifier, BaggingClassifier, ExtraTreesClassifier,
                              GradientBoostingClassifier, RandomForestClassifier, StackingClassifier)
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold
from sklearn.multiclass import OneVsRestClassifier
from sklearn.naive_bayes import GaussianNB
from sklearn.neighbors import KNeighborsClassifier
from sklearn.svm import SVC
from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor
from sklearn.utils.multiclass import unique_labels
from sklearn.utils.validation import check_is_fitted
from xgboost import XGBClassifier

RANDOM_STATE = 42


# --------------------------------------------------------------------------- Dagging
class DaggingClassifier(ClassifierMixin, BaseEstimator):
    """Dagging (Ting et Witten, 1997) : le train est découpé en `n_partitions` parties **disjointes**
    et stratifiées ; un modèle de base est entraîné sur chacune, puis leurs probabilités sont moyennées.
    Contrairement au bagging, il n'y a pas de tirage avec remise."""

    def __init__(self, estimator=None, n_partitions=10, random_state=None):
        self.estimator = estimator
        self.n_partitions = n_partitions
        self.random_state = random_state

    def fit(self, X, y):
        y = np.asarray(y)
        self.classes_ = unique_labels(y)
        base = self.estimator if self.estimator is not None else DecisionTreeClassifier(random_state=self.random_state)
        # pas plus de parties que d'exemples dans la plus petite classe (stratification possible)
        n_min = int(np.bincount(np.searchsorted(self.classes_, y)).min())
        k = max(2, min(self.n_partitions, n_min))
        plis = StratifiedKFold(n_splits=k, shuffle=True, random_state=self.random_state)
        self.estimators_ = []
        for _, idx in plis.split(np.zeros(len(y)), y):
            m = clone(base)
            if "random_state" in m.get_params():
                m.set_params(random_state=self.random_state)
            self.estimators_.append(m.fit(X[idx] if not hasattr(X, "iloc") else X.iloc[idx], y[idx]))
        return self

    def predict_proba(self, X):
        check_is_fitted(self, "estimators_")
        proba = np.zeros((X.shape[0], len(self.classes_)))
        for m in self.estimators_:
            cols = np.searchsorted(self.classes_, m.classes_)
            proba[:, cols] += m.predict_proba(X)
        return proba / len(self.estimators_)

    def predict(self, X):
        return self.classes_[np.argmax(self.predict_proba(X), axis=1)]


# --------------------------------------------------------------------------- LogitBoost
class _LogitBoostBinaire(ClassifierMixin, BaseEstimator):
    """LogitBoost binaire (Friedman, Hastie et Tibshirani, 2000) : à chaque itération, un arbre de
    régression est ajusté par moindres carrés pondérés sur la « réponse de travail » de Newton."""

    def __init__(self, n_estimators=100, learning_rate=1.0, max_depth=1, random_state=None):
        self.n_estimators = n_estimators
        self.learning_rate = learning_rate
        self.max_depth = max_depth
        self.random_state = random_state

    def fit(self, X, y):
        y = np.asarray(y)
        self.classes_ = unique_labels(y)
        y01 = (y == self.classes_[1]).astype(float)
        F = np.zeros(len(y))
        p = np.full(len(y), 0.5)
        self.estimators_ = []
        for _ in range(self.n_estimators):
            w = np.clip(p * (1 - p), 1e-10, None)
            z = np.clip((y01 - p) / w, -4, 4)          # bornage recommandé par Friedman et al.
            arbre = DecisionTreeRegressor(max_depth=self.max_depth, random_state=self.random_state)
            arbre.fit(X, z, sample_weight=w)
            F += self.learning_rate * 0.5 * arbre.predict(X)
            p = 1 / (1 + np.exp(-2 * F))
            self.estimators_.append(arbre)
        return self

    def decision_function(self, X):
        check_is_fitted(self, "estimators_")
        return sum(self.learning_rate * 0.5 * a.predict(X) for a in self.estimators_)

    def predict_proba(self, X):
        p1 = 1 / (1 + np.exp(-2 * self.decision_function(X)))
        return np.column_stack([1 - p1, p1])

    def predict(self, X):
        return self.classes_[(self.decision_function(X) > 0).astype(int)]


class LogitBoostClassifier(ClassifierMixin, BaseEstimator):
    """LogitBoost ; en multiclasse, stratégie « un contre le reste »."""

    def __init__(self, n_estimators=100, learning_rate=1.0, max_depth=1, random_state=None):
        self.n_estimators = n_estimators
        self.learning_rate = learning_rate
        self.max_depth = max_depth
        self.random_state = random_state

    def fit(self, X, y):
        self.classes_ = unique_labels(y)
        base = _LogitBoostBinaire(self.n_estimators, self.learning_rate, self.max_depth, self.random_state)
        self.modele_ = (base if len(self.classes_) == 2 else OneVsRestClassifier(base)).fit(X, y)
        return self

    def predict_proba(self, X):
        p = self.modele_.predict_proba(X)
        return p / p.sum(axis=1, keepdims=True)

    def predict(self, X):
        return self.modele_.predict(X)


# --------------------------------------------------------------------------- Stacking
def _bases_simples():
    # Apprenants de base hétérogènes et simples (niveau 1 de tous les stackings)
    return [
        ("dt", DecisionTreeClassifier(max_depth=8, random_state=RANDOM_STATE)),
        ("knn", KNeighborsClassifier(n_neighbors=7)),
        ("nb", GaussianNB()),
        ("svm", SVC(kernel="rbf", random_state=RANDOM_STATE)),       # decision_function (sans Platt, plus rapide)
        ("lr", LogisticRegression(max_iter=5000)),
    ]


def stacking_classique():
    """CS : un niveau d'apprenants simples hétérogènes, méta-apprenant = régression logistique."""
    return StackingClassifier(_bases_simples(), final_estimator=LogisticRegression(max_iter=5000),
                              cv=5, n_jobs=1)


def stacking_deux_niveaux():
    """2L : niveau 1 = apprenants simples ; niveau 2 = deux méta-apprenants (régression logistique et
    forêt aléatoire), eux-mêmes combinés par une régression logistique finale."""
    niveau2 = StackingClassifier([("lr2", LogisticRegression(max_iter=5000)),
                                  ("rf2", RandomForestClassifier(n_estimators=200, random_state=RANDOM_STATE))],
                                 final_estimator=LogisticRegression(max_iter=5000), cv=5)
    return StackingClassifier(_bases_simples(), final_estimator=niveau2, cv=5, n_jobs=1)


def stacking_multi_niveaux():
    """ML : niveau 1 = apprenants simples + ensembles (RF, ET, GB) ; niveau 2 = trois méta-apprenants
    (régression logistique, forêt aléatoire, gradient boosting) ; niveau 3 = régression logistique."""
    bases = _bases_simples() + [
        ("rf", RandomForestClassifier(n_estimators=200, random_state=RANDOM_STATE)),
        ("et", ExtraTreesClassifier(n_estimators=200, random_state=RANDOM_STATE)),
        ("gb", GradientBoostingClassifier(random_state=RANDOM_STATE)),
    ]
    niveau2 = StackingClassifier([("lr2", LogisticRegression(max_iter=5000)),
                                  ("rf2", RandomForestClassifier(n_estimators=200, random_state=RANDOM_STATE)),
                                  ("gb2", GradientBoostingClassifier(n_estimators=50, random_state=RANDOM_STATE))],
                                 final_estimator=LogisticRegression(max_iter=5000), cv=5)
    return StackingClassifier(bases, final_estimator=niveau2, cv=5, n_jobs=1)


# --------------------------------------------------------------------------- Catalogue des 15 variantes
FAMILLES = {"Bagging": ["CB", "DT", "Dag", "RF", "ET", "RS"],
            "Boosting": ["CBoost", "Ada", "Cat", "XGB", "LGBM", "Logit"],
            "Stacking": ["CS", "2L", "ML"]}
ORDRE = [v for f in FAMILLES.values() for v in f]
FAMILLE_DE = {v: f for f, vs in FAMILLES.items() for v in vs}

NOMS = {"CB": "Bagging classique", "DT": "Arbre de décision", "Dag": "Dagging", "RF": "Random Forest",
        "ET": "Extra Trees", "RS": "Sous-espaces aléatoires", "CBoost": "Boosting classique (Gradient Boosting)",
        "Ada": "AdaBoost", "Cat": "CatBoost", "XGB": "XGBoost", "LGBM": "LightGBM", "Logit": "LogitBoost",
        "CS": "Stacking classique", "2L": "Stacking à deux niveaux", "ML": "Stacking multi-niveaux"}


def variante(code: str, n_classes: int = 2):
    """Retourne (modèle non entraîné, grille GridSearchCV) pour une variante de l'article.
    Les grilles sont volontairement petites (2 à 6 combinaisons) et de taille comparable."""
    rs = RANDOM_STATE
    dt = DecisionTreeClassifier(random_state=rs)
    if code == "CB":
        return BaggingClassifier(dt, random_state=rs), {"n_estimators": [50, 100], "max_samples": [0.7, 1.0]}
    if code == "DT":
        return dt, {"max_depth": [None, 5, 10], "min_samples_leaf": [1, 5]}
    if code == "Dag":
        return DaggingClassifier(dt, random_state=rs), {"n_partitions": [5, 10]}
    if code == "RF":
        return RandomForestClassifier(random_state=rs), {"n_estimators": [100, 300], "max_depth": [None, 10]}
    if code == "ET":
        return ExtraTreesClassifier(random_state=rs), {"n_estimators": [100, 300], "max_depth": [None, 10]}
    if code == "RS":
        return (BaggingClassifier(dt, bootstrap=False, random_state=rs),
                {"n_estimators": [50, 100], "max_features": [0.5, 0.7]})
    if code == "CBoost":
        return GradientBoostingClassifier(random_state=rs), {"n_estimators": [100, 200], "learning_rate": [0.05, 0.1]}
    if code == "Ada":
        return AdaBoostClassifier(random_state=rs), {"n_estimators": [50, 200], "learning_rate": [0.5, 1.0]}
    if code == "Cat":
        return (CatBoostClassifier(iterations=200, verbose=0, random_seed=rs, thread_count=1, allow_writing_files=False),
                {"depth": [4, 6], "learning_rate": [0.05, 0.1]})
    if code == "XGB":
        return (XGBClassifier(learning_rate=0.1, random_state=rs, n_jobs=1, verbosity=0),
                {"n_estimators": [100, 300], "max_depth": [3, 6]})
    if code == "LGBM":
        return (LGBMClassifier(random_state=rs, n_jobs=1, verbose=-1),
                {"n_estimators": [100, 300], "num_leaves": [15, 31]})
    if code == "Logit":
        return LogitBoostClassifier(random_state=rs), {"n_estimators": [50, 100], "learning_rate": [0.5, 1.0]}
    if code == "CS":
        return stacking_classique(), {"final_estimator__C": [0.1, 1.0, 10.0]}
    if code == "2L":
        return stacking_deux_niveaux(), {"final_estimator__final_estimator__C": [0.1, 1.0]}
    if code == "ML":
        return stacking_multi_niveaux(), {"final_estimator__final_estimator__C": [0.1, 1.0]}
    raise ValueError(code)
