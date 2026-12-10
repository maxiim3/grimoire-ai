---
title: "Code review contre la spec"
category: "relecture"
usageNote: "Après une implémentation, idéalement dans une session neuve."
tags:
  - "sans-modif"
  - "session-neuve"
contextTags:
  - "code-review"
  - "pr"
  - "spec"
  - "conformite"
  - "qualite"
  - "audit"
---
Utilise un sous-agent qui n'a pas vu l'écriture du code pour relire ce diff contre SPEC.md (ou le plan) : chaque exigence est-elle implémentée, et chaque cas limite listé a-t-il un test ? Ne signale que les problèmes de correction, de sécurité et de gestion d'erreurs, avec fichier:ligne et gravité (critique / haute / moyenne / basse). Ignore le style.
