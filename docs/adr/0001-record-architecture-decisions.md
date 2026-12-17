# 0001. Record architecture decisions

- Status: accepted
- Date: 2026-12-17

## Context

We need a lightweight way to remember why important technical decisions were made.

## Decision

We record significant decisions as Architecture Decision Records (ADRs) in
`docs/adr`, using [`template.md`](template.md). ADRs are numbered and never
deleted; a replaced decision is marked as superseded.

## Consequences

New contributors (and Claude Code) can read the history of decisions instead of guessing.
