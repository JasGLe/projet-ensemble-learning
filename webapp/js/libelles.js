// Textes français : noms des jeux, des modèles et des variables.
export const MODELES = {
  CB: ["Bagging classique", "Des arbres entraînés sur des tirages au hasard, puis un vote."],
  DT: ["Arbre de décision", "Un seul arbre, la référence de la famille."],
  Dag: ["Dagging", "Comme le bagging, mais sur des parties disjointes des données."],
  RF: ["Forêt aléatoire", "Bagging d'arbres, avec un tirage des variables à chaque division."],
  ET: ["Extra Trees", "Une forêt dont les seuils de division sont aussi tirés au hasard."],
  RS: ["Sous-espaces aléatoires", "Chaque arbre ne voit qu'une partie des variables."],
  CBoost: ["Gradient boosting", "Chaque arbre corrige l'erreur laissée par les précédents."],
  Ada: ["AdaBoost", "Les patients mal classés pèsent plus lourd au tour suivant."],
  Cat: ["CatBoost", "Boosting d'arbres symétriques."],
  XGB: ["XGBoost", "Boosting régularisé et rapide."],
  LGBM: ["LightGBM", "Boosting qui fait pousser l'arbre feuille par feuille."],
  Logit: ["LogitBoost", "Boosting qui minimise la perte logistique."],
  CS: ["Stacking classique", "Un modèle arbitre apprend à combiner cinq modèles différents."],
  "2L": ["Stacking à deux niveaux", "Deux arbitres, départagés par un troisième."],
  ML: ["Stacking multi-niveaux", "Des ensembles empilés sur des ensembles."],
  Vote: ["Vote", "Moyenne des probabilités de cinq modèles."],
  VoteP: ["Vote pondéré", "Les meilleurs modèles pèsent plus dans la moyenne."],
  Blend: ["Blending", "L'arbitre apprend sur 20 % des données mises de côté."],
  StackDiv: ["Stacking diversifié", "Notre proposition : combiner des modèles qui se trompent différemment."],
};

// clé du jeu : [nom court, constat fait pendant l'audit des données]
export const JEUX = {
  heart_comprehensive: ["Maladie cardiaque (1 190)", "272 lignes en double. Un même patient pouvait se trouver à la fois dans l'apprentissage et dans le test."],
  heart: ["Maladie cardiaque (Cleveland)", "Une cible inversée dans le fichier Kaggle, remise à l'endroit. Aucune fuite trouvée."],
  heart_1025: ["Maladie cardiaque (1 025)", "723 lignes en double : il n'y a que 302 patients réels. Presque chaque patient du test avait son jumeau dans l'apprentissage."],
  heart_failure: ["Insuffisance cardiaque", "La durée de suivi est plus courte pour les patients décédés. Elle révèle donc l'issue, et nous l'avons retirée."],
  bupa: ["Troubles du foie (BUPA)", "4 doublons retirés. La cible utilisée par l'article est un champ de découpage du fichier, pas un vrai diagnostic."],
  ilpd: ["Patients hépatiques indiens", "Aucune fuite trouvée. Les malades sont 2,5 fois plus nombreux que les sains."],
  covid_liver: ["Cancer du foie et COVID-19", "18 variables ne sont remplies que pour une des deux classes, comme le stade de la tumeur. Elles donnaient la réponse."],
  early_diabetes: ["Diabète précoce", "269 lignes en double, retirées avant de refaire le découpage."],
  pima: ["Diabète (Pima)", "Aucune fuite, mais 652 zéros impossibles (glycémie, IMC, insuline) traités comme des valeurs manquantes."],
  diabetes_2019: ["Diabète 2019", "632 lignes en double sur 951. Sans elles, l'exactitude perd 16 points."],
  retinopathy: ["Rétinopathie diabétique", "5 doublons retirés. Score stable : le jeu était propre."],
  ckd: ["Maladie rénale chronique", "Aucune fuite trouvée. Quelques analyses suffisent à séparer malades et sains."],
  ckd_13: ["Maladie rénale (13 variables)", "Valeurs manquantes déjà remplies par l'auteur du fichier. Le jeu reste très facile."],
  kidney_stone: ["Calculs rénaux", "Le fichier est trié par classe et contient un numéro de ligne. Ce numéro suffit à deviner la réponse. Nous ne l'utilisons pas."],
  ham10000: ["Lésions de la peau (HAM10000)", "Fichier trié par diagnostic et plusieurs photos par lésion. Avec l'âge, le sexe et la localisation seuls, 7 diagnostics restent hors de portée."],
  dermatology: ["Maladies de la peau", "Aucune fuite trouvée. Les signes au microscope séparent bien les 6 maladies."],
  wdbc: ["Cancer du sein (diagnostic)", "Aucune correction nécessaire."],
  wbc_original: ["Cancer du sein (original)", "228 profils identiques retirés."],
  breast_ljubljana: ["Récidive du cancer du sein", "14 doublons retirés. Jeu bruité : la récidive se prédit mal avec ces variables."],
  hepatitis: ["Survie à l'hépatite", "Aucune correction nécessaire. Seulement 31 patients de test."],
  heart_918: ["Insuffisance cardiaque (918)", "Aucune correction nécessaire."],
  stroke: ["Accident vasculaire cérébral", "Aucune fuite, mais un malade pour 20 sains : les modèles de départ ne détectent aucun AVC."],
  thyroid: ["Hypothyroïdie", "61 doublons retirés."],
  lymphography: ["Lymphographie", "Aucune correction nécessaire. Seulement 29 patients de test."],
  haberman: ["Survie après chirurgie du sein", "17 doublons retirés. Trois variables seulement, peu informatives."],
  parkinson: ["Parkinson (voix)", "Aucune correction. 751 mesures de la voix pour 252 personnes."],
  alzheimer: ["Alzheimer (biomarqueurs)", "Aucune correction nécessaire."],
};

