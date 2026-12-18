---
title: "Règle sans exception → hook"
category: "automatisation"
usageNote: "Quand une règle de CLAUDE.md est « presque toujours » respectée et que presque ne suffit pas."
tags:
  - "skill"
contextTags:
  - "hooks"
  - "pre-commit"
  - "guardrail"
  - "enforcement"
  - "automatique"
  - "lint"
---

Écris un hook qui {{regle_a_bloquer}}. Il doit bloquer l'action (code de sortie 2) avec un message clair sur stderr. Montre-moi la configuration ajoutée dans .claude/settings.json et prouve qu'il fonctionne en tentant l'action interdite.
