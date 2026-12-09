# Projet 2 – Apprentissage ensembliste pour la prédiction de maladies

Étude comparative des méthodes ensemblistes (Bagging, Random Forest, Extra Trees, AdaBoost,
Gradient Boosting, XGBoost, LightGBM, CatBoost, Voting, Stacking) sur 18 jeux de données médicaux,
d'après *A Comparative Evaluation of Machine Learning Ensemble Approaches for Disease Prediction
Using Multiple Datasets* (2024), doi:10.1007/s12553-024-00835-w.

## Contenu

| Élément | Rôle |
|---|---|
| `01_comprehension_preparation_donnees.ipynb` | Compréhension des données et préparation (nettoyage spécifique + pipeline commun) |
| `data/raw/` | Fichiers bruts des 18 jeux (téléchargés automatiquement s'ils manquent) |
| `data/processed/` | Jeux nettoyés avec découpage train/test figé, `metadonnees.json`, `meta_caracteristiques.csv` (générés par le notebook) |
| `requirements.txt` | Dépendances Python |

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

Le notebook doit être lancé depuis le dossier du projet (c'est le cas par défaut dans VS Code) pour que les chemins `data/raw` et `data/processed` soient trouvés.

## Reproductibilité

- Graine unique `RANDOM_STATE = 42` ; découpage stratifié 80/20 ; validation croisée stratifiée à 5 plis.
- Imputation, encodage, normalisation et SMOTE sont ajustés uniquement sur les données d'entraînement (pipelines scikit-learn / imbalanced-learn).