const V = {
  age: "Âge", sex: "Sexe", gender: "Sexe", chest_pain_type: "Douleur thoracique", cp: "Douleur thoracique", resting_bp: "Tension au repos", trestbps: "Tension au repos",
  RestingBP: "Tension au repos", cholesterol: "Cholestérol", chol: "Cholestérol", fasting_blood_sugar: "Glycémie à jeun > 120 mg/dl", fbs: "Glycémie à jeun élevée", FastingBS: "Glycémie à jeun élevée",
  resting_ecg: "ECG au repos", restecg: "ECG au repos", RestingECG: "ECG au repos", max_heart_rate: "Fréquence cardiaque max", thalach: "Fréquence cardiaque max", MaxHR: "Fréquence cardiaque max",
  exercise_angina: "Angine à l'effort", exang: "Angine à l'effort", Angina: "Angine à l'effort", oldpeak: "Dépression du segment ST", HeartPeakReading: "Dépression du segment ST",
  st_slope: "Pente du segment ST", slope: "Pente du segment ST", chol_manquant: "Cholestérol non mesuré", ca: "Vaisseaux obstrués", thal: "Test au thallium",
  ejection_fraction: "Fraction d'éjection", serum_creatinine: "Créatinine", serum_sodium: "Sodium", high_blood_pressure: "Hypertension", anaemia: "Anémie", diabetes: "Diabète", smoking: "Tabac",
  platelets: "Plaquettes", creatinine_phosphokinase: "Créatine kinase", time: "Durée de suivi",
  gammagt: "Gamma-GT", sgpt: "Enzyme ALT", sgot: "Enzyme AST", SGOT: "Enzyme AST", mcv: "Volume des globules rouges", alkphos: "Phosphatase alcaline", ALK_PHOSPHATE: "Phosphatase alcaline", drinks: "Alcool par jour",
  Age: "Âge", AGE: "Âge", Gender: "Sexe", Sex: "Sexe", SEX: "Sexe", Total_Bilirubin: "Bilirubine totale", BILIRUBIN: "Bilirubine", Direct_Bilirubin: "Bilirubine directe", Alkaline_Phosphotase: "Phosphatase alcaline",
  Alamine_Aminotransferase: "Enzyme ALT", Aspartate_Aminotransferase: "Enzyme AST", Total_Protiens: "Protéines totales", Albumin: "Albumine", ALBUMIN: "Albumine", Albumin_and_Globulin_Ratio: "Rapport albumine / globuline",
  Prev_known_cirrhosis: "Cirrhose déjà connue", Mode_Presentation: "Mode de découverte", PS: "État général", Size: "Taille de la tumeur", pandemie: "Pendant la pandémie", Month: "Mois",
  HCC_TNM_Stage: "Stade TNM de la tumeur", HCC_BCLC_Stage: "Stade BCLC de la tumeur", ICC_TNM_Stage: "Stade du cholangiocarcinome", Etiology: "Étiologie", Surveillance_programme: "Suivi programmé", Cirrhosis: "Cirrhose",
  ExcessUrination: "Urines excessives", Polydipsia: "Soif excessive", Irritability: "Irritabilité", WeightLossSudden: "Perte de poids soudaine", Alopecia: "Perte de cheveux", Polyphagia: "Faim excessive",
  PartialPsoriasis: "Parésie partielle", Fatigue: "Fatigue", DelayHealing: "Cicatrisation lente", Itching: "Démangeaisons",
  Pregnancies: "Grossesses", Glucose: "Glycémie à 2 h", BloodPressure: "Tension diastolique", SkinThickness: "Pli cutané", BMI: "IMC", bmi: "IMC", Insulin: "Insuline à 2 h", DiabetesPedigreeFunction: "Antécédents familiaux (indice)",
  RegularMedicine: "Traitement régulier", BPLevel: "Niveau de tension", Family_Diabetes: "Diabète dans la famille", Stress: "Stress", SoundSleep: "Sommeil profond", Sleep: "Sommeil", highBP: "Hypertension", PhysicallyActive: "Activité physique", UrinationFreq: "Urines fréquentes",
  ma_1: "Microanévrismes, seuil 1", ma_2: "Microanévrismes, seuil 2", ma_3: "Microanévrismes, seuil 3", ma_4: "Microanévrismes, seuil 4", ma_5: "Microanévrismes, seuil 5", ma_6: "Microanévrismes, seuil 6",
  bp: "Tension diastolique", sg: "Densité urinaire", al: "Albumine dans l'urine", su: "Sucre dans l'urine", sod: "Sodium", hemo: "Hémoglobine", pcv: "Hématocrite", wc: "Globules blancs", rc: "Globules rouges", bgr: "Glycémie", bu: "Urée", sc: "Créatinine", pot: "Potassium",
  rbc: "Globules rouges urinaires anormaux", pc: "Cellules de pus anormales", pcc: "Amas de cellules de pus", ba: "Bactéries dans l'urine", htn: "Hypertension", dm: "Diabète", cad: "Maladie coronarienne", appet: "Appétit faible", pe: "Œdème des pieds", ane: "Anémie",
  Bp: "Tension diastolique", Sg: "Densité urinaire", Al: "Albumine dans l'urine", Su: "Sucre dans l'urine", Sod: "Sodium", Hemo: "Hémoglobine", Wbcc: "Globules blancs", Rbcc: "Globules rouges", Rbc: "Globules rouges urinaires", Bu: "Urée", Sc: "Créatinine", Pot: "Potassium", Htn: "Hypertension",
  calc: "Calcium", gravity: "Densité", urea: "Urée", osmo: "Osmolarité", cond: "Conductivité", ph: "pH", localization: "Localisation",
  hypertension: "Hypertension", heart_disease: "Maladie cardiaque", work_related_stress: "Stress au travail", urban_residence: "Habite en ville", avg_glucose_level: "Glycémie moyenne", smokes: "Tabac", bmi_manquant: "IMC non mesuré",
  erythema: "Rougeur", scaling: "Squames", definite_borders: "Bords nets", itching: "Démangeaisons", koebner_phenomenon: "Phénomène de Koebner", polygonal_papules: "Papules polygonales", follicular_papules: "Papules folliculaires", oral_mucosal_involvement: "Atteinte de la bouche", knee_and_elbow_involvement: "Atteinte genoux et coudes", scalp_involvement: "Atteinte du cuir chevelu", family_history: "Antécédents familiaux", melanin_incontinence: "Incontinence pigmentaire", eosinophils_in_the_infiltrate: "Éosinophiles", PNL_infiltrate: "Polynucléaires", fibrosis_of_the_papillary_dermis: "Fibrose du derme papillaire", exocytosis: "Exocytose", acanthosis: "Acanthose", hyperkeratosis: "Hyperkératose", parakeratosis: "Parakératose", clubbing_of_the_rete_ridges: "Crêtes épidermiques en massue", elongation_of_the_rete_ridges: "Crêtes épidermiques allongées", thinning_of_the_suprapapillary_epidermis: "Épiderme aminci", spongiform_pustule: "Pustule spongiforme", munro_microabcess: "Micro-abcès de Munro", focal_hypergranulosis: "Hypergranulose focale", disappearance_of_the_granular_layer: "Couche granuleuse absente", vacuolisation_and_damage_of_basal_layer: "Couche basale abîmée", spongiosis: "Spongiose", "saw-tooth_appearance_of_retes": "Crêtes en dents de scie", follicular_horn_plug: "Bouchon corné folliculaire", perifollicular_parakeratosis: "Parakératose périfolliculaire", inflammatory_monoluclear_inflitrate: "Infiltrat inflammatoire", "band-like_infiltrate": "Infiltrat en bande",
  worst_texture: "Texture (pire)", worst_concave_points: "Points concaves (pire)", mean_concave_points: "Points concaves (moyenne)", worst_concavity: "Concavité (pire)", worst_radius: "Rayon (pire)", radius_error: "Rayon (erreur)", worst_symmetry: "Symétrie (pire)", worst_area: "Aire (pire)", worst_perimeter: "Périmètre (pire)", worst_smoothness: "Régularité (pire)", area_error: "Aire (erreur)",
  cell_size_uniformity: "Uniformité de taille", bare_nuclei: "Noyaux nus", cell_shape_uniformity: "Uniformité de forme", bland_chromatin: "Chromatine", normal_nucleoli: "Nucléoles", clump_thickness: "Épaisseur des amas", epithelial_cell_size: "Taille épithéliale", marginal_adhesion: "Adhérence", mitoses: "Mitoses",
  deg_malig: "Grade de malignité", breast_quad: "Quadrant", irradiat: "Irradiation", node_caps: "Capsule ganglionnaire", tumor_size: "Taille de la tumeur", inv_nodes: "Ganglions envahis", menopause: "Ménopause", breast: "Sein atteint",
  SPIDERS: "Angiomes stellaires", ASCITES: "Ascite", FATIGUE: "Fatigue", LIVER_FIRM: "Foie ferme", PROTIME: "Temps de prothrombine", MALAISE: "Malaise", VARICES: "Varices", HISTOLOGY: "Histologie", Cholesterol: "Cholestérol",
  TSH: "TSH", FTI: "Indice de T4 libre", TT4: "T4 totale", T3: "T3", T4U: "Fixation de la T4", referral_source: "Service d'origine", on_thyroxine: "Sous thyroxine",
  block_of_affere: "Blocage afférent", changes_in_node: "Changements du ganglion", changes_in_lym: "Changements lymphatiques", extravasates: "Extravasation", special_forms: "Formes spéciales", changes_in_stru: "Changements de structure", no_of_nodes_in: "Nombre de ganglions", lym_nodes_enlar: "Ganglions agrandis",
  positive_nodes: "Ganglions positifs", operation_year: "Année d'opération", tau: "Protéine tau", Ab_42: "Bêta-amyloïde 42", p_tau: "Tau phosphorylée", Cystatin_C: "Cystatine C",
};
export const variable = (n) => V[n] ?? n.replaceAll("_", " ");

