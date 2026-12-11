---
title: "Prototype jetable"
category: "implementation"
usageNote: "Avant d'implémenter une idée incertaine de logique, d'état ou d'interface."
tags: []
contextTags:
  - "prototype"
  - "spike"
  - "throwaway"
  - "poc"
  - "hypothese"
  - "maquette"
  - "validation"
  - "exploration"
---

Construis un **prototype jetable** (_throwaway spike_) minimal pour valider cette hypothèse avant la vraie implémentation :

- Isole-le proprement pour qu'il soit supprimable en une commande, sans toucher au code de production ni aux tests existants.
- Coupe tout ce qui n'aide pas à trancher la question (données en dur, pas de polissage, pas de gestion d'erreurs complète).
- Termine par ce que le prototype confirme, ce qu'il infirme, et comment le nettoyer.
