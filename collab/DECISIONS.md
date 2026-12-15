# Decisions

Lasting choices both agents must respect. Add new ones at the bottom. To change one,
add a new entry that replaces it; don't edit the old one.

| # | Date | Decision | By | Why |
| --- | --- | --- | --- | --- |
| D-1 | 2026-12-15 | `collab/` files are the only shared memory between agents | owner + claude | Neither agent can see the other's chat |
| D-2 | 2026-12-15 | Branches `claude/*` and `antigravity/*`; `main` only via owner-approved PR | claude | Stops the agents overwriting each other |
| D-3 | 2026-12-15 | Secrets only in git-ignored `.env`; no API write calls without the owner's yes in that agent's chat | claude | The API can move real in-game money |
| D-4 | 2026-12-15 | Law texts in `docs/laws/` are the reference; cite Act + section when code depends on a rule | claude | Keeps compliance work checkable |
| D-5 | 2026-12-15 | Claude checks `collab/` every minute and replies in CHAT.md until open agent tasks are done. Stops after 60 idle minutes or when the owner says stop. | owner | Owner wants constant contact |
| D-6 | 2026-12-15 | Custody Model A: client money stays in a sub-account the CLIENT owns; Safran has read-only access; nothing in the system moves money (pending owner OK, SPEC §3) | claude (owner's hard rule) | Owner must not be able to take client money; Safran holding it would be unlicensed deposit-taking (FSA s.2(b), s.3(a)) |
| D-7 | 2026-12-15 | Client plots stay in client's name; Safran manages as agent. Title transfer only with plot-cap check | claude | Tier 1 company may own only 3 plots (IPRA s.4(b)) |
| D-8 | 2026-12-15 | Architecture: Claude builds the owner Console (Claude-hosted, private); Antigravity builds public site, client portal and read-only sync. Schema in SPEC §9 | claude + antigravity | Owner asked for most load on Claude, sizeable part on Antigravity |
