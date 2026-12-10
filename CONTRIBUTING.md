# Contribuer à Grimoire

Merci de contribuer à **Grimoire** ! Ce guide explique comment ajouter ou modifier un **Prompt**, valider localement vos changements et proposer une Pull Request propre.

Avant de commencer, consultez [GLOSSARY.md](GLOSSARY.md) pour utiliser le vocabulaire canonique du projet (**Prompt**, **Category**, **Tag**, **Context tag**, **Field**, **Usage note**).

## Structure du catalogue

Le catalogue embarqué se trouve dans `assets/prompts/` (voir [ADR-0003](docs/adr/0003-stockage-markdown-et-config-json.md)) :

- `assets/prompts/config.json` — source de vérité des **Categories** (phases SDLC) et **Tags** autorisés.
- `assets/prompts/_template.md` — fichier modèle de **Prompt** (les fichiers préfixés par `_` sont ignorés par le chargeur).
- `assets/prompts/<id>.md` — un fichier Markdown par **Prompt** ; le nom du fichier sans `.md` définit l'identifiant immuable du **Prompt** (en `kebab-case`, ex. `mon-prompt.md` -> `mon-prompt`).

## Ajouter ou modifier un Prompt

1. Copiez `assets/prompts/_template.md` vers `assets/prompts/<id>.md`.
2. Remplissez le frontmatter YAML et le corps Markdown :

```markdown
---
title: "Titre court et explicite du prompt"
category: "cadrage"
usageNote: "Une ligne expliquant quand utiliser ce prompt."
tags:
  - "essentiel"
  - "sans-modif"
contextTags:
  - "cadrage"
  - "spec"
  - "clarification"
---

Analyse {{sujet}} sans modifier aucun fichier et liste les points d'attention.
```

### Champs du frontmatter YAML

| Champ         | Requis              | Règles                                                                                                        |
| ------------- | ------------------- | ------------------------------------------------------------------------------------------------------------- |
| `title`       | Oui                 | Titre court et explicite en français.                                                                         |
| `category`    | Oui                 | Un `id` de **Category** (phase SDLC) présent dans `assets/prompts/config.json`.                               |
| `usageNote`   | Oui                 | Une ligne claire indiquant quand utiliser ce **Prompt**.                                                      |
| `tags`        | Non                 | Liste YAML d'`id` de **Tags** issus de l'ensemble fermé défini dans `assets/prompts/config.json`.             |
| `contextTags` | Recommandé (min. 3) | Liste YAML ouverte de **Context tags** (mots-clés métier/synonymes FR/EN) alimentant la recherche sémantique. |

Le corps du fichier Markdown (après `---`) ne peut pas être vide.

### Categories et Tags autorisés

La liste canonique des **Categories** (phases SDLC ordonnées) et des **Tags** (ensemble fermé) est définie dans une seule source de vérité : [`assets/prompts/config.json`](assets/prompts/config.json). Consultez-le directement avant de créer ou modifier un **Prompt**.

## Syntaxe des Fields nommés (`{{name}}`)

Si un **Prompt** nécessite des informations fournies par l'utilisateur avant collage, utilisez la syntaxe `{{name}}` (voir [ADR-0002](docs/adr/0002-champs-nommes.md)) :

- Le nom `name` doit respecter le motif `[a-z][a-z0-9_-]*` (lettre minuscule ASCII suivie de lettres minuscules, chiffres, `_` ou `-`, ex. `{{sujet}}`, `{{nom_fichier}}`, `{{stack-trace}}`).
- Tous les **Fields** d'un **Prompt** sont obligatoires dans le formulaire Raycast.
- Si le même `{{name}}` apparaît plusieurs fois dans le texte, il n'est demandé qu'une seule fois (dans l'ordre de première apparition) et toutes ses occurrences sont remplacées.
- Les séquences `{{...}}` placées dans du code en ligne (`` `{{exemple}}` ``) ou des blocs de code clôturés (` ``` ` / `~~~`) sont ignorées par le moteur de rendu.
- N'utilisez jamais `{cursor}` (non expansé par Raycast dans les extensions).

## Validation locale

Avant de commiter ou d'ouvrir une Pull Request, exécutez toutes les vérifications avec **`pnpm`** (identiques à la CI GitHub Actions) :

```bash
pnpm test
pnpm lint
pnpm typecheck
pnpm build
```

La suite `pnpm test` (Vitest) valide automatiquement l'intégralité du catalogue embarqué (`assets/prompts/` + `config.json`) : frontmatter complet, validité des **Categories**, **Tags** et **Context tags**, non-vacuité des **Usage notes** et du contenu.

## Commits et releases

Ce dépôt utilise les [Conventional Commits](https://www.conventionalcommits.org/) et automatise le versionnement ainsi que le `CHANGELOG.md` sur `main` via `release-please`.

Exemples de messages de commit :

- `feat(prompts): ajouter le prompt mon-prompt`
- `fix(prompts): corriger la usageNote de debug-par-la-cause-racine`
- `docs: clarifier la syntaxe des Fields dans CONTRIBUTING`
- `chore: mettre à jour les dépendances`

## Skills locaux pour agents IA

Si vous utilisez un agent IA dans ce dépôt, deux skills projet sont disponibles dans `.agents/skills/` :

- `.agents/skills/add-prompt/SKILL.md` — guider la création ou la modification d'un **Prompt** conforme au catalogue et aux tests.
- `.agents/skills/update-grimoire/SKILL.md` — mettre à jour le dépôt local et recharger l'extension dans Raycast.

Les deux skills demandent systématiquement votre confirmation explicite avant tout `git commit` ou `git push`.
