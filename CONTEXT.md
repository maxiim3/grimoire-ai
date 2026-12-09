# CONTEXT — temporaire

> Contexte initial du projet, mis à jour après cadrage `/grilling` (2026-12-09).
> À supprimer une fois le README, CONTRIBUTING et la spec publiés.

## Objectif

Extension Raycast open source (MIT) pour avoir sous la main des **Prompts** éprouvés pour agents IA (Claude Code & co), réutilisable sur plusieurs machines et ouverte aux contributions sur GitHub.

Source du contenu initial : page HTML « Snippets pour agents IA » (50 **Prompts** en 8 **Categories**, avec un **Keyword** par **Prompt** : `::plan`, `::debug`…).
Fichier local : `~/Downloads/Snippets pour agents IA.html`.

## Décisions actées

- **Repo & distribution** ([ADR-0001](docs/adr/0001-distribution-par-repo-github.md)) : GitHub public open source (MIT), installation locale uniquement en v1 (`git clone && npm install && npm run dev`), pas de Raycast Store pour l'instant.
- **Fields nommés** ([ADR-0002](docs/adr/0002-champs-nommes.md)) : `{{name}}` dans les **Prompts** ; formulaire avec champs requis si présents, collage direct sinon.
- **Stockage** ([ADR-0003](docs/adr/0003-stockage-markdown-et-config-json.md)) : 1 fichier `.md` (frontmatter YAML) par **Prompt** dans `assets/` + 1 `config.json` (Categories & Tags) + 1 template d'exemple pour humains et agents IA.
- **Langue v1** : tout en français (UI, catalogue, **Tags** `essentiel`, `sans-modif`, `session-neuve`), `config.json` conçu pour faciliter une i18n ultérieure.
- **Fonctionnalités v1** :
  - Recherche (texte + **Keyword**), filtrage **Category** / **Tag**, aperçu Markdown latéral, favoris, tri par usage (frecency natif Raycast).
  - Formulaire de **Fields** `{{name}}` + coller / copier.
  - Export JSON importable dans les Snippets natifs Raycast.
  - Import initial : les 50 **Prompts** existants uniquement.
- **Hors scope v1** : composition de **Prompts** par modificateurs (non prévue), **Prompts** privés/personnels hors repo (v2), Raycast Store public, i18n EN/FR, enrichissement du catalogue (passe dédiée post-v1, inspirée de Matt Pocock + Archify).

## Exigences techniques & CI

- TypeScript strict, Node ≥ 22.22.2 (CLI Raycast).
- Architecture en couches : `domain/`, `application/`, `infrastructure/`, `ui/`.
- Tests (Vitest) : couture unique sur les cas d'usage applicatifs + vrai dépôt `.md` & `config.json` (fixtures temporaires + validation intégrale du catalogue réel embarqué).
- CI GitHub Actions : `ray lint`, `eslint`, `tsc --noEmit`, Vitest, validation du catalogue, `ray build`.
- Releases : `release-please` (conventional commits).
- Docs & skills : README, CONTRIBUTING, prompt d'installation pour agent, skills de contribution / mise à jour.
- Visualisation UI : wireframe HTML interactif simulant Raycast avant de coder l'UI.
