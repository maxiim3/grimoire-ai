---
name: update-grimoire
description: Mettre à jour le dépôt local Grimoire, installer les dépendances, vérifier le build et recharger l'extension dans Raycast. Demande toujours confirmation avant toute opération Git destructive, commit ou push.
---

# Mettre à jour l'extension Grimoire

## Étapes

1. **Vérifier l'état du dépôt** :
   ```bash
   git status
   ```
   - Si des modifications locales non commitées existent, en informer l'utilisateur et demander comment procéder avant de toucher à la branche.

2. **Récupérer les dernières mises à jour** :
   ```bash
   git pull --ff-only
   ```
   - Si `--ff-only` échoue (branches divergentes), ne pas faire de `rebase` ni de `reset` : expliquer la situation et demander confirmation avant de fusionner (`git merge`).

3. **Vérifier les prérequis et installer les dépendances** :
   - Vérifier `node -v` (`>= 22.22.2`) et `pnpm -v`.
   - Exécuter `pnpm install`.

4. **Vérifier la santé du dépôt** :
   ```bash
   pnpm test && pnpm lint && pnpm typecheck && pnpm build
   ```

5. **Recharger dans Raycast** :
   - Lancer `pnpm dev` (`ray develop`) pour recharger l'extension dans Raycast, puis indiquer à l'utilisateur qu'il peut arrêter le serveur avec `Ctrl+C` une fois l'extension mise à jour.

6. **Règle de sécurité Git** :
   - **Ne jamais exécuter `git commit` ni `git push` sans confirmation explicite de l'utilisateur.**
