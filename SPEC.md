# SPEC — Lancer et piloter la Webapp Grimoire depuis Raycast

## Problem Statement

Aujourd'hui, consulter la webapp locale du catalogue de **Prompts** Grimoire oblige l'utilisateur à ouvrir un terminal, naviguer jusqu'au dépôt local, vérifier si les dépendances sont installées et le site statique généré, lancer manuellement un serveur local, puis garder un terminal ouvert pour savoir si le serveur tourne ou pour l'arrêter. Cette friction casse le réflexe quotidien dans Raycast : l'utilisateur ne peut ni lancer la webapp en un raccourci, ni vérifier d'un coup d'œil si le serveur tourne, ni le rebuild ou le couper depuis l'extension.

## Solution

Ajouter à l'extension Raycast Grimoire une commande dédiée « Lancer la Webapp » (accessible directement dans Raycast et depuis l'action panel de _Catalogue Grimoire_), accompagnée d'un écran intermédiaire clair qui diagnostique l'état local (serveur, chemin du dépôt, dépendances, build statique) et propose les actions contextuelles adaptées : configurer le chemin, installer les dépendances, générer ou reconstruire le site statique, démarrer et ouvrir la webapp dans le navigateur, copier l'URL, redémarrer ou arrêter le serveur.

Le serveur sert le site statique généré via un serveur HTTP Node léger exécuté en processus détaché sur `127.0.0.1`, survivant à la fermeture de Raycast tout en restant traçable et contrôlable (état PID/port persisté et vérifié par sonde réelle). En complément optionnel et non bloquant, un Widget Raycast de statut pourra exposer l'état du serveur et les actions rapides directement dans Raycast Root Search.

## User Stories

