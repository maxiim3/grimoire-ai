---
title: "Concevoir des modules profonds"
category: "planification"
usageNote: "Conçoit des modules profonds (deep modules, design-it-twice) avant de coder ou découper une architecture."
tags:
  - "sans-modif"
  - "skill"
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
