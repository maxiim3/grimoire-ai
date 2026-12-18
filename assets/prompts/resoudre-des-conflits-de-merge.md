---
title: "Résoudre des conflits de merge"
category: "relecture"
usageNote: "Quand un merge Git produit des conflits et qu'il faut préserver l'intention des deux branches."
tags:
  - "skill"
contextTags:
  - "merge-conflict"
  - "git-merge"
  - "conflits"
  - "ours-theirs"
  - "3-way-diff"
  - "rebase"
  - "lockfile"
  - "git"
---

Résous les conflits Git en cours sans jamais lancer `--abort` ni choisir `--ours` ou `--theirs` par défaut.

Pour chaque fichier en conflit (`git status`) :

- **Comprends l'intention** : lis l'historique récent (`git log`) et le diff des deux côtés (`ours` vs `theirs`) avant d'éditer.
- **Combine sans perte** : préserve les deux intentions si elles sont compatibles ; ne supprime rien silencieusement.
- **Stoppe si contradiction** : en cas de conflit métier ou d'architecture réel, expose les deux options et demande mon arbitrage.
- **Fichiers générés & lockfiles** : ne fusionne jamais leurs marqueurs à la main, régénère-les proprement.

Avant de conclure : vérifie zéro marqueur résiduel (`git diff --check`), lance les vérifications du dépôt (typecheck, lint, tests) et résume chaque arbitrage effectué.
