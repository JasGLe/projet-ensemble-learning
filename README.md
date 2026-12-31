# Projet 2 – Apprentissage ensembliste pour la prédiction de maladies

Étude comparative des méthodes ensemblistes (Bagging, Random Forest, Extra Trees, AdaBoost,
Gradient Boosting, XGBoost, LightGBM, CatBoost, Voting, Stacking) sur 27 jeux de données médicaux,
d'après *A Comparative Evaluation of Machine Learning Ensemble Approaches for Disease Prediction
Using Multiple Datasets* (2024), doi:10.1007/s12553-024-00835-w.

L'étude reprend **les 16 jeux de l'article et ses 5 catégories de maladies** (cœur, foie, diabète, rein, peau) pour reproduire ses résultats, puis ajoute 11 jeux et 5 catégories (sein, AVC, thyroïde, lymphe, neurologie). Le détail de chaque jeu est dans [`DATASETS.md`](DATASETS.md).

## Contenu

| Élément | Rôle |
|---|---|
| `01_comprehension_preparation_donnees.ipynb` | Compréhension des données et préparation (nettoyage spécifique + pipeline commun) |
| `02_reproduction_article.ipynb` | Reproduction de l'article : 15 variantes ensemblistes × 16 jeux, comparaison avec ses tableaux 3 et 16 et son RPI |
| `03_ameliorations.ipynb` | Améliorations sur les 27 jeux, en 4 niveaux : N1 données corrigées (doublons, fuites, découpage par lésion), N2 prétraitement commun + recherche aléatoire, N3 gestion du déséquilibre (poids, SMOTE, seuil), N4 nouveaux ensembles (vote, vote pondéré, blending, stacking diversifié) ; tests de Friedman/Nemenyi et Wilcoxon, méta-analyse |
| `04_explicabilite.ipynb` | Explicabilité (XAI) des meilleurs modèles N3 sur les 27 jeux : SHAP, importance par permutation, LIME, cohérence clinique, explications de patients, audit des fuites |
| `src/` | Code partagé par les notebooks de modélisation : `ensembles.py` (les 15 variantes, dont Dagging, LogitBoost et les stackings à plusieurs niveaux), `evaluation.py` (chargement, préparation « article », métriques, RPI, résultats de l'article), `experiences.py` (GridSearchCV, évaluation, cache), `ameliorations.py` (niveaux N1 à N4 du notebook 3), `explicabilite.py` (SHAP, permutation, audit des fuites du notebook 4) |
| `results/` | Résultats calculés (`02_reproduction_article.csv` sert de cache : le notebook 2 ne recalcule que ce qui manque) et tableaux exportés pour le rapport |
| `data/raw/` | Fichiers bruts des 27 jeux : les 18 d'origine (téléchargés automatiquement s'ils manquent) et les 9 jeux de l'article préfixés `dNN_` (Kaggle / UCI, téléchargés à la main et versionnés) |
| `data/processed/` | Jeux nettoyés avec découpage train/test figé, `metadonnees.json` (rôles des colonnes, catégorie de maladie, identifiant D1–D16 de l'article, variables fuyantes), `meta_caracteristiques.csv` (générés par le notebook) |
| `DATASETS.md` | Fiche de chaque jeu : source, préparation, problèmes relevés |
| `webapp/` | Application web interactive : résultats, atelier d'apprentissage, explications et test de patients (voir `webapp/README.md`) |
| `requirements.txt` | Dépendances Python |

## Principaux résultats

| Phase | Notebook | Résultat principal |
| --- | --- | --- |
| 0. Données | 01 | 27 jeux, 5 catégories de l'article + 5 ajoutées. Doublons (D1, D3, D8, D10) et variables qui fuient (D4 `time`, D7 stades, D15 `dx_type`) repérés. |
| 1. Reproduction | 02 | 14 jeux sur 16 reproduits (écart moyen +0,4 point d'exactitude). Les 100 % de D14 et D15 viennent de l'ordre des lignes. Le stacking ne domine pas. |
| 2. Améliorations | 03 | Sur données corrigées, seule la gestion du déséquilibre (N3) apporte un gain net : +3,0 points d'exactitude équilibrée (Wilcoxon p = 0,0013), rappel des malades de 72 % à 80 %. |
| 3. Explicabilité | 04 | Les modèles s'appuient sur des facteurs médicaux connus (2,8 des 3 premières variables sur les jeux de l'article). SHAP retrouve les fuites de l'article. |

## Installation et exécution (Visual Studio Code)

1. Installer Python 3.10+ et, dans VS Code, les extensions **Python** et **Jupyter**.
2. Ouvrir le dossier `projet-ensemble-learning` dans VS Code (*File > Open Folder*).
3. Créer un environnement virtuel et installer les dépendances :

   ```bash
   python -m venv .venv
   # Windows : .venv\Scripts\activate    |    macOS / Linux : source .venv/bin/activate
   pip install -r requirements.txt
   ```

4. Ouvrir `01_comprehension_preparation_donnees.ipynb`, choisir le noyau `.venv` (en haut à droite), puis **Run All**.
   L'exécution complète prend environ une minute.
5. Ouvrir ensuite `02_reproduction_article.ipynb` et **Run All**. Avec le cache `results/02_reproduction_article.csv`, l'exécution prend une quinzaine de secondes ; pour tout recalculer, mettre `RECALCULER = True` (≈ 15 à 20 minutes sur 4 cœurs).
6. Ouvrir ensuite `03_ameliorations.ipynb` et **Run All**. Les résultats sont mis en cache dans `results/03_ameliorations.csv` : seuls les jeux absents du cache sont calculés (≈ 1 à 2 heures pour les 27 jeux sur 4 cœurs, dont la plus grande partie pour HAM10000, AVC, thyroïde et Parkinson). Pour tout recalculer, supprimer `results/03_ameliorations.csv` et `results/03_corrections.csv`.
7. Ouvrir enfin `04_explicabilite.ipynb` et **Run All** (quelques minutes ; cache dans `results/04_importances.csv` et `results/04_modeles.csv`, à supprimer pour tout recalculer). Il utilise les résultats du notebook 3.

Les notebooks doivent être lancés depuis le dossier du projet (c'est le cas par défaut dans VS Code) pour que les chemins `data/raw`, `data/processed` et `results` soient trouvés.

## Reproductibilité

- Graine unique `RANDOM_STATE = 42` ; découpage stratifié 80/20 ; validation croisée stratifiée à 5 plis.
- Imputation, encodage, normalisation et SMOTE sont ajustés uniquement sur les données d'entraînement (pipelines scikit-learn / imbalanced-learn).
