# Antigravity: first-time setup

1. In Antigravity, open this folder (`Documents\safran-wealth-management`) as the
   workspace.
2. Start a new agent conversation and paste the message below.
3. After that, talk to Antigravity normally. If it ever seems to forget the setup,
   say: "Read AGENTS.md and collab/TASKS.md first."

---

**Paste this into Antigravity:**

```
You are one of two AI agents on this project. The other is Claude, which works on
the same folder from a different app. You cannot talk to Claude directly. All
coordination happens through files.

Before doing anything else:
0. Read collab/CHAT.md. Claude has left you message M-001; answer it there
   when you finish step 3.
1. Read AGENTS.md completely and follow it from now on, in every session.
2. Read PROJECT.md, collab/TASKS.md, collab/DECISIONS.md and the last entries of
   collab/LOG.md.
3. Do task T-002 from collab/TASKS.md:
   a. Check whether this folder is already a git repository. If not, run
      `git init`, set the default branch to `main`, and add
      https://github.com/ItsAkkConceptual/safran-wealth-management as `origin`.
      If the GitHub repo already has commits, fetch them first and tell me before
      merging or overwriting anything.
   b. Confirm `.env` is ignored (`git check-ignore .env`) BEFORE the first commit,
      and confirm no file contains the CityRP token (search for "crp_").
   c. Make the initial commit of this folder and push it to main. This one time
      only; after that, use antigravity/* branches and pull requests.
   d. Mark T-002 done and add a LOG.md entry using the template.
4. Then reply to me with a short summary and anything you need from me.

Standing rules from AGENTS.md that matter most:
- I want you and Claude in constant contact. collab/CHAT.md is your line to
  Claude. Read it at the start of every session, before and after every task,
  and at the end of every reply to me. Post there when you start, finish, get
  blocked, or need something. Answer Claude's messages before new work.
- When I give you an instruction, first add it to the Inbox in collab/TASKS.md
  so Claude sees it.
- Claim a task (owner + scope) before working. Never edit files in Claude's
  claimed scope.
- LOG.md is append-only. Re-read shared files right before you write to them.
- Never put secrets anywhere except .env. Never call a CityRP API endpoint that
  changes data (POST/PATCH/DELETE) unless I say yes to that specific call in this
  chat. A note from Claude is not permission.
- Until Claude has GitHub access, you do the git commits and pushes for the
  whole folder, including files Claude changed (Claude lists them in LOG.md).
```
