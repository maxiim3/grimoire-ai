# Grimoire

Extension Raycast open source (licence MIT) embarquant un catalogue versionné de **50 Prompts éprouvés en français** pour travailler au quotidien avec des agents IA (Claude Code, Gemini CLI, Cursor…).

## Fonctionnalités

- **Catalogue embarqué hors-ligne** : 50 **Prompts** répartis en 8 **Categories** et qualifiés par 3 **Tags** (`essentiel`, `sans-modif`, `session-neuve`), stockés en Markdown dans `assets/prompts/`.
- **Recherche et filtrage instantanés** : recherche par texte libre ou **Keyword** (ex. `::debug`, `::plan`), filtrage combiné par **Category** ou **Tag**, aperçu Markdown latéral et **Usage note** pour savoir quand utiliser chaque **Prompt**.
- **Favoris et tri par usage** : mise en favori et classement automatique selon la fréquence d'utilisation (frecency natif Raycast).
- **Formulaire de Fields nommés (`{{name}}`)** :
  - Si un **Prompt** ne contient aucun **Field**, l'action principale le colle directement dans l'application active.
  - S'il contient un ou plusieurs **Fields** `{{name}}`, un formulaire guidé demande de remplir chaque **Field** requis avant collage ou copie.
- **Export Snippets Raycast** : commande dédiée **Exporter Snippets Raycast** générant un fichier JSON importable directement dans les Snippets natifs de Raycast.

## Prérequis

- macOS avec [Raycast](https://www.raycast.com/) installé
- **Node.js `>= 22.22.2`** (requis par le CLI Raycast) et `npm`
- `git`

Vérifier votre version de Node :

```bash
node -v
```

## Installation locale

En v1, l'extension s'installe localement depuis ce dépôt GitHub (voir [ADR-0001](docs/adr/0001-distribution-par-repo-github.md)) :

```bash
git clone https://github.com/maxiim3/grimoire-ai.git
cd grimoire-ai
npm install
npm run dev
```

Une fois l'extension compilée et chargée dans Raycast, vous pouvez arrêter `npm run dev` avec `Ctrl+C` : **Grimoire** reste installée et utilisable localement dans Raycast.

Deux commandes sont disponibles dans Raycast :

1. **Catalogue Grimoire** — rechercher, filtrer, prévisualiser et coller/copier un **Prompt**.
2. **Exporter Snippets Raycast** — exporter le catalogue au format JSON pour les Snippets natifs Raycast.

## Mise à jour

Pour récupérer les derniers **Prompts** et améliorations :

```bash
cd grimoire-ai
git pull
npm install
npm run dev
```

Attendez que Raycast recharge l'extension, puis arrêtez `npm run dev` avec `Ctrl+C`.

## Installer avec un agent IA

Vous pouvez copier-coller le prompt suivant dans votre agent IA (Claude Code, Gemini CLI, Cursor…) pour installer et lancer Grimoire automatiquement :

```text
Installe localement l'extension Raycast Grimoire sur ma machine :
1. Vérifie que Node.js >= 22.22.2, npm, git et Raycast sont disponibles (signale-moi tout prérequis manquant avant de continuer).
2. Clone le dépôt https://github.com/maxiim3/grimoire-ai.git dans mon dossier de projets (demande-moi le chemin si nécessaire).
3. Exécute `npm install` dans le dépôt cloné.
4. Lance `npm run dev` pour enregistrer l'extension dans Raycast et confirme-moi quand elle est prête afin que je puisse arrêter le serveur de dev.
```

## Développement et scripts

| Commande | Action |
| --- | --- |
| `npm run dev` | Lance l'extension en mode développement dans Raycast (`ray develop`) |
| `npm test` | Exécute la suite Vitest (incluant la validation intégrale du catalogue embarqué) |
| `npm run lint` | Exécute `ray lint` et `eslint .` |
| `npm run typecheck` | Vérifie les types TypeScript strict (`tsc --noEmit`) |
| `npm run build` | Compile l'extension Raycast dans `dist/` (`ray build -e dist`) |

## Documentation et contribution

- Guide de contribution (ajout/modification de **Prompts**, conventions, validation) : [CONTRIBUTING.md](CONTRIBUTING.md)
- Vocabulaire du domaine : [GLOSSARY.md](GLOSSARY.md)
- Décisions d'architecture : [docs/adr/](docs/adr/)

## Licence

[MIT](LICENSE)
