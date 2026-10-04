# PersonalVision — notes de version

## 0.1.1 — version de test (4 octobre 2026)

Deuxième version de test du programme portable (`personal-vision-0.1.1.exe`, Windows, environ 5,7 Mo). Ce n'est pas encore la version 1.0 : elle sert à essayer le logiciel sur de vrais textes, **sur des copies de projet**.

### Ce que fait PersonalVision

**Écrire**
- Un projet est un dossier : un fichier Markdown par chapitre, les scènes à l'intérieur, tout en texte lisible. Rien n'est enfermé dans un format propre au logiciel.
- Un éditeur de type traitement de texte (gras, italique), une scène après l'autre dans un défilement continu, avec scènes pliables et alinéa à chaque paragraphe. Le collage se fait toujours en texte brut.
- Enregistrement automatique. Compatible avec un dossier OneDrive : un fichier « en ligne uniquement » n'est ouvert qu'à la demande, et une modification faite ailleurs est reprise ou signalée.
- Nouveau, Ouvrir et Fermer un projet ; titre du projet ; option « Titre de chapitre », option « Pas de chapitre » pour une nouvelle.
- Astérisme (séparateur « * » entre deux scènes).

**S'y retrouver**
- Panneau de navigation : insérer, renommer, supprimer, copier, couper, coller et déplacer chapitres et scènes par glisser-déposer. Ce qui est supprimé est conservé dans `resources/little-darlings/`.
- Chercher et remplacer dans tout le roman (sans expressions régulières), avec « Tout remplacer » confirmé et annulable.
- Total de signes du roman dans la barre d'état ; zoom de lecture.
- Menu clic droit du texte (couper, copier, coller, rechercher) branché sur le presse-papiers.

**Se faire aider par Claude**
- PersonalVision fournit un **skill** pour Claude Desktop (onglet Claude : « Enregistrer le skill pour Claude Desktop… », puis import dans Claude Desktop).
- Claude relit le texte et **propose** des modifications : il n'écrit jamais lui-même dans les chapitres. Pendant son travail, le texte est en lecture seule (bandeau, « Reprendre la main » à tout moment).
- Les propositions apparaissent dans le texte (retrait en rouge barré, ajout en vert) et dans l'onglet Modifications, où tu les valides ou les refuses une à une, ou toutes d'un coup.

**Livrer**
- Export Word (`.docx`) du roman entier, avec les styles par défaut de Word, un saut de page par chapitre, l'italique et le gras conservés.
- Réglages : auteur (inscrit dans le fichier Word) et langue de l'interface (français ou anglais).

### Nouveautés depuis la 0.1.0

- **Icône** : l'œil de PersonalVision dans un carré aux bords arrondis, plus grand dans son cadre.
- **Fenêtre** : elle s'ouvre agrandie et remplit la zone libre de l'écran (la barre d'état était coupée sur un écran de 1280 × 800).
- **Compteur de signes par chapitre** : nouvelle option de l'onglet Projet, désactivée par défaut ; elle affiche discrètement, à côté du titre de chaque chapitre, son nombre de signes espaces comprises.
- **Alinéa** : le premier paragraphe d'une scène a désormais son retrait, comme les autres.
- **Suggestions de Claude** :
  - la page se positionne sur la première suggestion quand elles arrivent, si elle n'est pas déjà à l'écran ;
  - le verrou se pose dès que Claude a trouvé le projet, avant qu'il ne lise (le bandeau apparaît donc pendant qu'il lit et analyse) ;
  - l'onglet Claude affiche le dossier du projet avec un bouton « Copier le dossier » : donne ce dossier à Claude dans ta demande, il ne sait pas quel projet est ouvert ;
  - plus de message de Claude dans la barre d'état (le bandeau, la barre de titre et l'onglet suffisent).
- **Menu** : « Ouvrir dans une nouvelle fenêtre » est retiré (il ne faisait rien).
- **Correction** : la croix de suppression d'un astérisme est centrée dans son cercle, et le cercle est aligné sur l'astérisme.
- **Nom du fichier** : l'exécutable porte sa version dans son nom, et la version est affichée en pied du menu ☰.

### À savoir

- **À réimporter** : après chaque mise à jour, réenregistre le skill depuis l'onglet Claude et réimporte-le dans Claude Desktop, pour que Claude suive les consignes à jour.
- **Windows** : le programme n'est pas signé, un avertissement SmartScreen peut apparaître au premier lancement (« Informations complémentaires », puis « Exécuter quand même »). Il utilise WebView2, présent sur Windows 11.
- **Réglages de l'appareil** (auteur, langue, zoom, largeur des panneaux, thème) : ils sont gardés dans le profil de l'application sous `%LOCALAPPDATA%\com.personalvision.app\`, pas à côté du programme. Copier le `.exe` ailleurs n'emporte donc pas ces réglages. Ce point est prévu pour plus tard.

### Limites connues

- **Pas encore vérifié à la main** : déplacement de la fenêtre à la souris, redimensionnement par les bords, double-clic sur le titre pour agrandir ; le rendu du `.docx` dans Word ; le comportement avec des fichiers réellement « en ligne uniquement » sur OneDrive ; l'ensemble avec Cowork ou en exécution dans le cloud ; macOS.
- **Export Word** : pas d'alinéa dans le texte, apparence des titres selon les réglages classiques de Word, pas de modèle Word.
- **Anglais** : traduction non relue par un anglophone. Les titres « Chapitre n » viennent du format de numérotation du projet et restent en français.
- **Pas encore là** : aide intégrée, écran « À propos », réglage des styles du texte, import des corrections d'un document Word relu, mémoire de projet pour Claude, instantanés.
