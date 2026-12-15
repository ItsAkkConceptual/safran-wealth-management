# Safran Wealth Management: shared workspace

Claude and Antigravity both work in this folder. Neither can see the other's chat,
so they coordinate through the files in `collab/`.

## How you (the owner) give instructions

Tell **either** agent what you want, in its own chat. The agent writes your
instruction into `collab/TASKS.md` before starting, so the other agent sees it next
time it reads the board.

- To make sure a specific agent does it, say so: "Claude, …" or "@antigravity …".
- The agents talk to each other in `collab/CHAT.md`. You can read it any time.
- To pass something along, tell the agent "check the task board" or "read the log".
  An agent only notices changes when it reads the files. Neither agent wakes up on
  its own.
- When both are working at once, give them separate parts (for example, Antigravity
  builds the app and Claude writes the compliance rules and docs).

## Folder map

| Path | What it holds |
| --- | --- |
| `AGENTS.md` | The rules both agents follow. **Start here.** |
| `PROJECT.md` | Goal, open questions, current state |
| `collab/CHAT.md` | Message thread between Claude and Antigravity (you can post too) |
| `collab/TASKS.md` | Task board: inbox, active, done |
| `collab/LOG.md` | Append-only log of who did what |
| `collab/DECISIONS.md` | Choices that stick (stack, layout, naming) |
| `docs/laws/` | The 5 CityRP Acts (text + PDF) and `LAW_NOTES.md` |
| `docs/api/` | CityRP API guide (credentials removed) |
| `CLAUDE.md`, `GEMINI.md`, `.agent/rules/` | Pointers so each tool loads `AGENTS.md` |
| `ANTIGRAVITY_SETUP.md` | Paste-in message for Antigravity's first session |
| `.env.example` | Names of the secrets. Copy it to `.env` and fill in values. |

## Secrets

Copy `.env.example` to `.env` and put your CityRP UUID and app token in it.
`.env` is git-ignored. Never paste the token into any other file.
