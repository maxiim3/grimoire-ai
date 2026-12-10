---
title: "Diagnostic d'un bug intermittent"
category: "debug"
usageNote: "Bug qui n'apparaît pas à tous les coups."
tags: []
contextTags:
  - "flaky"
  - "race-condition"
  - "async"
  - "heisenbug"
  - "aleatoire"
  - "concurrence"
---
Ne corrige rien et ne devine pas. Ajoute uniquement de la journalisation ciblée aux frontières des modules concernés (entrées et sorties), sans changer la logique et sans exposer de données sensibles, pour identifier la couche où ça casse. Dis-moi quoi exécuter et quoi regarder dans la sortie.
