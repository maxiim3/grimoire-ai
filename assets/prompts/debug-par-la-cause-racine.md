---
title: "Debug par la cause racine"
category: "debug"
usageNote: "Bug reproductible, ou erreur avec stack trace."
tags:
  - "essentiel"
contextTags:
  - "bug"
  - "root-cause"
  - "stack-trace"
  - "incident"
  - "diagnostic"
  - "correctif"
---
Pas de correctif avant la cause racine.
1. Reproduis le problème, idéalement avec un test qui échoue.
2. Liste 2 à 4 hypothèses classées par probabilité, avec pour chacune la preuve pour et contre.
3. Teste-les une par une, en ne changeant qu'une variable à la fois.
4. Donne la cause confirmée avec sa preuve (fichier:ligne, sortie de commande), puis le correctif minimal.
Sépare clairement ce qui est vérifié de ce qui est supposé.
