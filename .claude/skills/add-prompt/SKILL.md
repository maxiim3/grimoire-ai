---
name: add-prompt
description: Guide pas à pas pour ajouter ou modifier un Prompt dans le catalogue Grimoire (frontmatter YAML, config.json, Fields {{name}}, validation Vitest et lint). Demande toujours confirmation avant commit ou push.
---

# Ajouter ou modifier un Prompt Grimoire

## Étapes

1. **Consulter les sources de vérité** :
   - Lire `assets/prompts/config.json` pour les **Categories** et **Tags** autorisés.
   - Lire `assets/prompts/_template.md` et `GLOSSARY.md`.
   - Vérifier que le **Keyword** proposé (ex. `::mon-prompt`) n'existe pas déjà dans `assets/prompts/*.md` (unicité insensible à la casse).

2. **Créer ou éditer le fichier Markdown** dans `assets/prompts/<id>.md` :
   - Nom de fichier en `kebab-case` sans préfixe `_`.
   - Frontmatter YAML requis : `keyword`, `title`, `category`, `usageNote` ; `tags` optionnel (uniquement parmi `essentiel`, `sans-modif`, `session-neuve`).
   - Corps Markdown en français, non vide.
   - Utiliser `{{name}}` (motif `[a-z][a-z0-9_-]*`) pour chaque **Field** à saisir avant collage ; ne jamais utiliser `{cursor}`.

3. **Valider localement** :
   ```bash
   npm test
   npm run lint
   npm run typecheck
   npm run build
   ```
   Corriger toute erreur de validation avant de poursuivre.

4. **Proposer le diff et demander confirmation** :
   - Afficher le résumé des changements (`git status` et `git diff`) ainsi qu'un message de commit au format Conventional Commits (ex. `feat(prompts): ajouter le prompt ::<keyword>`).
   - **Ne jamais exécuter `git commit` ni `git push` sans confirmation explicite de l'utilisateur.**