1. En tant qu'utilisateur de l'extension Raycast Grimoire, je veux lancer une commande dédiée « Lancer la Webapp » depuis Raycast, afin d'accéder rapidement au contrôle de la webapp locale sans ouvrir de terminal.
2. En tant qu'utilisateur parcourant _Catalogue Grimoire_ dans Raycast, je veux une action dans l'action panel pour ouvrir la vue « Lancer la Webapp », afin de basculer vers la webapp sans quitter mon flux de recherche de **Prompts**.
3. En tant qu'utilisateur ouvrant « Lancer la Webapp », je veux toujours voir un écran intermédiaire affichant l'état réel du serveur (en cours avec son URL/port, ou arrêté), afin de savoir immédiatement si la webapp tourne déjà.
4. En tant qu'utilisateur ouvrant « Lancer la Webapp », je veux voir dans cet écran l'état des prérequis (chemin du dépôt valide ou non, dépendances installées ou manquantes, build statique présent avec sa date ou manquant), afin de comprendre ce qui est prêt ou ce qui manque avant de démarrer.
5. En tant qu'utilisateur lançant la commande pour la première fois sans chemin configuré, je veux que l'action primaire guidée me propose de configurer le chemin du dépôt local, afin de ne pas être bloqué par une erreur opaque.
6. En tant qu'utilisateur configurant le chemin du dépôt, je veux pouvoir sélectionner soit la racine du dépôt local Grimoire, soit directement le sous-dossier de la webapp via un sélecteur de dossier natif dans Raycast, afin de ne pas avoir à deviner quel niveau de dossier choisir.
7. En tant qu'utilisateur sélectionnant un mauvais dossier, je veux recevoir une validation immédiate et explicite m'indiquant que le dossier ne correspond pas à la webapp Grimoire, afin de corriger mon choix tout de suite.
8. En tant qu'utilisateur ayant déjà configuré un chemin, je veux que ce chemin soit mémorisé entre les sessions Raycast et modifiable à tout moment depuis l'écran intermédiaire, afin de pouvoir déplacer mon dépôt local sans casser la commande.
9. En tant qu'utilisateur dont les dépendances de la webapp ne sont pas encore installées, je veux une action guidée pour installer les dépendances (et enchaîner le build statique) directement depuis Raycast, afin de ne jamais avoir à lancer de commande manuelle.
10. En tant qu'utilisateur dont les dépendances sont présentes mais le site statique pas encore généré, je veux une action guidée pour lancer le build statique depuis Raycast, afin de préparer la webapp en un appui sur Entrée.
11. En tant qu'utilisateur qui vient de modifier ou d'ajouter des **Prompts** dans le catalogue, je veux pouvoir déclencher un « Rebuild » du site statique depuis l'écran intermédiaire (même si le serveur tourne déjà), afin de rafraîchir le contenu servi sans redémarrer manuellement un terminal.
12. En tant qu'utilisateur qui veut mettre à jour les dépendances de la webapp, je veux pouvoir lancer une réinstallation des dépendances à la demande depuis l'écran intermédiaire, afin de récupérer les mises à jour après un `git pull`.
13. En tant qu'utilisateur pendant une opération longue (installation des dépendances ou build statique), je veux voir un indicateur de progression animé dans Raycast sans qu'une fenêtre de terminal externe ne s'ouvre, afin de savoir que l'opération est en cours.
14. En tant qu'utilisateur face à un échec d'installation ou de build, je veux voir un message d'erreur clair accompagné des dernières lignes de logs de la commande, afin de diagnostiquer immédiatement le problème.
15. En tant qu'utilisateur dont la webapp est prête et le serveur arrêté, je veux une action primaire « Démarrer et ouvrir dans le navigateur », afin de consulter la webapp en une seule validation clavier.
16. En tant qu'utilisateur voulant lancer le serveur sans ouvrir tout de suite un onglet, je veux une action secondaire « Démarrer en arrière-plan », afin de préparer le serveur discrètement.
17. En tant qu'utilisateur fermant la fenêtre Raycast après avoir démarré la webapp, je veux que le serveur reste actif en arrière-plan, afin de continuer à naviguer dans la webapp dans mon navigateur.
18. En tant qu'utilisateur rouvrant « Lancer la Webapp » alors que le serveur tourne déjà, je veux que l'action primaire soit « Ouvrir dans le navigateur », afin de revenir sur la webapp sans lancer un second serveur en doublon.
19. En tant qu'utilisateur avec un serveur actif, je veux pouvoir copier l'URL locale dans le presse-papiers, afin de l'ouvrir dans un autre navigateur ou profil.
20. En tant qu'utilisateur avec un serveur actif, je veux pouvoir arrêter proprement le serveur depuis l'écran intermédiaire, afin de libérer le port et le processus en un raccourci.
21. En tant qu'utilisateur avec un serveur actif, je veux pouvoir redémarrer le serveur en une action, afin de repartir d'un état propre après un changement de configuration ou de build.
22. En tant qu'utilisateur dont le port local par défaut est déjà occupé par une autre application, je veux que le serveur bascule automatiquement sur le premier port libre et affiche l'URL réellement utilisée, afin de ne pas échouer à cause d'un conflit de port.
23. En tant qu'utilisateur dont le processus serveur a été tué à l'extérieur de Raycast (ou après un redémarrage macOS), je veux que l'extension détecte que l'ancien PID est mort, nettoie automatiquement l'état obsolète et affiche correctement « Arrêté », afin de ne jamais rester bloqué sur un faux état « En cours ».
24. En tant qu'utilisateur naviguant dans la webapp locale, je veux que les routes propres de chaque **Prompt** et la page 404 fonctionnent exactement comme sur le site statique déployé, afin de tester et partager les liens locaux fidèlement.
25. En tant qu'utilisateur soucieux de sécurité locale, je veux que le serveur écoute uniquement sur l'interface de boucle locale (`127.0.0.1`) et refuse toute traversée de répertoire, afin de ne pas exposer de fichiers de ma machine sur le réseau local.
26. En tant qu'utilisateur de l'extension Raycast qui n'utilise pas la webapp, je veux que l'installation racine de l'extension reste inchangée et n'installe aucune dépendance de la webapp (conformément à `ADR-0001`), afin de préserver la légèreté de l'extension.
27. _(Optionnel / non bloquant)_ En tant qu'utilisateur de Raycast v2.16+, je veux pouvoir épingler un Widget de statut dans Raycast Root Search affichant l'état du serveur (`En cours :PORT` / `Arrêté`) avec des actions rapides (Ouvrir, Démarrer / Arrêter, Gérer), afin de surveiller et couper le serveur sans même ouvrir la commande.

