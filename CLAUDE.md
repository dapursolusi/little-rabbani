# Little Rabbani — Claude Code Project Configuration

@AGENTS.md

## Subagent-driven code tasks

When using the Claude Code Agent tool for a code task, always provide `subagent_type`. Do not omit it.

| Task                                                                 | `subagent_type`         |
| -------------------------------------------------------------------- | ----------------------- |
| Code search / discovery / locate a symbol or call path               | `cavecrew-investigator` |
| Bounded edit (2 files or fewer, scope already known)                 | `cavecrew-builder`      |
| Diff / branch / file review for bugs                                 | `cavecrew-reviewer`     |
| Architecture questions, research, planning, multi-step non-code work | `general-purpose`       |

The `general-purpose` agent is reserved for non-code tasks under this project's established convention. If these named subagents are not installed in the current environment, report that limitation and use the available supported workflow; do not silently pretend the requested subagent ran.

## Code intelligence

This project uses Graphify and CodeGraph. Consult `docs/patterns/graphify-codegraph.md` when code-graph exploration, graph queries or reindexing are relevant. Do not invoke or load their full instructions for unrelated tasks.

## Preserve existing Claude configuration

This file is a concise project-specific layer. When merging into an existing `CLAUDE.md`, preserve existing hooks, imports, settings, local commands, skills and agent definitions. Do not duplicate the content imported from `AGENTS.md`.
