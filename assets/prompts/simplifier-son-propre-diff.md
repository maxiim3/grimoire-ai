---
title: "Simplifier son propre diff"
category: "relecture"
usageNote: "Relit et simplifie son propre diff (code mort, abstractions inutiles) avant la revue humaine."
tags:
  - "skill"
contextTags:
  - "self-review"
  - "nettoyage"
  - "diff"
  - "lisibilite"
  - "pr"
  - "simplification"
---

Relis ton diff avant que je le lise : qu'est-ce qui peut être supprimé sans changer le comportement (abstraction prématurée, code mort, tests de cas impossibles, commentaires qui paraphrasent) ? Supprime-le, relance les tests et montre la sortie.