## Implementation Decisions

- **Mode statique exclusif en v1** : la webapp est servie uniquement à partir de sa sortie statique générée (pas de serveur de développement Nuxt en arrière-plan). Ce choix réduit drastiquement l'empreinte mémoire (~20 Mo vs ~500 Mo), offre un démarrage quasi instantané une fois le build généré, et donne tout son sens à l'action « Rebuild » de l'écran intermédiaire.
- **Serveur HTTP statique Node natif en processus détaché** : un script serveur HTTP minimal basé sur le module natif `node:http` (zéro dépendance externe au runtime) est embarqué dans les ressources de l'extension et exécuté en processus détaché (`detached` + `unref`) écoutant strictement sur `127.0.0.1`. Il gère :
  - les types MIME complets (`.html`, `.js`, `.css`, `.json`, `.webmanifest` → `application/manifest+json`, `.svg`, `.woff2`, `.png`, `.ico`, `.txt`) ;
  - la résolution des routes : `<path>/index.html` si présent, sinon fallback SPA `200.html` (si présent) pour les routes `/prompts/*` sans extension d'asset (compatibilité catalogue jusqu'à 10k **Prompts** sans prérendre 10k fichiers HTML), **jamais** pour `/_nuxt/*` ni `*.json` / `*.js` / `*.css` absents (vrai `404` afin qu'un Service Worker ne mette jamais du HTML en cache sous une URL d'asset), sinon `404.html` pour les routes inconnues ;
  - la politique de cache HTTP compatible PWA et Rebuild immédiat : `Cache-Control: no-cache` sur `sw.js`, `manifest.webmanifest`, `*.html`, `catalog-index.json` et `catalog-manifest.json`, et `Cache-Control: public, max-age=31536000, immutable` sur `/_nuxt/*` et les buckets content-hashés ;
  - le blocage de toute traversée de chemin hors du dossier statique et l'arrêt propre sur `SIGTERM`.
