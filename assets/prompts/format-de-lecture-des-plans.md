---
title: "Format de lecture des plans"
category: "lecture"
usageNote: "À ajouter à toute demande de plan, d'architecture ou d'investigation."
tags:
  - "essentiel"
contextTags:
  - "lisibilite"
  - "structuration"
  - "plan"
  - "architecture"
  - "compte-rendu"
  - "synthese"
---
Format attendu pour ce plan / cette investigation :
- Cadrage immédiat : décision attendue de moi en 1 ligne, puis le diff conceptuel par rapport à l'existant en 5 lignes max (responsabilités, source de vérité, flux de données, dépendances), avant tout code ou détail d'implémentation.
- Risques en tête : juste après, les portes à sens unique (contrats, schémas, frontières d'état), les modes d'échec critiques et les questions ouvertes, jamais en fin de document.
- Faits vs hypothèses : sépare strictement les faits vérifiés (références exactes fichier:ligne) des hypothèses, inférences et pistes non confirmées.
- Arbitrage ADR par deltas : pour les choix majeurs, format ADR concis, en omettant les points communs pour n'exposer que les divergences structurantes (couplage, réversibilité, maintenabilité).
- Topologie schématisable : frontières entre modules, sens des flux et effets de bord explicites via un Mermaid C4 minimal (8 nœuds max) ou une liste de flux `A → B : donnée / effet de bord`.
- Validation active : sections d'un écran max, zéro remplissage. Avant toute demande de validation, pose 2 questions ciblées sur un compromis clé ou un cas d'échec pour éprouver ma compréhension.
