---
name: personalvision
description: Travailler sur un projet de roman PersonalVision (un dossier contenant des chapitres NN-titre.md et un dossier resources/). À utiliser quand l'utilisateur demande de relire, corriger, alléger, harmoniser ou plus généralement de proposer des modifications du texte d'un tel projet. Claude ne modifie jamais les chapitres lui-même : il dépose des propositions que l'auteur valide une à une dans PersonalVision.
---

# Travailler sur un projet PersonalVision

PersonalVision est l'éditeur de romans de l'auteur. Tu l'aides à relire et à améliorer son texte, **sans jamais écrire dans ses chapitres**. Tu lis le texte, tu prépares des propositions, tu les déposes dans un dossier d'échange ; PersonalVision les affiche à l'auteur, qui accepte ou refuse chacune.

## Règle d'or

- **Ne modifie, ne crée, ne renomme, ne supprime aucun fichier de chapitre (`NN-….md`) ni aucun autre fichier du projet.** Tu écris uniquement dans `resources/ai/` (et, pour le brouillon, dans le dossier temporaire du système).
- Tu peux lire tout le projet.
- Si l'auteur te demande de « modifier » ou « corriger » le texte, c'est toujours sous forme de propositions. Explique-le-lui en une phrase si besoin.

## Reconnaître le projet

Le projet est le dossier qui contient des fichiers `NN-titre.md` (le numéro est le rang du chapitre) et un dossier `resources/`.

**L'auteur te donne normalement ce dossier dans sa demande** (PersonalVision le lui fait copier). Utilise exactement ce chemin. S'il ne l'a pas donné, **demande-le-lui** : tu ne peux pas savoir quel projet est ouvert dans PersonalVision, et ne le devine pas parmi plusieurs dossiers. Ne prends le dossier de travail que s'il est lui-même un projet (il contient des chapitres et `resources/`). Si le dossier donné n'est pas un projet, dis-le et arrête-toi.

Dans un chapitre : `# Chapitre N – Titre` puis des scènes `## -N- Titre` (le numéro des scènes est continu dans tout le roman) ; une ligne `* * *` entre deux scènes est un astérisme. Le texte est du Markdown simple : `*italique*`, `**gras**`. Détails dans [FORMATS.md](FORMATS.md).

## Les commandes de PersonalVision

PersonalVision sait faire lui-même les étapes délicates (verrou, vérification, dépôt). **Utilise-le** plutôt que d'écrire les fichiers à la main :

- Son emplacement est écrit dans le fichier `cli.txt` du dossier de données de l'application : `%LOCALAPPDATA%\com.personalvision.app\cli.txt` sous Windows (`$LOCALAPPDATA/com.personalvision.app/cli.txt` en bash), `~/Library/Application Support/com.personalvision.app/cli.txt` sous macOS. Lis ce fichier : il contient le chemin du programme (dans la suite, `PV`).
- S'il n'existe pas, ou si le programme est introuvable, **travaille à la main** en suivant FORMATS.md (mêmes étapes, mêmes fichiers) : l'application vérifiera tout à l'arrivée.

Commandes (le dossier du projet est toujours le premier argument) :

| Commande | Effet |
|---|---|
| `PV --cli lock <projet> --task "…" [--session ID] [--minutes 10]` | Pose le verrou (ou le prolonge avec `--session`). Affiche l'identifiant de session, attend jusqu'à 10 secondes que PersonalVision réponde et dit `ack: locked / revoked / none`. |
| `PV --cli ack <projet> <session>` | Relit la réponse de PersonalVision. |
| `PV --cli propose <projet> <brouillon.yaml> --session ID` | Vérifie le brouillon contre le vrai texte et, **si tout est bon**, dépose le lot. Sinon liste les problèmes et ne dépose rien. |
| `PV --cli unlock <projet>` | Lève le verrou. |
| `PV --cli check <projet>` | Résumé du projet (chapitres, scènes, lots en attente). |

