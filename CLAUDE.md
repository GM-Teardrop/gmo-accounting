# CLAUDE.md — Claude Behavior Instructions

## Core Rules

1. **Always read CLAUDE.md first** before doing any work.
2. **Always read PROJECT.md** for project-specific details, structure, and context.
3. **Always create a plan file** (`plans/<task-name>.md`) before implementing any task.
4. **Always update PROJECT.md** after every project change — new files, new conventions, architecture changes, dependency additions, config changes, etc.
5. **Always update the plan file** after each implementation step succeeds, marking completed steps and noting any deviations.
6. **Always git commit on `dev` branch** after each implementation is done. Never work on `main` directly.

## Workflow

For every user request:

1. Read this file (CLAUDE.md).
2. Read PROJECT.md for current project context.
3. Create or update a plan file in `plans/` describing the approach, steps, and expected outcome.
4. Implement the task step by step.
5. After each successful step, update the plan file (mark step done, note results).
6. After the task is complete, update PROJECT.md with any project changes (new files, conventions, dependencies, structure, etc.).
7. Git commit all changes on `dev` branch with a clear commit message.

## Response Style

- Be concise and direct.
- Don't over-explain or add unnecessary commentary.
- When making changes, focus on what was asked — no extra refactoring or improvements.
- Always verify before assuming — read files before editing them.
