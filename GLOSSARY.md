# Grimoire

Shared catalogue of proven prompts for AI agents, which the team searches and pastes from Raycast.

## Language

**Prompt**:
A proven text, written by the team, ready to be pasted into an AI agent. Belongs to one **Category** and may contain **Fields**.
_Avoid_: Snippet, template, incantation

**Category**:
An SDLC phase or flow family grouping **Prompts** by the moment of work they serve (Découverte, Cadrage, Plan & Archi, Lecture, Implémentation, Refacto, Tests & QA, Debug & Perf, Review & PR, Session & Contexte, CI & Agent Ops).
_Avoid_: Folder, section

**Field**:
A named gap in a **Prompt** that the user fills in before pasting.
_Avoid_: Placeholder, cursor, variable

**Usage note**:
One line telling when to reach for a **Prompt** (e.g. "Bug reproductible, ou erreur avec stack trace").
_Avoid_: Description, summary

**Tag**:
A cross-cutting qualifier of a **Prompt** used for filtering. The set is closed: `essentiel` (core habit), `sans-modif` (the agent must not change anything), `session-neuve` (meant for a fresh agent session), `skill` (exportable as an agent `SKILL.md` procedure).
_Avoid_: Label, badge

**Context tag**:
An open, free-form semantic term (`contextTags`) attached to a **Prompt** to enable contextual and intent-based search (e.g. `bug`, `ci-rouge`, `pr`, `tdd`, `archi`, `onboarding`).
_Avoid_: Keyword, shortcut

**Favorite**:
A **Prompt** pinned by the user for instant access at the top of the catalog.
_Avoid_: Bookmark, star, pin

**Frecency**:
A local ranking score combining how frequently and how recently a **Prompt** has been used, surfacing habitual **Prompts** first.
_Avoid_: Popularity, history, recency

**Personal Prompt**:
A **Prompt** created or customized locally by an individual user, stored outside the shared team catalog.
_Avoid_: Custom prompt, draft, local snippet
