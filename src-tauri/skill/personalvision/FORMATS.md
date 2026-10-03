# Formats des fichiers d'échange

Tout se passe dans `resources/ai/` du projet. Chaque fichier a **un seul auteur**.

```
resources/ai/
  lock.yaml          écrit par toi (Claude) : « je travaille sur le texte »
  lock-ack.yaml      écrit par PersonalVision : « bien reçu » ou « l'auteur reprend la main »
  proposals/
    2026-10-03-1402-a1f3.yaml    un lot de propositions (écrit une fois par toi)
  decisions.yaml     écrit par PersonalVision : ce que l'auteur a validé ou refusé (ne le touche pas)
  archive/           lots entièrement traités (ne le touche pas)
```

Crée les dossiers qui manquent. Toute écriture se fait en deux temps : fichier caché `.NOM.tmp` dans le même dossier, puis renommage.

## lock.yaml

```yaml
version: 1
session: a1f3                        # 4 caractères, choisis par toi
by: Claude
task: Relecture du chapitre 2        # affiché à l'auteur dans un bandeau
started: 2026-10-03T14:02:11+02:00
expires: 2026-10-03T14:12:11+02:00   # dans 10 minutes ; à repousser si tu en as encore pour longtemps
```

Les dates sont au format ISO 8601 avec le fuseau (`date -Iseconds`, `Get-Date -Format o`). Un verrou dont `expires` est passé est ignoré par PersonalVision.

## lock-ack.yaml (à lire seulement)

```yaml
session: a1f3
state: locked      # ou « revoked » : l'auteur a repris la main, arrête-toi
at: 2026-10-03T14:02:12+02:00
```

Regarde-le pour ta session. Un `lock-ack.yaml` d'une autre session n'est pas pour toi.

## proposals/AAAA-MM-JJ-HHMM-<session>.yaml

```yaml
version: 1
session: a1f3
by: Claude
created: 2026-10-03T14:05:40+02:00
request: "Relis le chapitre 2 et allège le style"
changes:
  - id: c1
    file: 02-la-traversee.md
    scene: "-4- La tempête"
    around_before: "sous la coque, comme "
    before: "une bête qui se réveille"
    after: "une bête qu’on tire du sommeil"
    around_after: ", et il serra"
    why: "Évite « se réveille », déjà utilisé plus haut."
  - id: c2                              # suppression : after vide
    file: 02-la-traversee.md
    scene: "-4- La tempête"
    around_before: "Les vagues montaient "
    before: "déjà "
    after: ""
    around_after: "plus haut"
    why: "« déjà » alourdit la phrase."
  - id: c3                              # ajout : before vide
    file: 02-la-traversee.md
    scene: "-4- La tempête"
    around_before: "dans la pénombre"
    before: ""
    after: ", le souffle court"
    around_after: ", puis il regarda"
    why: "Rappelle la fatigue physique."
```

Règles de validation (un lot qui en viole une est refusé en entier par PersonalVision) :

- `id` : lettres, chiffres, `-` et `_`, unique dans le lot.
- `file` : un nom de chapitre `.md`, sans dossier. PersonalVision le retrouve même si son numéro a changé.
- `scene` : non vide. La scène est reconnue par son titre, et par son numéro quand deux scènes ont le même titre.
- `before` et `after` différents. Un ajout (`before` vide) a besoin d'`around_before` ou d'`around_after`.
- Aucun champ ne contient de ligne vide (une proposition reste dans un seul paragraphe). Chaque champ fait au plus 2000 caractères.
- `around_before`, `before` et `around_after` sont le texte tel qu'on le lit (les `*` éventuels sont ignorés pour retrouver l'endroit) ; pour que la proposition soit prise en compte, leur enchaînement doit se trouver **exactement une fois** dans la scène, sinon elle est marquée obsolète.
- Au plus 500 modifications par lot.

## Le brouillon (pour la commande `propose`)

Le même format que le lot, mais seulement `request` et `changes` ; la commande ajoute la version, la session, la date et le nom du fichier.

```yaml
request: "Relis le chapitre 2 et allège le style"
changes:
  - id: c1
    file: 02-la-traversee.md
    scene: "-4- La tempête"
    around_before: "sous la coque, comme "
    before: "une bête qui se réveille"
    after: "une bête qu’on tire du sommeil"
    around_after: ", et il serra"
    why: "Évite « se réveille », déjà utilisé plus haut."
```

## Le texte du projet

```markdown
# Chapitre 2 – La traversée

## -4- La tempête

Le vent tourna avant midi. Aldric sentit la mer changer sous la coque…

* * *

## -5- Le naufragé

À l'aube, on repêcha un homme…
```

Un chapitre par fichier, `NN-titre-du-chapitre.md` ; une ligne `* * *` est un astérisme (pas une scène). `resources/` contient les réglages du projet (`project.yaml`, `styles.yaml`), `little-darlings/` (textes coupés) et `ai/`. Ne les modifie pas.
