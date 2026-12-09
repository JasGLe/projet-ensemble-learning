# Jeux de données du projet 2 – Apprentissage ensembliste pour la prédiction de maladies

Ce document recense les **18 jeux de données** utilisés dans le notebook `01_comprehension_preparation_donnees.ipynb`. Pour chacun : source officielle, fichier réellement utilisé, description, chiffres clés et préparation appliquée.

**Conventions communes**
- La variable à prédire s'appelle toujours `cible` ; **1 = état pathologique** (malade, décès, récidive…).
- Découpage stratifié 80/20 (`random_state = 42`), validation croisée stratifiée à 5 plis.
- Imputation (médiane / mode), encodage one-hot, `log1p` et normalisation sont faits dans le pipeline, ajusté **uniquement sur le train**. Le nettoyage décrit ci-dessous ne fait aucune imputation.
- « Association max » : plus forte liaison d'une variable avec la cible (rapport de corrélation η pour une variable numérique, V de Cramér pour une variable catégorielle ; entre 0 et 1).

---

## Vue d'ensemble

| # | Jeu | Maladie | Tâche | Patients (brut → nettoyé) | Variables | Classe min. | Ratio déséq. | % manquants | Train / test |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Pima Indians Diabetes | Diabète | binaire | 768 → 768 | 8 | 34,9 % | 1,87 | 10,6 % | 614 / 154 |
| 2 | Heart Disease (Kaggle) | Cœur | binaire | 303 → 302 | 13 | 45,7 % | 1,19 | 0,15 % | 241 / 61 |
| 3 | ILPD – Indian Liver Patient | Foie | binaire | 583 → 570 | 10 | 28,8 % | 2,48 | 0,07 % | 456 / 114 |
| 4 | Chronic Kidney Disease | Rein | binaire | 400 → 400 | 24 | 37,5 % | 1,67 | 10,5 % | 320 / 80 |
| 5 | Breast Cancer Wisconsin (Diagnostic) | Sein | binaire | 569 → 569 | 30 | 37,3 % | 1,68 | 0 % | 455 / 114 |
| 6 | Breast Cancer Wisconsin (Original) | Sein | binaire | 699 → 691 | 9 | 34,4 % | 1,90 | 0,26 % | 552 / 139 |
| 7 | Breast Cancer (Ljubljana) | Sein (récidive) | binaire | 286 → 286 | 9 | 29,7 % | 2,36 | 0,35 % | 228 / 58 |
| 8 | Hepatitis | Foie (survie) | binaire | 155 → 155 | 19 | 20,6 % | 3,84 | 5,7 % | 124 / 31 |
| 9 | Heart Failure Clinical Records | Cœur (décès) | binaire | 299 → 299 | 11 | 32,1 % | 2,11 | 0 % | 239 / 60 |
| 10 | Early Stage Diabetes Risk | Diabète | binaire | 520 → 520 | 16 | 38,5 % | 1,60 | 0 % | 416 / 104 |
| 11 | Heart Failure Prediction (918) | Cœur | binaire | 918 → 918 | 10 | 44,7 % | 1,24 | 1,9 % | 734 / 184 |
| 12 | Stroke Prediction | AVC | binaire | 5 110 → 5 109 | 10 | 4,9 % | 19,5 | 0,39 % | 4 087 / 1 022 |
| 13 | Thyroid (hypothyroid) | Thyroïde | multiclasse (3) | 3 772 → 3 772 | 22 | 2,6 % | 35,9 | 2,8 % | 3 017 / 755 |
| 14 | Dermatology | Peau | multiclasse (6) | 366 → 366 | 34 | 5,5 % | 5,6 | 0,06 % | 292 / 74 |
| 15 | Lymphography | Système lymphatique | binaire | 148 → 142 | 18 | 43,0 % | 1,33 | 0 % | 113 / 29 |
| 16 | Haberman's Survival | Sein (survie) | binaire | 306 → 306 | 3 | 26,5 % | 2,78 | 0 % | 244 / 62 |
| 17 | Parkinson's Disease (voix) | Parkinson | binaire | 252 → 252 | 751 | 25,4 % | 2,94 | 0 % | 201 / 51 |
| 18 | Alzheimer's Disease (biomarqueurs) | Alzheimer | binaire | 333 → 333 | 130 | 27,3 % | 2,66 | 0 % | 266 / 67 |

