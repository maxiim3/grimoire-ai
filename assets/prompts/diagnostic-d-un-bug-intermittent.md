---
title: "Diagnostic d'un bug intermittent"
category: "debug"
usageNote: "Instrumente avec des logs ciblés pour diagnostiquer un bug intermittent ou flaky sans deviner."
tags:
  - "skill"
contextTags:
  - "flaky"
  - "race-condition"
  - "async"
  - "heisenbug"
  - "aleatoire"
  - "concurrence"
---

Ne corrige rien et ne devine pas. Ajoute uniquement de la journalisation ciblée aux frontières des modules concernés (entrées et sorties), sans changer la logique et sans exposer de données sensibles, pour identifier la couche où ça casse. Dis-moi quoi exécuter et quoi regarder dans la sortie.
