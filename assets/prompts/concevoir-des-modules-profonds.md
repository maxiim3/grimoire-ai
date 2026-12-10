---
title: "Concevoir des modules profonds"
category: "planification"
usageNote: "Quand tu conçois une architecture ou que tu découpes un module avant de coder."
tags:
  - "sans-modif"
contextTags:
  - "deep-module"
  - "design-it-twice"
  - "seams"
  - "architecture"
  - "module-profond"
  - "interface"
  - "couplage"
  - "design"
---

Ne code pas encore. Applique une approche **deep modules** (_design-it-twice_) sur ce sujet :

- Propose 2 designs radicalement différents avant de choisir, en comparant leur profondeur (interface simple qui cache une complexité réelle) et leurs **seams** testables.
- Signale les modules trop plats (_shallow_) ou trop couplés qui fuient leurs détails internes.
- Recommande le design le plus simple à utiliser, à tester aux frontières et à faire évoluer.
