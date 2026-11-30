# Round 2 — Judging and Submission Brief

Structured from the hackathon brief and FAQ text supplied in chat. This document records those requirements; it does not add interpretations where the supplied text is incomplete.

## 1. Challenge brief

Build a **voice-first product** that lets people complete by speaking a task they commonly do today by typing, tapping, or filling out forms.

- Choose a real problem within one eligible theme.
- Extend the Round 1 idea or start a new one.
- Submit a working prototype. It does not need to be a complete product.
- The main task must accept voice input from end users. A voice-first interface is required.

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
| Working build and code | Whether the prototype works and the submitted code is the team's work. |
| Consistency of submission | Whether the deck, source code, video, and app describe the same product. |
| Optional live link | A working deployed link adds a small bonus. |

## 3. Required submissions

### 3.1 Public GitHub repository

- The repository must be public.
- The app must start with `docker compose up`.
- It must open its main screen without requiring a `.env` file or real API keys.
- Do not commit real secrets or API keys.
- Include a `.env.example` listing every environment variable with placeholder values.
- If a feature requires a key that is not configured, it may show **“key not set”**.

### 3.2 YouTube demo video

- Upload a public or unlisted video.
- Maximum length: 3 minutes.
- Show the product working.

### 3.3 Pitch deck

Submit a PDF covering:

- The problem
- The intended users
- What the solution depends on
- The launch plan

### 3.4 Live link (optional)

A working deployed product link is optional and gives a small judging bonus.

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

## 7. Submission alignment checklist

- [ ] The chosen problem fits a confirmed eligible theme.
- [ ] The core task is completed through voice input in the working prototype.
- [ ] The public repository starts with `docker compose up` and opens the main screen without secrets.
- [ ] `.env.example` documents all environment variables using placeholders only.
- [ ] The video is at most 3 minutes and demonstrates the working product.
- [ ] The pitch deck PDF covers the problem, users, dependencies, and launch plan.
- [ ] The deck, code, video, and app all describe the same product.
- [ ] Any optional deployed link is accessible and working when submitted.
