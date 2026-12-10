---
title: "Revue de sécurité"
category: "relecture"
usageNote: "Sur tout diff qui touche aux entrées, à l'auth ou aux données."
tags:
  - "sans-modif"
  - "session-neuve"
contextTags:
  - "securite"
  - "owasp"
  - "auth"
  - "injection"
  - "vulnerabilite"
  - "audit"
  - "pr"
---
Relis ce diff uniquement sous l'angle sécurité : entrées non validées, injection, authentification et autorisations, secrets ou données personnelles dans le code ou les logs, dépendances ajoutées. Pour chaque problème : fichier:ligne, scénario d'exploitation concret, gravité, correctif minimal. Ne signale rien de théorique.
