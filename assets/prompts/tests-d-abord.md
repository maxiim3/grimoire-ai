---
title: "Tests d'abord"
category: "tests"
usageNote: "Implémente en TDD (red-green-refactor par tranches verticales) quand le comportement attendu est clair et testable."
tags:
  - "skill"
contextTags:
  - "tdd"
  - "red-green-refactor"
  - "vertical-slice"
  - "tracer-bullet"
  - "test-unitaire"
  - "integration"
  - "no-mocks"
  - "spec"
  - "qualite"
---

Procède en **red-green-refactor** par tranches verticales (_vertical slices_) pour le comportement attendu : {{comportement_attendu}}.

- Écris un premier test comportemental à la frontière publique (évite les mocks inutiles et ne couple pas le test aux détails internes).
- Lance-le et montre qu'il échoue pour la bonne raison, puis implémente le minimum pour le faire passer.
- Répète tranche par tranche sans modifier un test qui échoue : si un test te semble faux, arrête-toi et signale-le.
