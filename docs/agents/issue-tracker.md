# Issue tracker: GitHub

Issues and specs for this repo live as GitHub Issues. Use the [`gh`](https://cli.github.com) CLI for all operations.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body "..."`. Use `--body-file -` with a heredoc for multi-line descriptions.
- **Read an issue**: `gh issue view <number> --comments`. Use `--json ...` for machine-readable output.
- **List issues**: `gh issue list --json number,title,labels,state` with appropriate `--label` filters.
- **Comment on an issue**: `gh issue comment <number> --body "..."`.
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`.
- **Close**: `gh issue close <number> --comment "..."`.
- **Pull requests**: `gh pr create`, `gh pr view`, `gh pr comment`, `gh pr diff`.

Infer the repo from `git remote -v`; `gh` does this automatically when run inside a clone.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external pull requests as feature requests; `/triage` reads this flag.)_

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Run `gh issue view <number> --comments`.
