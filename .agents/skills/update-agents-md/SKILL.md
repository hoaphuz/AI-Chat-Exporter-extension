---
name: update-agents-md
description: >-
  Use at the end of a work session, or when the user asks to update AGENTS.md /
  agent docs. Reviews code changes since the agent docs were last updated and
  proposes edits to AGENTS.md and docs-dev/agents/*.md; edits only after approval.
---

1. Base = last commit touching AGENTS.md or docs-dev/agents/ (`git log -1 --format=%H -- AGENTS.md docs-dev/agents`). Review `git log --stat <base>..HEAD` and `git diff HEAD`. Map changed paths to areas via the Architecture section; read only those area files.
2. Record only: new/changed commands, architectural changes, new rules/traps/corrections the user made. Never parameter values, defaults, code-readable details or history. Cross-cutting rules → AGENTS.md; area details → docs-dev/agents/<area>.md.
3. In the files you read, check that backticked paths, functions and flags still exist; propose removing or fixing stale ones.
4. List (do not edit unless asked) other docs the rules say to update together, if the diff touches their area (README.md, CONTRIBUTING.md, CHANGELOG.md).
5. Size: AGENTS.md under ~20 KB (measure it); a docs-dev/agents file over ~30 KB → propose splitting.
6. Show the proposed diff per file plus AGENTS.md size before/after. Edit only after the user approves.
