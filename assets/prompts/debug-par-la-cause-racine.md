---
title: "Debug par la cause racine"
category: "debug"
usageNote: "Diagnostique la cause racine (root cause) par hypothèses et preuves sur un bug reproductible ou une stack trace."
tags:
  - "essentiel"
  - "skill"
contextTags:
  - "bug"
  - "root-cause"
  - "debugging"
  - "repro"
  - "stack-trace"
  - "incident"
  - "diagnostic"
  - "correctif"
---

Pas de correctif avant d'avoir prouvé la **root cause**. Travaille en boucle **hypothèse → mesure/preuve → vérification** :

1. Reproduis le problème de façon déterministe, idéalement avec un test qui échoue.
2. Liste 2 à 4 hypothèses classées par probabilité, avec pour chacune la preuve pour et contre.
3. Teste-les une par une (une seule variable à la fois) en collectant une mesure ou trace observable.
4. Expose la cause racine confirmée (`fichier:ligne`, sortie exacte), applique le correctif minimal, puis vérifie la disparition du symptôme.

Sépare clairement ce qui est vérifié de ce qui est supposé.