**Total : 15 758 patients après nettoyage, 16 tâches binaires et 2 multiclasses.**

---

## 1. Pima Indians Diabetes (diabète)
- **Source officielle :** [UCI / Kaggle – Pima Indians Diabetes Database](https://www.kaggle.com/datasets/uciml/pima-indians-diabetes-database) (National Institute of Diabetes and Digestive and Kidney Diseases)
- **Fichier utilisé :** `data/raw/pima.csv`, issu de [jbrownlee/Datasets](https://raw.githubusercontent.com/jbrownlee/Datasets/master/pima-indians-diabetes.data.csv)
- **Description :** femmes d'origine Pima (Arizona) d'au moins 21 ans. 8 variables numériques : grossesses, glucose à 2 h, tension diastolique, pli cutané, insuline à 2 h, IMC, hérédité diabétique (*pedigree*), âge.
- **Cible :** `Outcome`, diabète dans les 5 ans (1 = 268, 0 = 500).
- **Problèmes relevés :** aucun manquant déclaré, mais des **zéros impossibles** : insuline 374 (48,7 %), pli cutané 227 (29,6 %), tension 35, IMC 11, glucose 5.
- **Préparation :** ces zéros sont remplacés par des valeurs manquantes (652 cellules) ; `log1p` sur `Insulin` et `DiabetesPedigreeFunction`.
- **Variables clés :** glucose (η ≈ 0,49), IMC, insuline, âge.

## 2. Heart Disease – version Kaggle (cœur)
- **Source officielle :** [UCI – Heart Disease (Cleveland)](https://archive.ics.uci.edu/dataset/45/heart+disease) ; version [Kaggle](https://www.kaggle.com/datasets/johnsmith88/heart-disease-dataset)
- **Fichiers utilisés :** `data/raw/heart.csv` ([sharmaroshan/Heart-UCI-Dataset](https://raw.githubusercontent.com/sharmaroshan/Heart-UCI-Dataset/master/heart.csv)) et, pour vérification, `data/raw/cleveland_uci.csv` ([dataprofessor/data](https://raw.githubusercontent.com/dataprofessor/data/master/heart-disease-cleveland.csv))
- **Description :** 13 variables : âge, sexe, douleur thoracique `cp`, tension `trestbps`, cholestérol `chol`, glycémie à jeun `fbs`, ECG `restecg`, fréquence cardiaque max `thalach`, angine d'effort `exang`, dépression ST `oldpeak`, pente ST `slope`, vaisseaux colorés `ca`, thalassémie `thal`.
- **Cible :** maladie coronarienne (après inversion : 1 = 138, 0 = 164).
- **Problèmes relevés :**
  - **cible inversée** : le rapprochement des 303 patients avec le fichier UCI d'origine montre que `target = 1` correspond exactement à `diagnosis = 0` (absence de maladie) ;
  - 1 doublon ; codes invalides `ca = 4` (5 patients) et `thal = 0` (2 patients) ;
  - catégories codées en nombres (`cp`, `restecg`, `slope`, `thal`).
- **Préparation :** `cible = 1 − target` ; doublon supprimé ; codes invalides passés en manquants ; `cp`, `restecg`, `slope`, `thal` en one-hot ; `ca` gardée comme variable ordinale numérique.
- **Variables clés :** `thal`, `cp`, `ca`, `exang`, `oldpeak`, `thalach` (association max 0,53).

## 3. ILPD – Indian Liver Patient Dataset (foie)
- **Source officielle :** [UCI – ILPD](https://archive.ics.uci.edu/dataset/225/ilpd+indian+liver+patient+dataset)
- **Fichier utilisé :** `data/raw/ilpd.xlsx` (version Kaggle), issu de [gvsrgh/Liver-Function-Analysis-Using-Python](https://raw.githubusercontent.com/gvsrgh/Liver-Function-Analysis-Using-Python/main/indian_liver_patient.xlsx)
- **Description :** patients d'Andhra Pradesh (Inde) : âge, sexe, bilirubine totale et directe, phosphatase alcaline, ALT, AST, protéines totales, albumine, rapport albumine/globuline.
- **Cible :** `Dataset` (1 = malade, 2 = sain), recodée 1 / 0 (406 / 164 après nettoyage).
- **Problèmes relevés :** 13 doublons, 4 manquants (rapport A/G), enzymes très asymétriques (asymétrie 10,5 pour l'AST, jusqu'à 4 929).
- **Préparation :** doublons supprimés ; sexe codé (homme = 1) ; `log1p` sur les deux bilirubines, la phosphatase alcaline, l'ALT et l'AST (l'asymétrie passe de 3–10 à 1,2–1,7).
- **Variables clés :** faibles associations (au plus 0,25 pour la bilirubine directe). C'est le jeu le plus difficile.

## 4. Chronic Kidney Disease (rein)
- **Source officielle :** [UCI – Chronic Kidney Disease](https://archive.ics.uci.edu/dataset/336/chronic+kidney+disease)
- **Fichier utilisé :** `data/raw/ckd.csv` (version Kaggle `kidney_disease.csv`), issu de [ArjunAnilPillai/Chronic-Kidney-Disease-dataset](https://raw.githubusercontent.com/ArjunAnilPillai/Chronic-Kidney-Disease-dataset/main/kidney_disease.csv)
- **Description :** données hospitalières indiennes : 24 variables (âge, tension, densité urinaire, albumine, sucre, glycémie, urée, créatinine, sodium, potassium, hémoglobine, hématocrite, globules blancs et rouges, hypertension, diabète, appétit, œdème, anémie…) et un identifiant.
- **Cible :** `ckd` = 1 (250), `notckd` = 0 (150).
- **Problèmes relevés :** 242 patients sur 400 incomplets (60,5 %) ; valeurs « sales » (`\tno`, ` yes`, `ckd\t`, `\t?`) ; `pcv`, `wc`, `rc` stockées en texte ; valeurs aberrantes de saisie (potassium à 47, sodium à 4,5).
- **Préparation :** `id` retiré ; tabulations et espaces supprimés ; `?` → manquant ; conversion numérique ; 10 variables qualitatives codées 0/1 ; `log1p` sur `bgr`, `bu`, `sc`, `pot`.
- **Variables clés :** `sg`, `hemo`, `pcv`, `al`, `rc` (association max 0,79). Jeu presque séparable.

## 5. Breast Cancer Wisconsin – Diagnostic (sein)
- **Source officielle :** [UCI – Breast Cancer Wisconsin (Diagnostic)](https://archive.ics.uci.edu/dataset/17/breast+cancer+wisconsin+diagnostic)
- **Fichier utilisé :** chargé directement par scikit-learn (`load_breast_cancer`)
- **Description :** 30 variables décrivant les noyaux cellulaires de ponctions mammaires (10 caractéristiques × moyenne, erreur type, pire valeur).
- **Cible :** malin = 1 (212), bénin = 0 (357). Le codage scikit-learn (0 = malin) est inversé.
- **Problèmes relevés :** aucun manquant ni doublon ; **forte multicolinéarité** (15 paires avec |r| > 0,95, par exemple rayon / périmètre / aire).
- **Variables clés :** `worst_concave_points`, `worst_perimeter`, `mean_concave_points` (≈ 0,79).

## 6. Breast Cancer Wisconsin – Original (sein)
- **Source officielle :** [UCI – Breast Cancer Wisconsin (Original)](https://archive.ics.uci.edu/dataset/15/breast+cancer+wisconsin+original)
- **Fichier utilisé :** `data/raw/biopsy.csv`, jeu `biopsy` du paquet R MASS via [Rdatasets](https://raw.githubusercontent.com/vincentarelbundock/Rdatasets/master/csv/MASS/biopsy.csv)
- **Description :** 9 caractéristiques cytologiques notées de 1 à 10 (épaisseur, uniformité de taille et de forme, adhérence, taille épithéliale, noyaux nus, chromatine, nucléoles, mitoses).
- **Cible :** malin = 1 (238), bénin = 0 (453).
- **Problèmes relevés :** 8 doubles saisies (même ID, mêmes valeurs) ; 16 manquants sur `bare_nuclei` ; 228 profils identiques entre patients différents.
- **Préparation :** doubles saisies supprimées ; `ID` retiré ; colonnes renommées.
- **Remarque :** 41 % des lignes de test ont un jumeau exact dans le train.

## 7. Breast Cancer – Ljubljana (récidive)
- **Source officielle :** [UCI – Breast Cancer](https://archive.ics.uci.edu/dataset/14/breast+cancer)
- **Fichier utilisé :** `data/raw/breast_ljubljana.csv`, issu de [jbrownlee/Datasets](https://raw.githubusercontent.com/jbrownlee/Datasets/master/breast-cancer.csv)
- **Description :** 9 variables qualitatives : tranche d'âge, ménopause, taille de tumeur, ganglions envahis, capsule ganglionnaire, grade de malignité, sein, quadrant, irradiation.
- **Cible :** récidive = 1 (85), pas de récidive = 0 (201).
- **Problèmes relevés :** 9 manquants (`node_caps`, `breast_quad`), 14 doublons, jeu bruité.
- **Préparation :** intervalles (âge, taille, ganglions) remplacés par leur centre ; `node_caps`, `breast`, `irradiat` codées 0/1 ; `menopause` et `breast_quad` en one-hot.
- **Variables clés :** grade de malignité (0,33) et ganglions envahis (0,32).

## 8. Hepatitis (survie)
- **Source officielle :** [UCI – Hepatitis](https://archive.ics.uci.edu/dataset/46/hepatitis)
- **Fichier utilisé :** `data/raw/hepatitis.arff`, issu de [renatopp/arff-datasets](https://raw.githubusercontent.com/renatopp/arff-datasets/master/classification/hepatitis.arff)
- **Description :** 19 variables : âge, sexe, traitements, symptômes, signes cliniques, analyses (bilirubine, phosphatase alcaline, SGOT, albumine, temps de prothrombine), histologie.
- **Cible :** décès = 1 (32), survie = 0 (123).
- **Problèmes relevés :** très petit jeu ; 48 % des patients ont au moins un manquant (`PROTIME` 43 %, `ALK_PHOSPHATE` 19 %).
- **Préparation :** oui/non → 0/1 ; sexe (homme = 1) ; `log1p` sur la bilirubine, la phosphatase alcaline et le SGOT.
- **Variables clés :** albumine (0,50), ascite, bilirubine, prothrombine.

## 9. Heart Failure Clinical Records (décès)
- **Source officielle :** [UCI – Heart Failure Clinical Records](https://archive.ics.uci.edu/dataset/519/heart+failure+clinical+records) (Chicco & Jurman, 2020)
- **Fichier utilisé :** `data/raw/heart_failure.csv`, issu de [MainakRepositor/Datasets](https://raw.githubusercontent.com/MainakRepositor/Datasets/master/heart_failure_clinical_records_dataset.csv)
- **Description :** 299 insuffisants cardiaques (Pakistan, 2015) : âge, anémie, CPK, diabète, fraction d'éjection, hypertension, plaquettes, créatinine et sodium sériques, sexe, tabac, durée de suivi.
- **Cible :** `DEATH_EVENT`, décès = 1 (96), survie = 0 (203).
- **Problème relevé :** **`time` est une variable fuyante** (durée de suivi connue seulement après l'évènement : médiane de 44,5 jours chez les décédés contre 172 chez les survivants).
- **Préparation :** `time` supprimée ; `log1p` sur la CPK et la créatinine sérique.
- **Variables clés :** créatinine sérique (0,29), fraction d'éjection, âge.

## 10. Early Stage Diabetes Risk Prediction (diabète)
- **Source officielle :** [UCI – Early Stage Diabetes Risk Prediction](https://archive.ics.uci.edu/dataset/529/early+stage+diabetes+risk+prediction+dataset)
- **Fichier utilisé :** `data/raw/early_diabetes.csv`, jeu `diabetes_data` du paquet R MLDataR via [Rdatasets](https://raw.githubusercontent.com/vincentarelbundock/Rdatasets/master/csv/MLDataR/diabetes_data.csv)
- **Description :** questionnaire de l'hôpital de Sylhet (Bangladesh) : âge, sexe et 14 symptômes oui/non (polyurie, polydipsie, perte de poids, fatigue, vision floue…).
- **Cible :** positif = 1 (320), négatif = 0 (200).
- **Problème relevé :** **269 doublons (52 %)** ; 69 % des lignes de test ont un jumeau exact dans le train, ce qui risque de surestimer les scores.
- **Préparation :** Yes/No → 1/0 ; sexe (homme = 1). Les doublons sont gardés pour rester comparable à la littérature ; une variante dédoublonnée est recommandée.
- **Variables clés :** polyurie (0,67), polydipsie (0,65), sexe.

## 11. Heart Failure Prediction – 918 patients (cœur)
- **Source officielle :** [Kaggle – Heart Failure Prediction](https://www.kaggle.com/datasets/fedesoriano/heart-failure-prediction) (fusion de 5 jeux cardiaques UCI)
- **Fichier utilisé :** `data/raw/heart918.csv`, jeu `heartdisease` du paquet R MLDataR via [Rdatasets](https://raw.githubusercontent.com/vincentarelbundock/Rdatasets/master/csv/MLDataR/heartdisease.csv)
- **Description :** âge, sexe, tension, cholestérol, glycémie à jeun, ECG, fréquence max, angine d'effort, dépression ST. Cette version n'a pas `ChestPainType` ni `ST_Slope`.
- **Cible :** `HeartDisease`, 1 = 508, 0 = 410.
- **Problème relevé :** 172 cholestérols à 0 (impossible) et manquants **informatifs** (88 % de malades parmi eux contre 48 % ailleurs) ; 1 tension à 0.
- **Préparation :** zéros → manquants ; ajout de l'indicateur `chol_manquant` ; sexe et angine codés 0/1 ; `RestingECG` en one-hot.
- **Variables clés :** angine d'effort (0,49), dépression ST, fréquence max, `chol_manquant`.

## 12. Stroke Prediction (AVC)
- **Source officielle :** [Kaggle – Stroke Prediction Dataset](https://www.kaggle.com/datasets/fedesoriano/stroke-prediction-dataset)
- **Fichier utilisé :** `data/raw/stroke.csv`, jeu `stroke_classification` du paquet R MLDataR via [Rdatasets](https://raw.githubusercontent.com/vincentarelbundock/Rdatasets/master/csv/MLDataR/stroke_classification.csv)
- **Description :** sexe, âge, hypertension, maladie cardiaque, stress au travail, résidence urbaine, glycémie moyenne, IMC, tabac.
- **Cible :** AVC = 1 (249), 0 = 4 860.
- **Problèmes relevés :** **déséquilibre extrême (4,9 %)** ; 201 IMC manquants, **non aléatoires** (19,9 % d'AVC si IMC manquant contre 4,3 % sinon) ; 1 patient de sexe « Other ».
- **Préparation :** identifiant retiré ; patient « Other » supprimé ; indicateur `bmi_manquant` ; `log1p` sur la glycémie.
- **Variables clés :** âge (0,25), puis faibles associations. Sans correction du déséquilibre, la régression logistique ne détecte que 2 % des AVC.

## 13. Thyroid Disease – hypothyroid (thyroïde, multiclasse)
- **Source officielle :** [UCI – Thyroid Disease](https://archive.ics.uci.edu/dataset/102/thyroid+disease) (Garvan Institute)
- **Fichier utilisé :** `data/raw/hypothyroid.arff`, issu de [renatopp/arff-datasets](https://raw.githubusercontent.com/renatopp/arff-datasets/master/classification/hypothyroid.arff)
- **Description :** âge, sexe, 14 indicateurs cliniques binaires, dosages TSH, T3, TT4, T4U, FTI, TBG (avec indicateurs « mesuré »), source d'orientation.
- **Cible :** 0 = négatif (3 481), 1 = hypothyroïdie compensée (194), 2 = hypothyroïdie avérée (97).
- **Problèmes relevés :** `TBG` entièrement manquant ; un âge de 455 ans ; classe `secondary_hypothyroid` de **2 patients seulement** ; 61 doublons.
- **Préparation :** `TBG` et les indicateurs « mesuré » supprimés ; âge > 110 → manquant ; secondaire regroupée avec primaire ; t/f → 1/0 ; `referral_source` en one-hot ; `log1p` sur la TSH.
- **Variables clés :** TSH (0,60), FTI, TT4.

## 14. Dermatology (maladies érythémato-squameuses, multiclasse)
- **Source officielle :** [UCI – Dermatology](https://archive.ics.uci.edu/dataset/33/dermatology)
- **Fichier utilisé :** `data/raw/dermatology.arff`, issu de [renatopp/arff-datasets](https://raw.githubusercontent.com/renatopp/arff-datasets/master/classification/dermatology.arff)
- **Description :** 12 signes cliniques et 22 signes histopathologiques notés de 0 à 3, plus l'âge et les antécédents familiaux.
- **Cible (6 classes) :** psoriasis 112, lichen plan 72, dermatite séborrhéique 61, dermatite chronique 52, pityriasis rosé 49, pityriasis rubra pilaire 20.
- **Problème relevé :** 8 âges manquants.
- **Préparation :** notes converties en nombres (échelle ordinale) ; cible recodée de 0 à 5.
- **Variables clés :** signes histologiques (infiltrat en bande, vacuolisation de la couche basale…), V de Cramér ≈ 0,57.

## 15. Lymphography (lymphographie)
- **Source officielle :** [UCI – Lymphography](https://archive.ics.uci.edu/dataset/63/lymphography)
- **Fichier utilisé :** `data/raw/lymph.arff`, issu de [renatopp/arff-datasets](https://raw.githubusercontent.com/renatopp/arff-datasets/master/classification/lymph.arff)
- **Description :** 18 variables décrivant vaisseaux et ganglions lymphatiques (déformations, blocages, nombre de ganglions…).
- **Cible d'origine :** métastases 81, lymphome malin 61, fibrose 4, normal 2.
- **Préparation :** les classes `fibrosis` et `normal` (6 patients) sont retirées car trop rares ; tâche binaire **lymphome malin (1) contre métastases (0)** ; oui/non → 0/1 ; variables nominales en one-hot.
- **Variables clés :** `changes_in_node` (0,61), nombre de ganglions.

## 16. Haberman's Survival (survie après cancer du sein)
- **Source officielle :** [UCI – Haberman's Survival](https://archive.ics.uci.edu/dataset/43/haberman+s+survival)
- **Fichier utilisé :** `data/raw/haberman.csv`, issu de [jbrownlee/Datasets](https://raw.githubusercontent.com/jbrownlee/Datasets/master/haberman.csv)
- **Description :** patientes opérées à Chicago (1958–1970) : âge, année d'opération, nombre de ganglions positifs.
- **Cible :** décès dans les 5 ans = 1 (81), survie = 0 (225).
- **Problèmes relevés :** seulement 3 variables ; 17 doublons ; très peu séparable.
- **Préparation :** cible recodée ; `log1p` sur les ganglions positifs.
- **Variables clés :** ganglions positifs (0,29), les deux autres variables étant quasi non informatives.

## 17. Parkinson's Disease – classification par la voix
- **Source officielle :** [UCI – Parkinson's Disease Classification](https://archive.ics.uci.edu/dataset/470/parkinson+s+disease+classification) (Sakar et al., 2019)
- **Fichier utilisé :** `data/raw/pd_speech.csv`, jeu `pd_speech` du paquet R modeldata via [Rdatasets](https://raw.githubusercontent.com/vincentarelbundock/Rdatasets/master/csv/modeldata/pd_speech.csv). Les 3 enregistrements de chaque personne y sont moyennés (252 lignes au lieu de 756), ce qui évite qu'une même personne soit à la fois dans le train et le test.
- **Description :** 750 caractéristiques acoustiques (jitter, shimmer, MFCC, ondelettes TQWT…) et le sexe.
- **Cible :** Parkinson = 1 (188), témoin = 0 (64).
- **Problèmes relevés :** **très grande dimension** (p/n ≈ 3) ; 1 173 paires avec |r| > 0,95 ; 364 variables très asymétriques.
- **Variables clés :** coefficients TQWT et MFCC (≈ 0,43).

## 18. Alzheimer's Disease – biomarqueurs
- **Source officielle :** [modeldata – ad_data](https://modeldata.tidymodels.org/reference/ad_data.html) (Craig-Schapiro et al., 2011, *PLoS ONE*)
- **Fichier utilisé :** `data/raw/ad_data.csv` via [Rdatasets](https://raw.githubusercontent.com/vincentarelbundock/Rdatasets/master/csv/modeldata/ad_data.csv)
- **Description :** 333 patients (Washington University) : 124 dosages protéiques du liquide céphalorachidien (déjà log-transformés), `tau`, `p_tau`, `Ab_42`, `VEGF`, sexe, génotype APOE.
- **Cible :** troubles cognitifs (`Impaired`) = 1 (91), témoin = 0 (242).
- **Préparation :** `Genotype` en one-hot ; `male` binaire.
- **Variables clés :** `tau` (0,45), `Ab_42`, `p_tau`. Les porteurs de l'allèle E4 sont plus fréquents chez les malades.

---

## Note sur l'accès aux fichiers

Les fichiers de `data/raw/` proviennent de **copies publiques sur GitHub** (Rdatasets, jbrownlee/Datasets, renatopp/arff-datasets…) des jeux UCI et Kaggle d'origine. Ce choix permet un téléchargement automatique sans compte ni clé d'API. Dans le rapport, citer les **sources officielles** (liens « Source officielle » ci-dessus) ; les liens « Fichier utilisé » garantissent la reproductibilité.

## Références principales

- Étude de référence : *A Comparative Evaluation of Machine Learning Ensemble Approaches for Disease Prediction Using Multiple Datasets* (2024), [doi:10.1007/s12553-024-00835-w](https://doi.org/10.1007/s12553-024-00835-w)
- Dua, D. & Graff, C. *UCI Machine Learning Repository*, University of California, Irvine – [archive.ics.uci.edu](https://archive.ics.uci.edu)
- Chicco, D. & Jurman, G. (2020). Machine learning can predict survival of patients with heart failure from serum creatinine and ejection fraction alone. *BMC Medical Informatics and Decision Making*, 20, 16.
- Sakar, C. O. et al. (2019). A comparative analysis of speech signal processing algorithms for Parkinson's disease classification. *Applied Soft Computing*, 74, 255–263.
- Craig-Schapiro, R. et al. (2011). Multiplexed immunoassay panel identifies novel CSF biomarkers for Alzheimer's disease diagnosis and prognosis. *PLoS ONE*, 6(4), e18850.
- Arel-Bundock, V. *Rdatasets* – [github.com/vincentarelbundock/Rdatasets](https://github.com/vincentarelbundock/Rdatasets)
