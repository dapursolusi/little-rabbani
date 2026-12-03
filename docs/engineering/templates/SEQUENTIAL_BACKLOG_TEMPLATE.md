# Little Rabbani — [Phase / Campaign] Sequential Backlog

## Campaign definition

- Outcome:
- Included capabilities:
- Explicit exclusions:
- Phase acceptance conditions:
- Last reconciled against repository:

## Ordered slices

| Order | Slice ID | Task packet      | Dependencies | Required human gates   | Status  | Acceptance evidence |
| ----: | -------- | ---------------- | ------------ | ---------------------- | ------- | ------------------- |
|     1 | P1-01    | `tasks/P1-01.md` | —            | UX / domain-data / N/A | planned |                     |
|     2 | P1-02    | `tasks/P1-02.md` | P1-01        | UX / domain-data / N/A | planned |                     |
|     3 | P1-03    | `tasks/P1-03.md` | P1-02        | UX / domain-data / N/A | planned |                     |

Allowed statuses: `planned`, `packet_ready`, `in_progress`, `awaiting_human`, `accepted`, `blocked`, `cancelled`.

## Execution rules

1. Execute only the first dependency-ready slice with a complete, approved task packet.
2. One slice per fresh agent session by default.
3. A slice must pass its required agent-owned verification and human acceptance before the next dependent slice begins.
4. Never infer approval from silence.
5. If the next slice has no complete packet, stale assumptions, or invalidated dependencies, prepare a proposed packet/update and stop. Do not invent requirements or authorization.
6. If a completed slice changes a shared contract or upstream decision, identify and update affected downstream packets before continuing.
7. Keep phase planning at capability and slice level; do not pre-design every future module's implementation details.

## Phase acceptance

- [ ] All in-scope slices accepted.
- [ ] Cross-slice integration verified.
- [ ] Critical defects resolved or explicitly accepted as blockers/deferred risks.
- [ ] Applicable project quality controls reviewed.
- [ ] Required migration/deployment plan authorized.
- [ ] Human end-to-end smoke test completed.