const OUI_NON = { 0: "Non", 1: "Oui" }, SEXE = { 0: "Femme", 1: "Homme" };
const UNITES = {
  resting_bp: "mmHg", cholesterol: "mg/dl", max_heart_rate: "bat/min", age: "ans", Age: "ans", Glucose: "mg/dl", BloodPressure: "mmHg", SkinThickness: "mm", BMI: "kg/m²", bmi: "kg/m²", Insulin: "µU/ml",
  Total_Bilirubin: "mg/dl", Direct_Bilirubin: "mg/dl", Alkaline_Phosphotase: "UI/l", Alamine_Aminotransferase: "UI/l", Aspartate_Aminotransferase: "UI/l", Total_Protiens: "g/dl", Albumin: "g/dl",
  avg_glucose_level: "mg/dl", bp: "mmHg", hemo: "g/dl", sc: "mg/dl", bgr: "mg/dl", bu: "mg/dl", sod: "mEq/l", pot: "mEq/l", pcv: "%", oldpeak: "mm",
};
export const unite = (n) => UNITES[n] ?? "";
export const codes = (n) => ({
  sex: SEXE, gender: SEXE, Gender: SEXE,
  chest_pain_type: { 1: "Angine typique", 2: "Angine atypique", 3: "Non angineuse", 4: "Aucune douleur" },
  resting_ecg: { 0: "Normal", 1: "Anomalie ST-T", 2: "Hypertrophie" },
  st_slope: { 1: "Montante", 2: "Plate", 3: "Descendante" },
}[n] ?? OUI_NON);

export const FAMILLES = {
  Bagging: "Des modèles indépendants, puis un vote.",
  Boosting: "Chaque modèle corrige le précédent.",
  Stacking: "Un arbitre combine des modèles différents.",
};
