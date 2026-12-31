# Application web du projet

Site statique (HTML, CSS, JavaScript), sans étape de construction ni serveur Python. Les six modèles du niveau N3 tournent dans le navigateur.

| Page | Contenu |
|---|---|
| Accueil | L'histoire en quatre étapes des 1 022 patients de test du jeu AVC, avec un curseur à déplacer |
| Comprendre | Un arbre, un bagging, un boosting ou un stacking qui apprennent sous vos yeux sur deux variables de Pima |
| Résultats | Article, reproduction et données corrigées en trois étapes, puis tous les détails dans des volets |
| Enquête | Trois variables qui trichent à trouver, puis ce que regarde le modèle (SHAP) pour les 27 jeux |
| À vous de jouer | Un pronostic sur un vrai patient de test, comparé à celui du modèle, pour 6 maladies |

Les animations sont désactivées si le système demande de réduire les mouvements.

## Lancer en local

```bash
cd webapp
python -m http.server 8000
```

Ouvrir ensuite http://localhost:8000. Un double-clic sur `index.html` ne suffit pas : le navigateur bloque alors le chargement des données.

## Mettre en ligne sur Vercel

Importer le dépôt dans Vercel, choisir `webapp` comme *Root Directory* et *Other* comme *Framework Preset*, puis déployer.

## Regénérer et vérifier les données

Depuis la racine du dépôt (environ 20 secondes, aucun nouveau réglage) :

```bash
python webapp/scripts/exporter.py ref.json
node webapp/scripts/verifier.mjs ref.json
```

`exporter.py` reconstruit les modèles avec les hyperparamètres de `results/` et s'arrête si un score diffère de celui de l'étude. `verifier.mjs` compare les probabilités et les valeurs SHAP du navigateur à celles de Python.

Police Poppins, licence OFL (`fonts/LICENSE-Poppins.txt`). Application pédagogique : elle ne pose aucun diagnostic.
