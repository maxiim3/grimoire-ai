---
title: "Rétro de session"
category: "contexte"
usageNote: "Fait une rétrospective d'environnement agent (règles, skills, hooks) quand une session a dérapé."
tags:
  - "skill"
contextTags:
  - "retro"
  - "retrospective"
  - "post-mortem"
  - "derapage"
  - "agent-ops"
  - "amelioration"
  - "apprentissage"
  - "process"
---

Cette session n'a pas donné le résultat attendu. Fais une **rétro** orientée environnement agent :

- Résume en 5 lignes max ce qui a dérapé et à quel moment.
- Audite trois leviers : **vérifications mécaniques** manquantes (test, lint, hook), **contexte** flou ou manquant, et **économie d'outils** (appels inutiles ou boucles).
- Propose UNE action concrète et courte (règle `CLAUDE.md` ou garde-fou automatique), seulement si elle ne peut pas être déduite du code.
