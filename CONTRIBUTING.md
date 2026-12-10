# Contribuer à Grimoire

Merci de contribuer à **Grimoire** ! Ce guide explique comment ajouter ou modifier un **Prompt**, valider localement vos changements et proposer une Pull Request propre.

Avant de commencer, consultez [GLOSSARY.md](GLOSSARY.md) pour utiliser le vocabulaire canonique du projet (**Prompt**, **Category**, **Tag**, **Field**, **Keyword**, **Usage note**).

## Structure du catalogue

Le catalogue embarqué se trouve dans `assets/prompts/` (voir [ADR-0003](docs/adr/0003-stockage-markdown-et-config-json.md)) :

- `assets/prompts/config.json` — source de vérité des **Categories** et **Tags** autorisés.
- `assets/prompts/_template.md` — fichier modèle de **Prompt** (les fichiers préfixés par `_` sont ignorés par le chargeur).
- `assets/prompts/<id>.md` — un fichier Markdown par **Prompt** ; le nom du fichier sans `.md` définit l'identifiant immuable du **Prompt** (en `kebab-case`, ex. `mon-prompt.md` -> `mon-prompt`).

## Ajouter ou modifier un Prompt

1. Copiez `assets/prompts/_template.md` vers `assets/prompts/<id>.md`.
2. Remplissez le frontmatter YAML et le corps Markdown :

```markdown
---
keyword: "::exemple"
title: "Titre court et explicite du prompt"
category: "cadrage"
usageNote: "Une ligne expliquant quand utiliser ce prompt."
tags:
  - "essentiel"
  - "sans-modif"
---
Analyse {{sujet}} sans modifier aucun fichier et liste les points d'attention.
```

### Champs du frontmatter YAML

| Champ | Requis | Règles |
| --- | --- | --- |
| `keyword` | Oui | Chaîne non vide, unique sur tout le catalogue (insensible à la casse), convention `::mot-cle`. |
| `title` | Oui | Titre court et explicite en français. |
| `category` | Oui | Un `id` de **Category** présent dans `assets/prompts/config.json`. |
| `usageNote` | Oui | Une ligne claire indiquant quand utiliser ce **Prompt**. |
| `tags` | Non | Liste YAML d'`id` de **Tags** issus de l'ensemble fermé défini dans `assets/prompts/config.json`. |

Le corps du fichier Markdown (après `---`) ne peut pas être vide.

### Categories autorisées

Définies dans `assets/prompts/config.json` :

| `id` | Libellé |
| --- | --- |
| `lecture` | Lire et valider |
| `cadrage` | Comprendre et cadrer |
| `planification` | Planifier et décider |
| `investigation` | Investiguer |
| `construction` | Construire |
| `relecture` | Relire |
| `contexte` | Garder le fil |
| `automatisation` | Automatiser |

### Tags autorisés (ensemble fermé)

Définis dans `assets/prompts/config.json` :

| `id` | Libellé | Usage |
| --- | --- | --- |
| `essentiel` | Essentiel | Habitude clé / **Prompt** de référence |
| `sans-modif` | Sans modif | L'agent ne doit modifier aucun fichier |
| `session-neuve` | Session neuve | Pensé pour démarrer une session vierge |

## Syntaxe des Fields nommés (`{{name}}`)

Si un **Prompt** nécessite des informations fournies par l'utilisateur avant collage, utilisez la syntaxe `{{name}}` (voir [ADR-0002](docs/adr/0002-champs-nommes.md)) :

- Le nom `name` doit respecter le motif `[a-z][a-z0-9_-]*` (lettre minuscule ASCII suivie de lettres minuscules, chiffres, `_` ou `-`, ex. `{{sujet}}`, `{{nom_fichier}}`, `{{stack-trace}}`).
- Tous les **Fields** d'un **Prompt** sont obligatoires dans le formulaire Raycast.
- Si le même `{{name}}` apparaît plusieurs fois dans le texte, il n'est demandé qu'une seule fois (dans l'ordre de première apparition) et toutes ses occurrences sont remplacées.
- Les séquences `{{...}}` placées dans du code en ligne (`` `{{exemple}}` ``) ou des blocs de code clôturés (`` ``` `` / `~~~`) sont ignorées par le moteur de rendu.
- N'utilisez jamais `{cursor}` (non expansé par Raycast dans les extensions).

## Validation locale

Avant de commiter ou d'ouvrir une Pull Request, exécutez toutes les vérifications (identiques à la CI GitHub Actions) :

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

La suite `npm test` (Vitest) valide automatiquement l'intégralité du catalogue embarqué (`assets/prompts/` + `config.json`) : frontmatter complet, unicité des **Keywords**, validité des **Categories** et **Tags**, non-vacuité des **Usage notes** et du contenu.

## Commits et releases

Ce dépôt utilise les [Conventional Commits](https://www.conventionalcommits.org/) et automatise le versionnement ainsi que le `CHANGELOG.md` sur `main` via `release-please`.

Exemples de messages de commit :

- `feat(prompts): ajouter le prompt ::mon-prompt`
- `fix(prompts): corriger la usageNote de ::debug`
- `docs: clarifier la syntaxe des Fields dans CONTRIBUTING`
- `chore: mettre à jour les dépendances`

## Skills locaux pour agents IA

Si vous utilisez un agent IA dans ce dépôt, deux skills projet sont disponibles dans `.agents/skills/` :

- `.agents/skills/add-prompt/SKILL.md` — guider la création ou la modification d'un **Prompt** conforme au catalogue et aux tests.
- `.agents/skills/update-grimoire/SKILL.md` — mettre à jour le dépôt local et recharger l'extension dans Raycast.

Les deux skills demandent systématiquement votre confirmation explicite avant tout `git commit` ou `git push`.
