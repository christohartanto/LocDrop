# GIT.md: Version control for beginners

A practical guide to Git and GitHub, using **this repository** as the example. It assumes you have never used version control before.

## 1. The idea in plain words

Imagine a shared Google Doc, except:

- Changes aren't saved for everyone automatically. **You decide** when a set of changes is ready, and you save it with a short description. That saved snapshot is a **commit**.
- Everyone has a **full copy** of the project, with its whole history, on their own computer.
- You can work on a **separate copy of the timeline** (a **branch**) without disturbing anyone, and **merge** it back when it's done.
- **GitHub** is the shared copy in the cloud that everyone sends their commits to and gets other people's commits from.

**Git** is the tool on your computer. **GitHub** is the website that hosts the shared copy. Ours is `https://github.com/christohartanto/LocDrop`.

## 2. The four places your work can be

```
 Your files          Staging area          Your local history         GitHub (origin)
 (working tree)  ──▶ ("ready to commit") ──▶ (commits on your laptop) ──▶ (shared with the team)
            git add               git commit                    git push

 GitHub ──▶ your laptop:  git pull   (= git fetch + merge)
```

| Place | What it is | Command to move forward |
|---|---|---|
| **Working tree** | The files you see and edit in VS Code | `git add <file>` |
| **Staging area** | Changes you've picked for the next commit | `git commit -m "message"` |
| **Local repository** | Commits saved on *your* laptop only | `git push` |
| **Remote (`origin`)** | The GitHub copy everyone shares | Others run `git pull` |

Most beginner confusion comes from forgetting that a commit is **only on your laptop until you push**.

## 3. Vocabulary

