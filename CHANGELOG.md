# Changelog

## [0.1.5](https://github.com/maxiim3/grimoire-ai/compare/grimoire-v0.1.4...grimoire-v0.1.5) (2026-12-18)


### Fonctionnalités

* **skills:** add installed skills inventory to Raycast and webapp ([56516fb](https://github.com/maxiim3/grimoire-ai/commit/56516fbdee4b137c62d83eac854c9ed84b47f808))
* **skills:** add installed skills inventory to Raycast and webapp ([fa2db58](https://github.com/maxiim3/grimoire-ai/commit/fa2db586c96c535e93d50eef1f07f52c69fb77f4))

## [0.1.4](https://github.com/maxiim3/grimoire-ai/compare/grimoire-v0.1.3...grimoire-v0.1.4) (2026-12-17)


### Fonctionnalités

* **core:** share search engine, synonyms and fields scanner across Raycast and Web ([fdb3ff3](https://github.com/maxiim3/grimoire-ai/commit/fdb3ff3c022d6955fd0936be6b25a4908384dc4c))
* **raycast:** allow copying raw prompt from Cmd+K when fields are present ([cbe7f81](https://github.com/maxiim3/grimoire-ai/commit/cbe7f81da322147b5dc5596d105dd7e6aa3572fc))
* **raycast:** copier le prompt brut depuis Cmd+K ([d672626](https://github.com/maxiim3/grimoire-ai/commit/d6726265b11d642e20e75ab3706103b95773b4e3))
* **web:** add favorites & frecency domain and personal state store ([#25](https://github.com/maxiim3/grimoire-ai/issues/25)) ([7cf51a9](https://github.com/maxiim3/grimoire-ai/commit/7cf51a9dd39dd8a429830fb61f1d598d50cec579))
* **web:** ADR-0007, favoris et frecency locaux dans la PWA ([58a70f2](https://github.com/maxiim3/grimoire-ai/commit/58a70f24edb5ec76983ad1bf513135c527adae70))
* **web:** integrate favorites, frecency and reset ranking in PWA UI ([db8f703](https://github.com/maxiim3/grimoire-ai/commit/db8f7034f38ed231aa9efed00cd13fa21a3c5f82))
* **web:** support favorites and frecency ranking in CatalogEngine ([#25](https://github.com/maxiim3/grimoire-ai/issues/25)) ([612eb36](https://github.com/maxiim3/grimoire-ai/commit/612eb3686e131bcc89a365c4f51c1c3bbd45d00d))


### Corrections

* **web:** address issue-25 code review findings ([fca2aa0](https://github.com/maxiim3/grimoire-ai/commit/fca2aa0f7e565877b5b164c7f69c2b239c3e99db))


### Performances

* **core:** precompute synonym and word-length bitmasks for 10k search ([73b82e0](https://github.com/maxiim3/grimoire-ai/commit/73b82e07d627a300156651f845da6952f4cfc049))


### Documentation

* **adr:** add ADR-0007 local-first personal state and update GLOSSARY ([e913603](https://github.com/maxiim3/grimoire-ai/commit/e9136035a25ce86e8b54feb9c0322714b8736a63))

## [0.1.3](https://github.com/maxiim3/grimoire-ai/compare/grimoire-v0.1.2...grimoire-v0.1.3) (2026-12-11)


### Fonctionnalités

* **prompts:** add 8 AIDD prompts with English jargon context tags ([#14](https://github.com/maxiim3/grimoire-ai/issues/14)) ([d932d40](https://github.com/maxiim3/grimoire-ai/commit/d932d4064380aaa61524af4949116c17a2714479))
* **prompts:** ajouter le prompt audit-et-nettoyage-de-diff ([8a62ce3](https://github.com/maxiim3/grimoire-ai/commit/8a62ce333c792b75112b7dc9b68168b8f86f5eec))
* **prompts:** ajouter le prompt resoudre-des-conflits-de-merge ([01798da](https://github.com/maxiim3/grimoire-ai/commit/01798da34449beebe83fedd3cd8121b3de2ba4d1))
* **prompts:** enrich overlapping prompts and English jargon context tags ([#16](https://github.com/maxiim3/grimoire-ai/issues/16)) ([2c34ebf](https://github.com/maxiim3/grimoire-ai/commit/2c34ebff19aa05a3ecc4ad1c329e1402e02c263a))
* **web:** add CatalogEngine pseudo-DDD, pure URL codec, adapters & 10k benchmark ([#27](https://github.com/maxiim3/grimoire-ai/issues/27)) ([b923fdb](https://github.com/maxiim3/grimoire-ai/commit/b923fdb9e2bb371392134d78339fb686e3e18a84))
* **web:** add instant search, Category/Tag filters and / shortcut ([#17](https://github.com/maxiim3/grimoire-ai/issues/17)) ([d5f2ccd](https://github.com/maxiim3/grimoire-ai/commit/d5f2ccd5b2f134f4e0c9a41d121c0d0ab3a45be3))
* **web:** add isolated Nuxt Content static catalog tracer bullet ([#15](https://github.com/maxiim3/grimoire-ai/issues/15)) ([e32ce88](https://github.com/maxiim3/grimoire-ai/commit/e32ce880d0fad3f6bddeea9ef8f5ede98534c28b))
* **web:** add offline-first PWA with @vite-pwa/nuxt ([#29](https://github.com/maxiim3/grimoire-ai/issues/29)) ([49972bf](https://github.com/maxiim3/grimoire-ai/commit/49972bff955033a2d863c4baf91cde039f3acef0))
* **web:** add Prompt detail view, shareable static routes and 404 page ([#18](https://github.com/maxiim3/grimoire-ai/issues/18)) ([2ee7f25](https://github.com/maxiim3/grimoire-ai/commit/2ee7f2595761afb2acb92fb43ed2581226b449a7))
* **web:** add static CSP, XSS/prototype-pollution tests & audit verification ([#30](https://github.com/maxiim3/grimoire-ai/issues/30)) ([3ffc7fb](https://github.com/maxiim3/grimoire-ai/commit/3ffc7fb53d8ee0d96918155182a23e1cb7ed6cba))
* **web:** compile static catalog buckets and remove @nuxt/content ([#26](https://github.com/maxiim3/grimoire-ai/issues/26)) ([2e53915](https://github.com/maxiim3/grimoire-ai/commit/2e53915a363249b32a8bbeedbc45238e918b34bd))
* **web:** highlight inline Fields and support optional fill before copy ([#19](https://github.com/maxiim3/grimoire-ai/issues/19)) ([fdb51ab](https://github.com/maxiim3/grimoire-ai/commit/fdb51abfc5f92221b06d56b44802f4ec77169a8f))
* **web:** refonte webapp Grimoire (perf 10k, pseudo-DDD, Tailwind v4, PWA, sécurité & a11y) ([#23](https://github.com/maxiim3/grimoire-ai/issues/23)) ([47e9cc4](https://github.com/maxiim3/grimoire-ai/commit/47e9cc43a5b65e571a5f0f31c4dbd4007093487d))
* **web:** support configurable baseURL and add GitHub Pages workflow ([#20](https://github.com/maxiim3/grimoire-ai/issues/20)) ([bb19e9c](https://github.com/maxiim3/grimoire-ai/commit/bb19e9c2ea12ceff60fb7f34cab40ef147f82d70))
* **web:** Tailwind v4 design system, keyboard-first UX & global FieldDrawer ([#28](https://github.com/maxiim3/grimoire-ai/issues/28)) ([a1dbf32](https://github.com/maxiim3/grimoire-ai/commit/a1dbf323ceced0f10378edc0efc7345707479702))


### Corrections

* **web:** address spec [#13](https://github.com/maxiim3/grimoire-ai/issues/13) code review findings ([8f23621](https://github.com/maxiim3/grimoire-ai/commit/8f2362143142bed2fb34f9a62cd57c1308560b4b))
* **web:** address Spec [#23](https://github.com/maxiim3/grimoire-ai/issues/23) code-review findings ([26882bf](https://github.com/maxiim3/grimoire-ai/commit/26882bf27aaef3733138d7dce8d4f16d14b60d95))

## [0.1.2](https://github.com/maxiim3/grimoire-ai/compare/grimoire-v0.1.1...grimoire-v0.1.2) (2026-12-10)


### Fonctionnalités

* **ui:** group prompts by SDLC phase and remove cramped list pills ([2f67f1c](https://github.com/maxiim3/grimoire-ai/commit/2f67f1c466d9370c07a24245e0bd3c522ed27630))
* **ui:** group prompts by SDLC phase and remove cramped list pills ([4d26098](https://github.com/maxiim3/grimoire-ai/commit/4d26098b14f74fc4dea24570543e2415faffed3e))

## [0.1.1](https://github.com/maxiim3/grimoire-ai/compare/grimoire-v0.1.0...grimoire-v0.1.1) (2026-12-10)


### Fonctionnalités

* add Markdown preview, Category/Tag filter, favorites and frecency ([#3](https://github.com/maxiim3/grimoire-ai/issues/3)) ([d181774](https://github.com/maxiim3/grimoire-ai/commit/d181774149823933fc4d6b576cc1bccd2417328c))
* add named {{field}} extraction, rendering validation and Raycast form with frecency ([#4](https://github.com/maxiim3/grimoire-ai/issues/4)) ([36184b0](https://github.com/maxiim3/grimoire-ai/commit/36184b07a0e70e7923df06913b511701d248a212))
* import 50 initial prompts, validate catalog and add Raycast Snippets JSON export ([#5](https://github.com/maxiim3/grimoire-ai/issues/5)) ([8cb911c](https://github.com/maxiim3/grimoire-ai/commit/8cb911c158caf5722e7c2ba0922da806e770cead))
* refine SDLC categories, add contextual semantic search and improve Raycast UI ([f5d4174](https://github.com/maxiim3/grimoire-ai/commit/f5d4174b96bd24a3167d442d9bb9f06cfad317c0))
* scaffold Raycast extension, Markdown/JSON catalog, search/paste command and CI ([#2](https://github.com/maxiim3/grimoire-ai/issues/2)) ([303f33f](https://github.com/maxiim3/grimoire-ai/commit/303f33f546fad1011414b14236ec9d5af10e682d))
* Spec v1 — Extension Raycast Grimoire ([4408a8c](https://github.com/maxiim3/grimoire-ai/commit/4408a8cd992b863366e18e23bb7979d780f8320d))


### Corrections

* address code-review findings on feat/spec-v1 ([0a3111a](https://github.com/maxiim3/grimoire-ai/commit/0a3111ad813d046ccff6959eae584e4734b9d847))
