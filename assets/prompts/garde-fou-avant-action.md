---
title: "Garde-fou avant action"
category: "implementation"
usageNote: "Quand la tâche touche à quelque chose de partagé ou d'irréversible."
tags: []
contextTags:
  - "securite"
  - "irreversible"
  - "production"
  - "base-de-donnees"
  - "confirmation"
  - "risque"
  - "dry-run"
  - "guardrail"
---

Ne pousse rien et ne lance aucune commande qui modifie un état partagé (push, déploiement, migration, envoi de message) avant que j'aie relu. Prépare tout en mode **dry-run**, puis arrête-toi et montre-moi ce qui est prêt.
