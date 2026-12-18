---
title: "Audit et nettoyage de diff"
category: "relecture"
usageNote: "Passer du « make it work » au « make it great » avant de merger une feature, branche, PR/MR ou worktree."
tags:
  - "sans-modif"
  - "skill"
contextTags:
  - "diff-review"
  - "diff-cleanup"
  - "make-it-great"
  - "nettoyage"
  - "diff"
  - "pr"
  - "mr"
  - "branche"
  - "worktree"
  - "audit"
  - "code-smell"
  - "maintenabilite"
  - "tests"
  - "jsdoc"
  - "elagage"
---

Audite le diff complet de cette feature (branche, PR/MR ou worktree) par rapport à sa branche de base avec l'exigence d'un ingénieur senior/architecte : passer du **make it work** au **make it great**, en repérant tout ce qui est redondant, bruyant ou perfectible dans le **code**, les **tests** et la **documentation**.

### Invariants non négociables

- **Zéro descoping** : préserve intégralement le comportement fonctionnel, les specs et les requirements.
- **Qualité intacte ou renforcée** : ne sacrifie jamais les bonnes pratiques, l'accessibilité (a11y), les performances ni la sécurité.
- **Zéro risque** : n'introduis aucun effet de bord et ne propose rien d'incertain.
- **Pas de refactoring gratuit** : ne réécris pas ce qui fonctionne bien ; cible uniquement ce qui élague le superflu ou élève nettement la clarté dans le périmètre du diff, sans toucher au code hors sujet.

### Axes d'audit

- **Élagage & bruit (code)** : logique redondante, code mort ou inatteignable, code smells, abstractions ou indirections prématurées, wrappers/helpers à usage unique sans gain de clarté, vérifications dupliquées, changements cosmétiques hors sujet.
- **Lisibilité & pérennité (humains + agents)** : code auto-documenté (nommage métier précis, intentions évidentes), JSDoc/docstrings uniquement là où c'est pertinent (contrats publics, invariants, _pourquoi_ non évident — zéro paraphrase), facilité de reprise et d'évolution (ADR ou doc à jour si une décision structurante a été prise).
- **Tests** : cas doublons, assertions redondantes ou couplées à l'implémentation plutôt qu'au comportement, fixtures ou mocks surdimensionnés, tests de cas impossibles — sans affaiblir la couverture des specs ni des cas limites.
- **Revue & PR/MR** : diff facile à relire (bruit retiré, périmètre propre), PR/MR clairement documentée (contexte, choix clés, risques, validation).

### Format attendu

Ne modifie aucun fichier avant ma validation. Pour chaque proposition, indique :

1. `fichier:ligne` (ou section doc/PR)
2. **Action** (`supprimer`, `réduire` ou `clarifier`) et pourquoi c'est redondant, bruyant ou sous-optimal
3. **Preuve d'innocuité** : pourquoi cela préserve le fonctionnel, les specs, l'a11y, les perfs et la couverture utile

Classe les propositions des plus sûres aux plus discutables, et indique clairement s'il n'y a rien à retoucher.