| Word | Meaning |
|---|---|
| **Repository (repo)** | The project folder plus its entire history (stored in the hidden `.git` folder) |
| **Commit** | A saved snapshot with a message, an author and a unique id like `7372f38` |
| **Branch** | A named line of commits. `main` is the official one; you make others for your own work |
| **`main`** | Our main branch (older projects call it `master`; it's the same idea) |
| **Remote / `origin`** | The copy on GitHub. `origin` is just the default nickname for it |
| **Push** | Send your commits to GitHub |
| **Fetch** | Download others' commits from GitHub *without* changing your files |
| **Pull** | Fetch, then merge those commits into your current branch |
| **Merge** | Combine two branches' changes |
| **Conflict** | Two people changed the same lines; Git asks a human to choose |
| **Pull request (PR)** | A GitHub page that says "please merge my branch into `main`", where teammates can review it first. Our history shows these as `(#5)`, `(#6)` |
| **Stash** | A temporary shelf for unfinished changes |
| **`.gitignore`** | List of files Git should never track (e.g. `node_modules/`, secrets) |
| **Untracked file** | A new file Git has never been told about |

## 4. One-time setup

```bash
git config --global user.name  "Your Name"
git config --global user.email "the-email-you-use-on-github@example.com"
git config --global init.defaultBranch main
git config --global pull.rebase false     # "git pull" merges, which is easiest to understand
```

To get the project for the first time (not needed if you already have the folder):

```bash
git clone https://github.com/christohartanto/LocDrop.git
cd LocDrop
```

## 5. The daily workflow (what our team does)

We never commit directly to `main`. Each piece of work goes on its own branch, then into `main` through a pull request. This keeps `main` always working.

### Step 1: Start from an up-to-date `main`

```bash
git switch main
git pull
```

### Step 2: Make a branch for your task

Name it after what you're doing: `feat/...` for features, `fix/...` for bug fixes, `docs/...` for documentation, `bench/...` for benchmarks.

```bash
git switch -c docs/demo-video-plan
```

### Step 3: Work, then check what changed

```bash
git status            # which files changed, which are new
git diff              # exactly which lines changed
```

### Step 4: Stage and commit

```bash
git add DIRECT.md GIT.md          # pick specific files (safer than "git add .")
git commit -m "docs: add demo video plan and Git guide"
```

Good commit messages say **what and why** in one line, e.g. `fix: stop note pins flickering when GPS updates`. Avoid `update`, `stuff` or `asdf`: in three weeks nobody will know what those commits did.

### Step 5: Push the branch to GitHub

```bash
git push -u origin docs/demo-video-plan     # -u only needed the first time for this branch
```

### Step 6: Open a pull request

GitHub shows a yellow **"Compare & pull request"** button after you push. Click it, write what you changed and why, and ask a teammate to review. Or from the terminal, with the GitHub CLI: `gh pr create`.

### Step 7: Merge, then clean up

After approval, click **Merge** on GitHub. Then on your laptop:

```bash
git switch main
git pull                              # get the merged result
git branch -d docs/demo-video-plan    # delete the finished local branch
```

## 6. Worked example: what's in this repo right now

At the time of writing, `git status` shows:

```
?? .DS_Store
?? backend/bench/geo/
?? backend/bench/results/geo-latency-run-samples.csv
?? backend/bench/results/geo-latency-run-summary.md
?? DIRECT.md
?? GIT.md
```

`??` means **untracked**: these files exist on this laptop only. Nobody else has them, and they aren't backed up on GitHub. To share them:

```bash
git switch -c bench/geo-latency
git add backend/bench/geo backend/bench/results/geo-latency-run-*
git commit -m "bench: add G-1 GPS fix vs server latency benchmark"

git add DIRECT.md GIT.md
git commit -m "docs: add demo video plan and Git guide"

git push -u origin bench/geo-latency
# then open a pull request on GitHub
```

Two separate commits for two separate topics make the history easier to read, and you can undo one without the other.

`.DS_Store` is a macOS folder-settings file and should never be committed. Tell Git to ignore it forever:

```bash
echo ".DS_Store" >> .gitignore
git add .gitignore
git commit -m "chore: ignore macOS .DS_Store files"
```

## 7. Updating your copy when teammates push

```bash
git switch main
git pull
```

If `git pull` refuses because **you have uncommitted changes** to files the update also touches:

```bash
git stash          # put your changes on a shelf
git pull           # update
git stash pop      # take your changes back off the shelf
```

To bring the newest `main` into **your feature branch** (so your PR isn't out of date):

```bash
git switch my-branch
git pull origin main      # merges GitHub's main into your branch
```

## 8. Merge conflicts (don't panic)

A conflict happens when you and a teammate changed the **same lines**. Git stops and marks the file like this:

```
<<<<<<< HEAD
    "bench:latency": "tsx bench/latency/run.ts",
    "bench:geo": "tsx bench/geo/run.ts"
=======
    "bench:latency": "tsx bench/latency/run.ts",
    "build:lambdas": "tsx scripts/build-lambdas.ts"
>>>>>>> origin/main
```

- Between `<<<<<<<` and `=======` is **your** version; between `=======` and `>>>>>>>` is **theirs**.
- Edit the file into the correct final version (often: keep both), and **delete the three marker lines**:
  ```
      "bench:latency": "tsx bench/latency/run.ts",
      "bench:geo": "tsx bench/geo/run.ts",
      "build:lambdas": "tsx scripts/build-lambdas.ts"
  ```
- Then:
  ```bash
  git add package.json
  git commit                 # finishes the merge (no -m needed; Git pre-writes a message)
  ```

VS Code highlights conflicts and offers **Accept Current / Accept Incoming / Accept Both** buttons above each conflict, which is often easier than editing by hand.

To give up and go back to before the merge: `git merge --abort`.

**Avoiding conflicts:** pull often, keep branches short-lived (days, not weeks), and tell teammates when you're editing a shared file like `package.json` or `api.md`.

## 9. Undoing things

| Situation | Command | Safe? |
|---|---|---|
| Throw away my edits to one file (not committed) | `git restore <file>` | ⚠️ Edits are gone for good |
| Unstage a file I `git add`ed by mistake | `git restore --staged <file>` | ✅ File keeps its edits |
| Fix the message of my last commit (not pushed yet) | `git commit --amend -m "better message"` | ✅ if not pushed |
| Forgot a file in my last commit (not pushed yet) | `git add <file>` then `git commit --amend --no-edit` | ✅ if not pushed |
| Undo a commit that's **already pushed** | `git revert <commit-id>` | ✅ Adds a new "undo" commit; history stays intact |
| See an old version of a file | `git show <commit-id>:path/to/file` | ✅ Read-only |

**Never** use `git push --force` on `main`, and avoid `git reset --hard` unless you are sure. Both can permanently delete your work or your teammates' work.

## 10. Looking around

```bash
git log --oneline --graph -15     # last 15 commits as a tree
git log -p -- path/to/file        # every change ever made to one file
git blame path/to/file            # who last changed each line, and in which commit
git branch -a                     # all branches, local and on GitHub
git diff main..my-branch          # what my branch changes compared to main
```

In VS Code, the **Source Control** panel (Ctrl/Cmd+Shift+G) shows the same information with buttons. It's fine to use buttons instead of commands, as long as you understand which of the four places (section 2) each button moves your work to.

## 11. What must never go into Git

- **Secrets:** AWS keys (`~/.aws/credentials`), passwords, tokens, `.env` files with real credentials. Anything pushed to GitHub should be treated as public forever, even if you delete it later. If it happens, **rotate the secret immediately** (in our case: new Learner Lab session / new keys).
- **Generated or installed files:** `node_modules/`, build outputs (`dist/`, `backend/.aws-build/`). They are recreated by `npm run setup` and builds.
- **Personal OS files:** `.DS_Store`, `Thumbs.db`.
- **Huge binaries:** videos (keep `LocDrop-demo.mp4` out of the repo; share it via Drive or the course platform instead).

Our `.gitignore` already handles most of these. Check `git status` before every commit, and if you see something on this list, don't add it.

## 12. Cheat sheet

```bash
# Every day
git switch main && git pull            # start fresh
git switch -c feat/my-thing            # new branch
git status                             # what's going on?
git add <files>                        # stage
git commit -m "feat: what and why"     # snapshot
git push -u origin feat/my-thing       # share (then open a PR on GitHub)

# Staying in sync
git pull                               # update current branch
git pull origin main                   # bring main into my branch
git stash / git stash pop              # shelve / unshelve unfinished work

# Fixing mistakes
git restore <file>                     # discard edits (careful)
git restore --staged <file>            # unstage
git commit --amend                     # fix last commit (before push)
git revert <id>                        # undo a pushed commit safely
git merge --abort                      # back out of a conflicted merge
```

## 13. Learn more

- *Pro Git* (free book): https://git-scm.com/book. Chapters 1–3 cover everything above.
- Interactive branching tutorial: https://learngitbranching.js.org
- GitHub's own guide to pull requests: https://docs.github.com/en/pull-requests
