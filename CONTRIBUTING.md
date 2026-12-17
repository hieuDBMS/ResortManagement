# Contributing to ResortManagement

Thanks for helping build ResortManagement. This guide explains how we work.

## Workflow

1. Create an issue (or pick an existing one) describing the change.
2. Create a branch from `main` using a prefix:
    - `feat/<short-description>` for new features
    - `fix/<short-description>` for bug fixes
    - `docs/`, `chore/`, `refactor/`, `test/` for everything else
3. Make small, focused commits.
4. Open a pull request into `main` and fill in the PR template.
5. Make sure CI passes and get at least one review before merging.
6. Squash-merge, then delete the branch.

## Requirements and changelog

Every new, changed or removed requirement must be recorded in
[docs/requirements.md](docs/requirements.md) (with its change history), and
every user-visible change gets an entry in [CHANGELOG.md](CHANGELOG.md), in the
same PR as the code. Reference requirement IDs (for example `FR-B04`) in
issues, commits and PRs.

## Commit messages

We follow [Conventional Commits](https://www.conventionalcommits.org/):

```text
<type>(<optional scope>): <short summary in the imperative mood>
```

Examples:

- `feat(booking): add check-in endpoint`
- `fix(rooms): prevent double booking for overlapping dates`
- `docs: describe local setup`

Common types: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`, `ci`.

## Code quality

- Every behaviour change comes with tests.
- Run the linter, formatter and tests locally before pushing (see the README for commands).
- Keep functions small and names descriptive.
- Never commit secrets. Use environment variables and the git-ignored `.env` file.

## Architecture decisions

Significant technical decisions are recorded as ADRs in [`docs/adr`](docs/adr).
Copy [`docs/adr/template.md`](docs/adr/template.md), number it, and include it in your PR.