- **Contrat d'URL partagé avec la webapp (#23 / #24)** : routes `/prompts/<id>`, filtres de recherche en query string (`?q=&category=&tag=`), et **Fields** pré-remplis exclusivement dans le hash (`#f.<name>=...`, jamais en query string afin d'éviter toute fuite dans les logs serveur ou le Service Worker).
- **Persistance et vérification réelle de l'état serveur** : l'état du serveur en cours (PID, port, chemin servi, horodatage de démarrage) est persisté sous forme de fichier JSON dans le répertoire de support persistant de l'extension Raycast. Chaque lecture d'état vérifie à la fois l'existence du processus et une sonde HTTP locale ; tout état orphelin ou mort est nettoyé automatiquement. L'arrêt envoie `SIGTERM` puis bascule sur `SIGKILL` si le processus ne répond pas dans un délai court.
- **Gestion du port** : le serveur tente d'abord un port local par défaut (`4173`) et bascule automatiquement sur le premier port disponible si celui-ci est occupé.
- **Résolution, stockage et validation du chemin du dépôt** : aucun chemin local n'est codé en dur. L'utilisateur choisit le dossier via un formulaire Raycast natif avec sélecteur de dossier, persisté dans le stockage local de l'extension. La résolution accepte indifféremment la racine du dépôt ou le sous-dossier de la webapp et valide mécaniquement la présence du manifeste de la webapp (`grimoire-web`). L'isolation du sous-projet webapp par rapport à l'installation racine (`ADR-0001`) est strictement préservée.
- **UX de l'écran intermédiaire** : la commande « Lancer la Webapp » ouvre systématiquement une vue en liste structurée en deux sections — **État** (serveur, chemin, dépendances, build) et **Actions** (ordonnées contextuellement avec l'action guidée en première position). Les opérations longues (installation des dépendances, génération statique) s'exécutent sans terminal externe, avec retour visuel animé et affichage des dernières lignes de logs en cas d'erreur.
- **Résolution robuste de l'environnement d'exécution (`PATH`)** : comme Raycast exécute Node avec un `PATH` minimal, le contrôleur résout explicitement les binaires `node` et `pnpm` (en inspectant l'exécutable courant et les emplacements standards macOS tels que Homebrew, `mise`, `nvm`, `/usr/local/bin`) avant de lancer les commandes de maintenance ou le serveur détaché.
- **Points d'entrée** : nouvelle commande `view` dans le manifeste de l'extension + action de raccourci dans l'action panel de _Catalogue Grimoire_ permettant d'ouvrir directement cette commande.
- **Widget Raycast (optionnel / non bloquant)** : un Widget de statut dans Root Search est prévu en phase dédiée et conditionné à une montée de version propre de `@raycast/api` (requérant Raycast v2.16+). En cas de régression de build ou de lint liée à cette montée de version, la fonctionnalité principale est livrée sans le Widget.
- **Architecture en couches** : respecter le découpage existant du dépôt — logique pure et machine d'état dans la couche domaine, orchestration et ports abstraits (`PathStore`, `CommandRunner`, contrôleur serveur) dans la couche application, adaptateurs système/Raycast dans la couche infrastructure, et composants de présentation dans la couche UI.
- **ADRs associés** : documenter séparément les deux décisions structurantes (serveur statique détaché et résolution du chemin local) dans le registre d'ADRs du dépôt.

## Testing Decisions

- **Principe de test** : ne tester que le comportement observable externe (entrées, sorties, état du système de fichiers, réponses HTTP réelles, cycle de vie réel du processus serveur), sans coupler les tests aux détails d'implémentation internes ni au rendu JSX Raycast.
- **Couture unique principale** : tester au plus haut niveau sous l'UI Raycast via le gestionnaire d'application (`WebappManager`), branché sur :
  - un **système de fichiers réel** (répertoires temporaires isolés créés et nettoyés par test), couvrant la normalisation racine/sous-dossier, la validation de dossier invalide, la détection des dépendances et du build, et la persistance/nettoyage du fichier d'état ;
  - un **serveur HTTP statique réel** lancé en processus détaché sur un port éphémère de `127.0.0.1`, couvrant la sonde HTTP (`200 /`, routes propres `/prompts/<id>`, `404`, rejet de traversée de chemin), le fallback de port occupé, l'arrêt propre (`SIGTERM`) et le nettoyage automatique d'un PID mort ;
  - uniquement **deux frontières injectées** : un stockage de chemin en mémoire (remplaçant le stockage local Raycast) et un exécuteur de commandes externe simulé pour `pnpm install` / `pnpm generate` (permettant de tester succès et capture des logs d'échec sans dépendance réseau en CI).
- **Antécédents dans le dépôt** : suivre exactement la convention des tests d'intégration existants du projet (Vitest + fabriques de répertoires temporaires nettoyés en `afterEach`, comme pour l'export des snippets Raycast).

## Out of Scope

- Mode serveur de développement Nuxt (`nuxt dev`) avec hot-reload.
- Exposition du serveur local sur le réseau LAN (hors `127.0.0.1`).
- Commande dans la barre de menus macOS (`menu-bar`).
- Clonage automatique du dépôt Git ou exécution de `git pull` depuis Raycast.
- Édition ou création de **Prompts** directement depuis la webapp locale.
- Déploiement distant (GitHub Pages ou autre hébergeur) depuis l'extension Raycast.

## Further Notes

### Définition de « terminé » vérifiable

1. La commande « Lancer la Webapp » est déclarée dans l'extension et accessible aussi depuis l'action panel de _Catalogue Grimoire_.
2. Toutes les user stories 1 à 26 sont satisfaites (la user story 27 du Widget est livrée si l'upgrade de `@raycast/api` passe tous les contrôles sans régression, sinon explicitement reportée).
3. Les ADRs correspondants (serveur statique détaché et résolution du chemin local) sont ajoutés dans le dossier d'ADRs du dépôt.
4. La suite de tests automatisés couvre la couture principale (FS réel + serveur détaché réel + frontières injectées) et passe intégralement (`pnpm test`).
5. Les contrôles statiques et le build de l'extension passent sans erreur (`pnpm typecheck`, `pnpm lint`, `pnpm build`).
6. Vérification manuelle dans Raycast (`pnpm dev`) confirmée : configuration du chemin, build statique, démarrage du serveur, persistance après fermeture/réouverture de Raycast, ouverture navigateur, et arrêt propre du serveur.
