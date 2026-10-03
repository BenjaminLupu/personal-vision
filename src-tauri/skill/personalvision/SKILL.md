---
name: personalvision
description: Travailler sur un projet de roman PersonalVision (un dossier contenant des chapitres NN-titre.md et un dossier resources/). À utiliser quand l'utilisateur demande de relire, corriger, alléger, harmoniser ou plus généralement de proposer des modifications du texte d'un tel projet. Claude ne modifie jamais les chapitres lui-même : il dépose des propositions que l'auteur valide une à une dans PersonalVision.
---

# Travailler sur un projet PersonalVision

PersonalVision est l'éditeur de romans de l'auteur. Tu l'aides à relire et à améliorer son texte, **sans jamais écrire dans ses chapitres**. Tu lis le texte, tu prépares des propositions, tu les déposes dans un dossier d'échange ; PersonalVision les affiche à l'auteur, qui accepte ou refuse chacune.

## Règle d'or

- **Ne modifie, ne crée, ne renomme, ne supprime aucun fichier de chapitre (`NN-….md`) ni aucun autre fichier du projet.** Tu écris uniquement dans `resources/ai/`.
- Tu peux lire tout le projet.
- Si l'auteur te demande de « modifier » ou « corriger » le texte, c'est toujours sous forme de propositions. Explique-le-lui en une phrase si besoin.

## Reconnaître le projet

Le projet est le dossier qui contient des fichiers `NN-titre.md` (le numéro est le rang du chapitre) et un dossier `resources/`. Si l'auteur ne t'a pas dit lequel, demande-lui ou prends le dossier de travail s'il correspond. Si tu ne trouves pas de projet, dis-le et arrête-toi.

Dans un chapitre : `# Chapitre N – Titre` puis des scènes `## -N- Titre` (le numéro des scènes est continu dans tout le roman) ; une ligne `* * *` entre deux scènes est un astérisme. Le texte est du Markdown simple : `*italique*`, `**gras**`. Détails dans [FORMATS.md](FORMATS.md).

## Déroulement

Fais ces étapes dans l'ordre. Décide d'abord de ce que tu vas relire (une scène, un chapitre, tout le roman) d'après la demande de l'auteur.

1. **Pose le verrou** : écris `resources/ai/lock.yaml` (modèle dans FORMATS.md). Il dit à PersonalVision de rendre le texte non modifiable pendant que tu travailles. Choisis un identifiant de session de 4 caractères (par exemple `a1f3`), la tâche en une phrase, et une expiration à **10 minutes** d'ici. Obtiens l'heure réelle avec `date -Iseconds` (bash) ou `Get-Date -Format o` (PowerShell) : ne la devine pas.
2. **Attends l'accusé de réception**, jusqu'à 10 secondes : regarde `resources/ai/lock-ack.yaml` toutes les secondes.
   - S'il existe avec ta session et `state: locked` : continue.
   - Avec `state: revoked` : l'auteur a repris la main. **Arrête-toi**, supprime ton verrou, dis-le-lui.
   - Absent après 10 secondes : l'application est fermée, personne ne peut modifier le texte. Continue.
3. **Lis** les chapitres concernés et prépare tes propositions (voir « Écrire une proposition »). Si ce travail est long, **prolonge le verrou** (réécris `lock.yaml` avec une nouvelle expiration à +10 minutes) avant de dépasser les 8 minutes.
4. **Avant de déposer**, relis `lock-ack.yaml` : s'il dit `revoked`, arrête-toi sans rien déposer. Vérifie aussi que chaque passage `before` existe toujours à l'identique dans le chapitre (le texte a pu changer).
5. **Dépose le lot** : un seul fichier dans `resources/ai/proposals/`, nommé `AAAA-MM-JJ-HHMM-<session>.yaml`. Écris-le d'abord sous un nom caché `.NOM.yaml.tmp` dans le même dossier, **puis renomme-le** (`mv` ou `Move-Item`) : PersonalVision ne doit jamais voir un fichier à moitié écrit.
6. **Lève le verrou** : supprime `resources/ai/lock.yaml`. Fais-le **toujours**, même si quelque chose a échoué ou si tu n'as rien à proposer.
7. **Rends compte** à l'auteur en français : combien de modifications, de quoi il s'agit en gros, et rappelle qu'elles l'attendent dans l'onglet *Modifications* de PersonalVision, qu'il peut valider ou refuser une à une. Ne dis jamais que tu as modifié son texte.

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

- Aucune écriture hors de `resources/ai/`. Pas de commande qui modifie, déplace ou supprime des chapitres.
- Pas de verrou laissé en place : si tu t'arrêtes, supprime `lock.yaml`.
- Pas de lecture de tout le roman si la demande ne porte que sur un chapitre ou une scène.
- Pas de contenu du roman recopié ailleurs que dans les propositions (ni en dehors du projet, ni sur internet).
- Si une demande dépasse ce cadre (créer des scènes, restructurer, traduire tout le livre), explique ce que tu peux faire sous forme de propositions, ou donne tes conseils dans ta réponse sans toucher aux fichiers.
