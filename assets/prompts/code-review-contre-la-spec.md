---
title: "Code review contre la spec"
category: "relecture"
usageNote: "Relit un diff contre la spec et les standards (code review) après une implémentation, idéalement en session neuve."
tags:
  - "sans-modif"
  - "session-neuve"
  - "skill"
contextTags:
  - "code-review"
  - "pr"
  - "spec"
  - "subagent"
  - "spawn"
  - "standards"
  - "conformite"
  - "qualite"
  - "audit"
---

**Spawn** un **subagent** neuf (qui n'a pas vu l'écriture du code) pour relire ce diff selon un double axe :

- **Conformité à la spec** : chaque exigence de `SPEC.md` (ou du plan) est-elle implémentée, et chaque cas limite listé a-t-il un test ?
- **Standards du dépôt** : respect des conventions, de l'architecture, de la sécurité et de la gestion d'erreurs.

Ne signale que les vrais problèmes avec `fichier:ligne` et gravité (`critique` / `haute` / `moyenne` / `basse`). Ignore le style mineur.
