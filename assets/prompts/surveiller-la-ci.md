---
title: "Surveiller la CI"
category: "automatisation"
usageNote: "Branche poussée dont tu attends la CI."
tags: []
contextTags:
  - "ci"
  - "github-actions"
  - "pipeline"
  - "build"
  - "checks"
  - "pr"
---
/loop 15m vérifie la CI sur cette branche ; si elle est rouge, récupère le log du job en échec, corrige et pousse
