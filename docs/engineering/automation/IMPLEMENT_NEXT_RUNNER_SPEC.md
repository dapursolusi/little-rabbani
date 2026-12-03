# `/implement-next` — Future LMS Runner Specification

**Status: specification only. This is not an installed Claude Code skill or working command.** Implement only after the sequential backlog has been used successfully by hand for several slices.

## Purpose

Start exactly one eligible LMS slice from the agreed sequential backlog in a fresh agent session, using its approved task packet and current `temp/working-memory.md`.

## Preconditions

- Sequential backlog has been reconciled with the current repository state.
- The next slice has a complete task packet.
- Dependencies are accepted.
- Required UX and domain/data approvals are recorded or explicitly N/A.
- Git branch/worktree is suitable and no unrelated dirty work will be overwritten.
- Cost ceiling and verification plan are defined.

## Runner behavior

1. Read root `AGENTS.md`, `CLAUDE.md` when running under Claude Code, `temp/working-memory.md`, the sequential backlog and the next task packet.
2. Identify the first dependency-ready slice that is not accepted.
3. Verify that the packet is complete and approvals/dependencies remain valid.
4. If the packet is missing, ambiguous, or invalidated, do not code. Draft the missing/updated packet and request human approval.
5. Start or enter a fresh isolated session/worktree as supported by the environment.
6. Load only relevant source documentation, patterns, ADRs, and stack guidance.
7. Implement only the approved slice. Respect project rules and the global engineering protocol.
8. Run automated checks and evidence-based review. Do not skip checks or claim unrun checks passed.
9. Stop at a human-owned UX, domain/data, architecture/security, production authorization or acceptance gate.
10. When implementation and agent-owned quality checks pass, provide a concise report and required human verification handoff. Do not mark accepted until the human accepts it.
11. Update the backlog and existing `temp/working-memory.md` accurately.
12. Do not automatically start the next slice. The human must accept the current slice and invoke the runner again.

## Never do

- Never bypass a human-owned gate or infer approval from silence.
- Never invent a missing prompt or product decision and proceed.
- Never silently change an approved UX, contract, schema, architecture boundary or scope.
- Never run production/destructive operations without explicit authorization.
- Never start multiple dependent slices concurrently by default.
- Never create a second working-memory file.
- Never claim completion while required verification or human acceptance remains pending.

## Human interface

The human should only need to approve a named decision/artifact, perform the requested smoke test, accept/reject the slice, or supply missing product intent. After acceptance, invoking `/implement-next` starts the next eligible slice in a fresh session.
