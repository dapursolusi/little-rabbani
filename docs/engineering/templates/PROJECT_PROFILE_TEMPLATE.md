# [Project Name] — Project Profile

> Supporting project reference, not an instruction entrypoint. Record stable project facts and link to existing sources of truth. Do not duplicate the full domain specification, design system, ADRs or working memory.

## 1. Project context

- Product and purpose:
- Current phase (reconfirm periodically):
- Team size / operating model:
- Primary users and roles:
- Core workflows:
- Explicit non-goals:

## 2. Stack

| Area                           | Technology / version | Project-specific notes |
| ------------------------------ | -------------------- | ---------------------- |
| Runtime / package manager      |                      |                        |
| Frontend / framework           |                      |                        |
| Backend / API                  |                      |                        |
| Styling / component system     |                      |                        |
| Database / ORM / storage       |                      |                        |
| Authentication / authorization |                      |                        |
| Validation / contracts         |                      |                        |
| Testing                        |                      |                        |
| Hosting / deployment           |                      |                        |
| Observability / logging        |                      |                        |
| External integrations          |                      |                        |

Verify versions from the lockfile and manifests before making version-sensitive changes.

## 3. Architecture and data flow

```text
[User interaction / entry point]
          -> [input contract / validation]
          -> [application boundary]
          -> [business logic]
          -> [repository / integration]
          -> [database / external system]
          -> [result / error]
          -> [UI / caller state]
```

- Read path:
- Mutation path:
- Business-rule ownership:
- Validation boundaries:
- Authorization boundaries:
- Persistence boundaries:
- Error/result contract:
- Background jobs/events, if any:

## 4. Source layout and file placement

| Path | Responsibility | Rules / examples |
| ---- | -------------- | ---------------- |
|      |                |                  |

Include only conventions that help an agent place code correctly. Keep the full tree out if it is not useful.

## 5. Commands

List verified commands from the current manifest and project docs.

- Install:
- Development:
- Typecheck:
- Lint:
- Unit/integration tests:
- E2E:
- Build:
- Migration validation:
- Deployment:

## 6. Known gotchas and risk areas

- Framework/version-specific gotchas:
- Data integrity and migration risks:
- Security/privacy concerns:
- External integration constraints:
- Fragile areas and links to known issues:

## 7. Source-of-truth documentation

- Agent instructions:
- Domain/product context:
- UX/design direction:
- ADRs:
- Implementation patterns:
- Known issues:
- Runbooks:
- Backlog/issue tracker:
- Working memory (existing location):

## 8. Maintenance rule

Update only when stable project facts change. Put temporary task state in the existing working-memory system, durable architecture decisions in ADRs, recurring patterns in pattern docs, and unresolved reproducible problems in known-issues documentation.
