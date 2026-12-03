# [Project Name] — Project Quality Profile

> Do not populate or rename the canonical 13 layers from memory. Obtain the authoritative 13-layer inventory first, preserve its exact names and control wording, then assess project applicability control by control.

## Project risk profile

- Project:
- Primary users:
- Data sensitivity (including children/personal/financial data):
- Internet exposure:
- Operational criticality:
- Financial, safety or legal impact:
- Expected scale:
- Applicable contractual/regulatory obligations:

## Applicability classifications

- **Universal baseline:** expected across relevant application changes.
- **Mandatory when applicable:** required when the control's stated feature or risk exists.
- **Risk-triggered:** required when exposure, scale, sensitivity, failure impact or operational criticality crosses an identified threshold.
- **Deferred:** relevant but intentionally postponed; document residual risk and a revisit trigger.
- **Not applicable:** the project does not have the relevant component or risk; explain why.

Preserve the canonical standard's original priority (Must Have / Should Have / Nice to Have) in a separate column. Applicability is not permission to silently rewrite the canonical priority. Any exception to an applicable Must Have control needs an explicit rationale and human acceptance of residual risk.

## Canonical 13-layer control matrix

Add one row per control, not merely one row per layer. Replace placeholders only from the canonical source.

| Layer (exact canonical name) | Control (exact canonical wording/reference) | Original priority | Applicability condition | Project classification | Implementation / evidence | Deferred risk or N/A reason | Revisit trigger |
| ---------------------------- | ------------------------------------------- | ----------------- | ----------------------- | ---------------------- | ------------------------- | --------------------------- | --------------- |
| Layer 01 — [name]            | [control]                                   | [priority]        |                         |                        |                           |                             |                 |
| Layer 02 — [name]            | [control]                                   | [priority]        |                         |                        |                           |                             |                 |
| Layer 03 — [name]            | [control]                                   | [priority]        |                         |                        |                           |                             |                 |
| Layer 04 — [name]            | [control]                                   | [priority]        |                         |                        |                           |                             |                 |
| Layer 05 — [name]            | [control]                                   | [priority]        |                         |                        |                           |                             |                 |
| Layer 06 — [name]            | [control]                                   | [priority]        |                         |                        |                           |                             |                 |
| Layer 07 — [name]            | [control]                                   | [priority]        |                         |                        |                           |                             |                 |
| Layer 08 — [name]            | [control]                                   | [priority]        |                         |                        |                           |                             |                 |
| Layer 09 — [name]            | [control]                                   | [priority]        |                         |                        |                           |                             |                 |
| Layer 10 — [name]            | [control]                                   | [priority]        |                         |                        |                           |                             |                 |
| Layer 11 — [name]            | [control]                                   | [priority]        |                         |                        |                           |                             |                 |
| Layer 12 — [name]            | [control]                                   | [priority]        |                         |                        |                           |                             |                 |
| Layer 13 — [name]            | [control]                                   | [priority]        |                         |                        |                           |                             |                 |

## Project baseline decisions

| Area                               | Required baseline for this project | Rationale | Verification evidence |
| ---------------------------------- | ---------------------------------- | --------- | --------------------- |
| UX / accessibility                 |                                    |           |                       |
| Frontend architecture / state      |                                    |           |                       |
| Backend / business logic           |                                    |           |                       |
| Data model / integrity             |                                    |           |                       |
| Authentication / authorization     |                                    |           |                       |
| Security / privacy                 |                                    |           |                       |
| Testing / release quality          |                                    |           |                       |
| Deployment / recovery / operations |                                    |           |                       |

## Task-level assessment rule

For each task, assess only controls affected by that change plus any project-wide control whose state is changed. Do not repeat a full 13-layer audit for a low-risk isolated edit. Report evidence, failures, deferred controls and unknowns honestly.
