---
keyword: "::revue"
title: "Revue critique du diff courant"
category: "relecture"
usageNote: "Avant un commit ou une PR pour repérer bugs, régressions et angles morts."
tags:
  - "sans-modif"
---
Relis le diff git courant sans modifier de fichier.

Signale uniquement les problèmes concrets classés par sévérité (bloquant, important, mineur) :
- Bugs probables, cas limites non gérés et erreurs de typage.
- Régressions de comportement ou manquements aux tests.
- Simplifications évidentes à fort levier.

Ne commente pas le style cosmétique si le linter passe déjà.