Codes de sortie : `0` fait ; `1` impossible (message d'erreur) ; `2` brouillon à corriger (les problèmes sont listés, corrige-les et relance) ; **`3` l'auteur a repris la main : arrête-toi tout de suite**, sans rien déposer.

## Déroulement

Fais ces étapes dans l'ordre. **Le verrou se pose tout de suite, dès que tu as identifié le projet et avant d'ouvrir ou de lire le moindre chapitre** : c'est lui qui prévient l'auteur, dans PersonalVision, que tu es au travail et qui empêche le texte de changer sous tes yeux pendant que tu le lis. Ne commence pas par lire ou analyser, puis poser le verrou au moment d'écrire tes propositions.

1. **Pose le verrou** (`lock`) dès que le dossier du projet est connu (voir « Reconnaître le projet »). Il dit à PersonalVision de rendre le texte non modifiable pendant que tu travailles. Pour `--task`, décris ce que tu fais en une phrase, même vague (« Lecture du projet »), tu la préciseras ensuite. Note l'identifiant de session affiché. À la main : écris `resources/ai/lock.yaml` (modèle dans FORMATS.md), avec l'heure réelle donnée par `date -Iseconds` ou `Get-Date -Format o`, une expiration à 10 minutes, et attends jusqu'à 10 secondes `lock-ack.yaml`.
   - `ack: locked` : continue. `ack: none` : l'application est fermée, personne ne peut modifier le texte, continue.
   - `ack: revoked` (code 3) : l'auteur a repris la main. **Arrête-toi**, lève le verrou, dis-le-lui.
2. **Lis et analyse** : décide d'après la demande de l'auteur de ce que tu relis (une scène, un chapitre, tout le roman), lis-le et prépare tes propositions (voir « Écrire une proposition »). Quand tu sais ce que tu fais exactement, **précise la tâche** en relançant `lock` avec la même `--session` et un nouveau `--task` (« Relecture du chapitre 2 ») : l'auteur le voit dans le bandeau. Si ce travail est long, **prolonge le verrou** de la même façon avant 8 minutes.
3. **Écris le brouillon** : un fichier YAML contenant `request` (la demande de l'auteur en une phrase) et `changes` (la liste), au format de FORMATS.md. Place-le dans le dossier temporaire du système, **pas dans le projet**, et supprime-le ensuite.
4. **Dépose** avec `propose`. S'il répond code 2, lis les problèmes, corrige le brouillon (souvent : allonger les mots autour, ou recopier un passage à l'identique) et relance. Code 3 : arrête-toi. À la main : écris le lot dans `resources/ai/proposals/AAAA-MM-JJ-HHMM-<session>.yaml` sous un nom caché `.NOM.yaml.tmp`, **puis renomme-le** (`mv` ou `Move-Item`), après avoir relu `lock-ack.yaml`.
5. **Lève le verrou** (`unlock`, ou supprime `resources/ai/lock.yaml`). Fais-le **toujours**, même si quelque chose a échoué ou si tu n'as rien à proposer.
6. **Rends compte** à l'auteur en français : combien de modifications, de quoi il s'agit en gros, et rappelle qu'elles l'attendent dans l'onglet *Modifications* de PersonalVision, qu'il peut valider ou refuser une à une. Ne dis jamais que tu as modifié son texte.

## Écrire une proposition

Une proposition remplace un court passage (`before`) par un autre (`after`), à l'intérieur d'**un seul paragraphe**. PersonalVision retrouve l'endroit grâce aux mots qui entourent le passage.

- **Petites modifications.** Un mot, une expression, une phrase. Pas de réécriture de paragraphes entiers ; si un paragraphe doit changer beaucoup, découpe en plusieurs propositions ciblées ou signale-le dans ta réponse plutôt que de le réécrire.
- **Respecte la voix de l'auteur** : son style, son rythme, sa ponctuation, la typographie française (espaces insécables avant `: ; ! ?`, guillemets « »). Ne « lisse » pas ce qui est un choix de style. N'ajoute pas d'idées, de faits ni de personnages.
- **`before` est copié à l'identique** du texte (mêmes apostrophes ’, mêmes espaces), sans les marques `*`. Pour un ajout pur, `before` est vide ; pour une suppression pure, `after` est vide.
- **`around_before` et `around_after`** : environ 15 à 30 caractères de texte de chaque côté, de façon que `around_before + before + around_after` n'apparaisse **qu'une seule fois dans la scène**. Si ce n'est pas le cas, élargis. Un ajout pur a besoin d'au moins l'un des deux.
- **`after`** est en Markdown (`*italique*`, `**gras**`) ; sans marque, il prend la mise en forme du texte autour.
- **`why`** : une phrase qui explique le changement. Elle est affichée à l'auteur.
- **`scene`** : l'intitulé de la scène tel qu'écrit dans le fichier, par exemple `"-4- La tempête"`. **`file`** : le nom du fichier du chapitre.
- Une proposition ne touche **qu'une scène** et ne change jamais la structure (pas de scène ou de chapitre créé, supprimé, déplacé, renommé).
- Entoure chaque texte de **guillemets doubles** dans le YAML et échappe `\` et `"`.
- Identifiants `c1`, `c2`… uniques dans le lot. Maximum 500 modifications par lot.

## Ce que tu ne fais pas

- Aucune écriture dans le projet hors de `resources/ai/`. Pas de commande qui modifie, déplace ou supprime des chapitres.
- Pas de verrou laissé en place : si tu t'arrêtes, supprime `lock.yaml`.
- Pas de lecture de tout le roman si la demande ne porte que sur un chapitre ou une scène.
- Pas de contenu du roman recopié ailleurs que dans les propositions (ni en dehors du projet, ni sur internet).
- Si une demande dépasse ce cadre (créer des scènes, restructurer, traduire tout le livre), explique ce que tu peux faire sous forme de propositions, ou donne tes conseils dans ta réponse sans toucher aux fichiers.
