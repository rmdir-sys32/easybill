# Round 2 — Judging and Submission Brief

Structured from the hackathon brief, submission instructions, and FAQ text supplied in chat. This document records those requirements and tracks what is verified in this repository.

## 1. Challenge brief

Build a **voice-first product** that lets people complete by speaking a task they commonly do today by typing, tapping, or filling out forms.

- Choose a real problem within one eligible theme.
- Extend the Round 1 idea or start a new one.
- Submit a working prototype. It does not need to be a complete product.
- The main task must accept voice input from end users. A voice-first interface is required.
- Write your own code during the hackathon (**about 300 lines or more**); a starter template with only small changes will not pass.

### Themes shown in the brief

- Public infrastructure and civic services
- Healthcare access

The copied page also lists **Inclusive education**, **Livelihoods and small business**, and **Everyday access for all** nearby. The supplied text does not explain whether these are additional themes, tracks, or categories; confirm this from the official rules before choosing one.

## 2. How entries are evaluated

Each entry is scored against fixed criteria on its own. Entries are ranked only after scoring; they are not scored directly against one another.

| Criterion | What judges consider |
| --- | --- |
| Idea and impact | How many people the problem affects, how pressing it is, and how the team plans to reach those people. |
| Voice-first product | Whether the product's main task is actually performed through voice input. |
| Working build and code | Whether the prototype works and the submitted code is the team's work (~300+ lines). |
| Consistency of submission | Whether the deck, source code, video, and app describe the same product. |
| Optional live link | A working deployed link adds a small bonus (not having one never counts against you). |

## 3. Required submissions

### 3.1 Public GitHub repository ("Your code on GitHub")

Judges start the app directly from this code. If it does not start, the build cannot move ahead:

- Keep the GitHub repository **public** so judges can open it.
- Include a Docker Compose file (`docker-compose.yml` / `docker-compose.yaml`) so the app starts with `docker compose up`.
- Expose the app on a port in Docker Compose (for example `ports: - "3000:3000"`). Opening that port must show the app itself, not a default server page.
- Start and show the main screen **without requiring a `.env` file or real secret keys** (like OpenAI or Google keys). Judges do not add keys; if a feature needs one, it may show a **“key not set”** message.
- Do not commit real secrets or API keys.
- If the app uses environment variables, include a `.env.example` listing them with placeholder values.
- Write **~300+ lines** of original code during the hackathon.
- *Tip:* Ask a friend to clone the repo from GitHub and start it; if it works for them, it will work for the judges.

### 3.2 YouTube demo video

- Upload a **public or unlisted** video.
- Maximum length: **3 minutes**.
- Show the product working.

### 3.3 Pitch deck (PDF)

Judges read the **words** in the deck rather than the pictures, so write key points as clear text covering:

- **Problem and solution:** Who has the problem and how your product solves it.
- **Who it is for:** Who your intended users are and how many of them there could be.
- **What it depends on:** The voice tools, AI models, or other services used, and what happens if they get costly or stop working.
- **Launch plan:** How you will reach your first users and grow.

### 3.4 Live link (optional)

- A self-hosted, publicly accessible link where anyone can try the product.
- Gives a small judging bonus if it works; omitting it never counts against you.

## 4. Prototype requirement

The minimum stated requirement is a **working, voice-first prototype**: end users give input by voice to perform the product's main task. A full production product is not required.

The supplied FAQ text does not state a specific accuracy threshold, required language or accent coverage, or whether voice must be processed in real time. It does say the video must show the product working; whether that interaction must be live is not answered in the supplied text.

## 5. Round 1 and schedule information shown

- Round 1: complete; all three activities passed (Idea done, Prompt passed, Impact passed).
- Entry: locked after the first Round 1 submission; shown as playing solo.
- Round 2 starts: November 27.
- Build submission closes: Monday, November 30.
- Round 1 activities close: November 30.
- Round 2 results / finale shortlist: December 2.
- Finale on campus: December 13.

The year and timezone are not present in the supplied schedule excerpt.

## 6. FAQ items present but not answered in the supplied text

The source text lists these questions without including their answers:

- If there are two ideas, how should the team choose which one to submit?
- Is there a common Round 2 problem statement?
- Must the Round 2 idea continue the Round 1 idea?
- Is Round 1 participation required, and do Round 1 scores count?
- Who should submit for Round 2?
- What does Round 3 involve?
- Are there accuracy, language, or accent expectations for voice input?
- Is any programming language or technology stack required or restricted?
- Is there a specific Docker Compose template?
- Can a submission be fixed and resubmitted if `docker compose up` fails?
- How long must the public repository remain public?
- How long must a deployed link remain live, and may it require login?
- Must the video show a live voice interaction?

Do not treat these as resolved until confirmed in the official rules or organizer FAQ.

## 7. Submission alignment checklist (repo-verified)

- [x] **Docker Compose setup & port exposure:** `docker-compose.yaml` exists at the repo root, exposes `client` on `3000:3000` (rendering `client/app/page.tsx`, the EasyBill app) and `backend` on `8000:8000`, and starts without a `.env` file (`POSTGRES_PASSWORD` has a `:-easybill-dev-password` default). *(Note: confirm `docker compose up` works cleanly in a fresh clone.)*
- [x] **No secrets required or committed:** No API keys are required to start or open the main screen, `.gitignore` excludes `.env` / `.env.*` (except `!.env.example`), and `git ls-files "*env*"` shows only `.env.example` files tracked.
- [x] **`.env.example` with placeholders:** Present in `backend/.env.example` (`replace-me` placeholder) and `client/.env.example`.
- [x] **Original code volume (~300+ lines):** Verified `1,844` lines of TS/TSX (`client/app`, `components`, `lib`, `hooks`) and `1,148` lines of Python (`backend/app`, `migrations`).
- [ ] **Voice-first core task in prototype:** `toggleVoice()` in `client/app/checkout/page.tsx` currently only toggles a UI state and displays `"Voice mode ready. Speak through Wispr Flow or type below."` — in-app voice capture/speech-to-text is not yet implemented in code.
- [ ] **Public GitHub repository:** Remote is `https://github.com/rmdir-sys32/easybill.git` — confirm on GitHub that repository visibility is **Public**.
- [ ] **Eligible theme confirmed:** Confirm in official rules whether *Livelihoods and small business* is an eligible Round 2 theme.
- [ ] **YouTube demo video:** User reports that it is uploaded. Verify public/unlisted access, length ≤ 3 minutes, and that it demonstrates the working voice-first task.
- [ ] **Pitch deck PDF:** A PDF is present in the workspace. Verify it covers the problem & solution, intended users & market size, voice dependencies and cost/outage fallback, and a concrete launch plan.
- [ ] **Submission consistency:** Deck, source code, video, and app all describe the same product.
- [ ] **Live link (optional):** Deployed, publicly accessible, and working when submitted.
