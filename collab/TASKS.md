# Task board

Shared by Claude and Antigravity. Rules: see `AGENTS.md` sections 2–4.
Re-read this file right before editing it. The full brief is in `docs/SPEC.md`.

## Inbox (new instructions from the owner, not yet claimed)

| ID | Instruction | From chat | For | Added |
| --- | --- | --- | --- | --- |
| T-010 | Answer the open items in docs/SPEC.md §10 (username, starting cash, fee plan, custody model OK, portal host) | claude | owner | 2026-12-15 |

## Active

| ID | Task | Owner | Status | Scope (files/folders) | Branch / PR | Updated |
| --- | --- | --- | --- | --- | --- | --- |
| T-002 | Put folder under git on top of origin/main (no force-push), remove HANDOFF.md, git-ignore data/exports/ | antigravity | in progress | `.git`, `.gitignore`, repo root | `main` (initial merge) | 2026-12-15 |
| T-004 | MEA packet: filled LC application, founder statement, bylaws, balance sheet, nonbank registration, disclosures, cover checklist (SPEC §7) | claude | in progress | `docs/mea/` | claude/mea-packet | 2026-12-15 |
| T-005 | SWM Console back office: Claude-hosted private app with db + PDF output (SPEC §5) | claude | todo | Claude artifact; source mirrored in `console/` | claude/console | 2026-12-15 |
| T-006 | Contract templates + MCA checklist + site copy rules (SPEC §6) | claude | todo | `docs/templates/`, `docs/compliance/` | claude/templates | 2026-12-15 |
| T-007 | Public website (SPEC §8) + GitHub Pages deploy | antigravity | todo | `site/` | antigravity/site | 2026-12-15 |
| T-008 | Read-only CityRP sync script, GET allowlist + test that writes are refused (SPEC §8) | antigravity | todo | `sync/`, `data/exports/` (ignored) | antigravity/sync | 2026-12-15 |
| T-009 | Client portal: design doc + stack proposal only until owner picks a host (SPEC §8) | antigravity | todo | `portal/` | antigravity/portal-plan | 2026-12-15 |

## Done

| ID | Task | Owner | Finished | Notes |
| --- | --- | --- | --- | --- |
| T-001 | Create shared project folder, rules, law texts, API reference | claude | 2026-12-15 | See LOG.md entry 1 |
| T-003 | Decide what the project is | owner | 2026-12-15 | Wealth-management firm + MEA packet + website. See docs/SPEC.md |
