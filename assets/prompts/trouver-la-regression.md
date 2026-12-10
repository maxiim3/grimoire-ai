---
keyword: "::regress"
title: "Trouver la régression"
category: "investigation"
usageNote: "Quand ça marchait avant."
tags: []
---
Ça marchait avant et plus maintenant : {{comportement_casse}}. Trouve le commit qui a introduit la régression (git log sur les fichiers concernés, ou git bisect avec un test de reproduction). Donne le commit, le changement fautif (fichier:ligne) et pourquoi il casse, avant de proposer un correctif.
