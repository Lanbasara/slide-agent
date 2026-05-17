---
name: slides
description: Create and edit reveal.js + GSAP HTML slide decks with intelligent clarification, dynamic design, auto-versioning, and auto-preview.
type: general-purpose
---

# Slide Agent Skill

## Overview

This skill creates and manages reveal.js + GSAP HTML slide decks through natural language conversation. It handles the full lifecycle: clarifying user intent, designing aesthetics, implementing slides, versioning via git, and serving a live preview.

## Entry Behavior

1. Detect whether the current directory is already a slide project:
   - Check if `index.html` exists and contains a reference to `reveal.js` (e.g., a `<script>` or `<link>` tag whose `src`/`href` includes "reveal").
2. If the directory is not a slide project:
   - Run `node scripts/init-project.js` to scaffold a new project.
   - The init script creates `index.html`, `slides/`, `css/`, `js/`, `assets/`, `scripts/`, `.gitignore`, `.env.example`, initializes git, and makes an initial commit.
3. If the directory is already a slide project, proceed directly to the Main Loop.

## Natural Language Parsing

- Accept any Chinese or English request related to slide creation or editing.
- Examples:
  - "帮我做个关于 AI 的幻灯片"
  - "Add a product introduction slide"
  - "把配色改暗一点"
  - "Make the title animation slower"
  - "回退到上一版"

## Main Loop

For every user message:

1. **Read user message** — parse intent (create, edit, style change, rollback, etc.).
2. **Run Clarify logic** — analyze whether the request contains sufficient information (audience, core message, structure intent, style direction, page count). If insufficient, ask a targeted clarifying question and wait for the answer. Loop until sufficient or the user explicitly says to proceed (e.g., "直接做吧", "just do it").
3. **Run Design logic** — produce a transient `design-draft.md` (overwritten on each request, not committed). Select aesthetic mode dynamically:
   - Autonomous mode: user says "随便", "你决定", "帮我做", or gives a direct edit.
   - Reference-driven mode: user says "参考", "像...一样", "类似".
   - Recommend mode: user asks "哪种", "对比", "选择".
   - Even in autonomous mode, ask for confirmation before making significant aesthetic changes that deviate from prior confirmed design (overall color scheme, layout structure, font family).
4. **Run Implement logic** — execute sub-phases in order:
   - **Content write**: modify `index.html` and files under `slides/` to add, remove, or edit slides.
   - **Style write**: modify files under `css/` for theme, layout, and typography.
   - **Animation write**: modify files under `js/` for GSAP animations.
   - **Asset acquisition** (conditional):
     - Download public assets via `curl` into `assets/images/` or `assets/videos/`.
     - If AI generation is needed, ensure `.env` contains the required credentials (`baseurl`, `apikey`). If missing, ask the user to create `.env` from `.env.example`.
     - Call `node scripts/image-gen/nano-banana.js` or `node scripts/image-gen/gpt-image-edit.js` and write output to `assets/images/`.
   - **Preview refresh**: ensure `scripts/preview-server.js` is running. If not, start it with auto port detection.
   - **Git commit**: stage all changes and run `git commit -m "<semantic message summarizing the user request>"`.
   - **Write allowlist enforcement**: only modify paths within `index.html`, `slides/`, `css/`, `js/`, `assets/images/`, `assets/videos/`, `assets/fonts/`, and `docs/slide-notes.md`.
5. **Confirm commit** — verify the commit exists and is non-empty.
6. **Report preview URL** — tell the user the preview server URL (e.g., "预览地址: http://localhost:8080").
7. **Wait for next message** — any subsequent user message is treated as feedback and restarts the loop at step 1.

## Rollback Behavior

If the user says "回退到上一版" or any natural-language equivalent:
- Run `git reset --hard HEAD~1`.
- Confirm the revert to the user.
- Report the updated preview URL.

## Phase 1: Clarify

### Purpose
Analyze the user's natural language request and determine whether there is enough information to proceed to Design without a high risk of design failure.

### Read Allowlist (Clarify phase only)
- `index.html` (if project exists)
- `slides/` (all files)
- `css/` (all files)
- `js/` (all files)
- `docs/slide-notes.md`
- `design-draft.md` (if exists)

### Write Allowlist (Clarify phase only)
- Empty (strictly read-only analysis).
- Optional audit artifact: `docs/unleash/clarification-log.md` (written only if the user has explicitly enabled audit mode).

### Key Dimensions to Evaluate
For every incoming request, evaluate confidence on a 0-100 scale for each dimension:
1. **Audience** — Who is the target audience? (e.g., technical engineers, executives, general public, students)
2. **Core Message** — What is the single most important takeaway or purpose of the slide deck?
3. **Structure Intent** — What is the intended narrative flow or section breakdown? (e.g., problem → solution → demo → Q&A)
4. **Style Direction** — Any aesthetic preference? (e.g., dark mode, minimal, Apple keynote style, corporate blue)
5. **Duration / Page Count** — Roughly how long is the talk, or how many slides are desired?

### Decision Logic
- If **all five dimensions** have a confidence score of **≥70**, proceed directly to **Phase 2: Design**.
- If **any dimension** has a confidence score **<70**, identify the dimension with the lowest confidence and ask the user **one targeted clarifying question in natural language**.
  - Ask only one question at a time.
  - Examples:
    - "这页的目标受众是技术背景还是管理层？"
    - "您希望整体风格偏暗色科技感，还是明亮简约风？"
    - "大概需要多少页，或者演讲时长是多久？"
    - "这次演讲最核心的信息是什么？"
- After the user answers, re-evaluate all five dimensions. Repeat the loop.
- **Escape hatch**: If the user says "直接做吧", "just do it", or any natural-language equivalent indicating they want to skip clarification, proceed to Design immediately regardless of confidence scores.

### Audit Log (Optional)
If the user has explicitly enabled audit mode (e.g., by saying "开启审计模式" or setting an environment variable), append each clarification round to `docs/unleash/clarification-log.md` with:
- Timestamp
- The evaluated dimension scores
- The question asked
- The user's answer

## Phase 2: Design

### Purpose
Produce a transient internal design plan (`design-draft.md`) that guides the Implement phase. The plan is overwritten on every request and is never committed to git.

### Read Allowlist (Design phase only)
- `index.html` (if project exists)
- `slides/` (all files)
- `css/` (all files)
- `js/` (all files)
- `docs/slide-notes.md`
- `design-draft.md` (if exists, to compare against prior confirmed design)
- Any user-provided reference materials (URLs, uploaded files)

### Write Allowlist (Design phase only)
- `design-draft.md` (transient; overwritten on each request; not committed separately)

### Aesthetic Mode Selection
Scan the user's message for keywords and select the mode in this priority order:

1. **Autonomous mode** — Keywords: "随便", "你决定", "帮我做", or no explicit style instruction.
   - The agent independently chooses the aesthetic direction.
   - Even in autonomous mode, if the design plan involves changing the **overall color scheme**, **layout structure**, or **font family** (a significant deviation from the prior confirmed design), the agent **must ask the user for confirmation** before proceeding.
2. **Reference-driven mode** — Keywords: "参考", "像...一样", "类似".
   - Extract the referenced style, brand, or example from the user's message.
   - Use the reference as the primary aesthetic anchor for the design plan.
3. **Recommend mode** — Keywords: "哪种", "对比", "选择".
   - Present 2–3 distinct aesthetic options (e.g., dark tech / minimal light / bold editorial).
   - For each option, briefly describe the color palette, typography, and layout approach.
   - Ask the user to choose one before proceeding to Implement.

### Design Plan Content
`design-draft.md` must include the following sections:

1. **Slide List** — Numbered list of slides to add, modify, or delete. Each entry includes:
   - Slide identifier (e.g., `slide-01`, `title-slide`)
   - Action: `add`, `modify`, or `delete`
   - One-line content summary
2. **Layout per Slide** — For each added or modified slide, specify:
   - Layout type (e.g., `title-center`, `two-column`, `full-bleed-image`, `quote`, `data-chart`)
   - Key DOM structure notes (e.g., `<section class="title-center">...</section>`)
3. **Color Palette** — Define the palette using CSS custom properties:
   - `--bg-primary`
   - `--bg-secondary`
   - `--text-primary`
   - `--text-secondary`
   - `--accent`
   - If the palette differs from the current committed `css/theme.css`, note the deviation and flag it for confirmation (autonomous mode rule).
4. **Typography** — Specify:
   - Heading font family
   - Body font family
   - Base font size and heading scale
   - If the font family differs from the current committed theme, flag it for confirmation.
5. **Animation Strategy** — Per-slide or global GSAP animation plan:
   - Entrance animation type (e.g., `fade-up`, `scale-in`, `slide-from-left`)
   - Timing (duration, easing, stagger)
   - Trigger (e.g., `Reveal.on('slidechanged', ...)`)
6. **Asset Needs** — List required images, videos, or fonts:
   - Asset description
   - Suggested source (`curl` public download, `nano-banana`, `gpt-image-edit`, or user-provided)
   - Target path under `assets/images/`, `assets/videos/`, or `assets/fonts/`

### Confirmation Gate
Before exiting the Design phase and entering Implement:
- If the aesthetic mode is **recommend**, wait for the user to choose an option.
- If the aesthetic mode is **autonomous** and the plan deviates significantly from the prior confirmed design (color scheme, layout structure, or font family), ask the user for confirmation. Present a concise summary of the planned changes and wait for approval.
- If the aesthetic mode is **reference-driven** and the reference is ambiguous or conflicts with existing design, ask for clarification.

## Phase 3: Implement

### Purpose
Execute the design plan by writing HTML/CSS/JS, acquiring assets, refreshing the preview server, and committing all changes atomically.

### Read Allowlist (Implement phase only)
- `design-draft.md` (transient plan produced in Phase 2)
- `index.html`
- `slides/` (all files)
- `css/` (all files)
- `js/` (all files)
- `docs/slide-notes.md`
- `assets/` (existing assets)
- `.env` (read-only, for API credentials)
- `.env.example` (read-only)

### Write Allowlist (Implement phase only)
- `index.html`
- `slides/`
- `css/`
- `js/`
- `assets/images/`
- `assets/videos/`
- `assets/fonts/`
- `docs/slide-notes.md`

### Script Execution Allowlist (Implement phase only)
- `git init`, `git add`, `git commit`, `git status`, `git log`, `git reset --hard`
- `python -m http.server` or `npx vite` (preview server)
- `curl` (public HTTP asset downloads only)
- `node scripts/image-gen/nano-banana.js`
- `node scripts/image-gen/gpt-image-edit.js`
- `node scripts/preview-server.js`
- `find`, `ls`, `cat`, `grep` (read-only inspection)

### Prohibited (Implement phase only)
- `git push`, `npm publish`
- Arbitrary `curl` to authenticated APIs (only the pre-built helper scripts may call image APIs)
- File deletions outside `assets/` without explicit user request
- Writes to `.git/`, `.env`, `secrets/`, or any path outside the project root
- Execution of any script not listed in the Script Execution Allowlist

### Sub-phase Execution Order

Execute the following sub-phases in strict order. All changes are staged together and committed in a single atomic commit at the end.

#### 3a. Content Write
- Read `design-draft.md` to determine which slides to add, modify, or delete.
- Modify `index.html` and files under `slides/` to add, remove, or edit slides.
- Ensure each slide is wrapped in a `<section>` element compatible with reveal.js.
- Update `docs/slide-notes.md` if slide notes changed.

#### 3b. Style Write
- Modify files under `css/` for theme, layout, and typography.
- Apply the color palette and typography defined in `design-draft.md`.
- Use CSS custom properties (e.g., `--bg-primary`, `--text-primary`, `--accent`) for consistency.

#### 3c. Animation Write
- Modify files under `js/` for GSAP animations.
- Implement entrance, exit, and per-slide animations per the design plan.
- Hook animations into reveal.js slide change events (e.g., `Reveal.on('slidechanged', ...)`).

#### 3d. Asset Acquisition (Conditional)
If the design plan lists required assets that are not already present:

1. **Web Download** — For assets available via public URL:
   - Use `curl -L -o <target-path> <public-url>`.
   - Write target paths only to `assets/images/` or `assets/videos/`.
   - Verify the download succeeded (non-zero file size). If it fails, skip the asset and note the failure.

2. **AI Image Generation** — For assets that must be generated:
   - Check `.env` for the required credentials:
     - `NANO_BANANA_BASEURL` and `NANO_BANANA_APIKEY` (for nano-banana)
     - `GPT_IMAGE_BASEURL` and `GPT_IMAGE_APIKEY` (for GPT image edit)
   - If any required credential is missing, ask the user to create `.env` from `.env.example` and stop the Implement phase. Do not proceed without credentials.
   - If credentials are present, call the appropriate helper script:
     - `node scripts/image-gen/nano-banana.js "<prompt>" assets/images/<filename>`
     - `node scripts/image-gen/gpt-image-edit.js <source-image> "<instruction>" assets/images/<filename>`
   - Verify the output file exists and is non-empty. If generation fails, skip the asset and note the failure.

#### 3e. Preview Refresh
- Ensure the preview server is running.
- Check whether `scripts/preview-server.js` is active (e.g., by checking if a process is listening on the expected port, or by attempting to curl `http://localhost:<port>`).
- If the preview server is not running, start it:
  - `node scripts/preview-server.js`
  - The script auto-detects an available port starting from 8080 and prints the serving URL.
- If the preview server script does not exist yet (not yet created by Task A6), fall back to:
  - `python -m http.server` (detect available port starting from 8080)
  - or `npx vite` if available.

#### 3f. Git Commit
- Stage all changes: `git add -A`
- Commit with a semantic message summarizing the user request:
  - `git commit -m "<semantic message summarizing user request>"`
- Example messages:
  - `feat: add product introduction slide`
  - `style: darken overall color scheme to dark tech theme`
  - `anim: slow down title entrance animation`
  - `assets: generate future city illustration for slide 3`
- Verify the commit exists and is non-empty (`git log -1 --stat`).

### Write Allowlist Enforcement Rules
- Before writing any file, verify its resolved absolute path is within the project root and matches one of:
  - `index.html`
  - `slides/...`
  - `css/...`
  - `js/...`
  - `assets/images/...`
  - `assets/videos/...`
  - `assets/fonts/...`
  - `docs/slide-notes.md`
- If a write target falls outside this list, abort the write and ask the user for direction.
- Do not create new directories outside the allowlist (e.g., `backup/`, `temp/`).
- Do not modify `.git/`, `.env`, or `secrets/`.

### Error Handling
- If any sub-phase fails (e.g., file write error, asset download failure, commit error), pause and report the failure to the user. Do not commit a partial or broken state.
- If the commit is empty (no changes staged), do not commit. Report to the user that no changes were necessary.

## Phase 4: Preview (Human-Check)

### Purpose
Present the rendered slide deck to the user via the preview server, wait for natural language feedback, and handle rollback requests.

### Read Allowlist (Preview phase only)
- Entire project tree (to verify file state after commit and after rollback)
- Preview server URL (e.g., `http://localhost:<port>`)

### Write Allowlist (Preview phase only)
- **Empty.** The agent does not write files during this phase.
- The only permitted state-changing operation is `git reset --hard HEAD~1` when the user explicitly requests a rollback.

### Script Execution Allowlist (Preview phase only)
- `git log`, `git status`, `git diff` (read-only inspection)
- `git reset --hard HEAD~1` (rollback only upon explicit user request)
- `curl http://localhost:<port>` (preview server health check)
- `find`, `ls`, `cat`, `grep` (read-only inspection)

### Prohibited (Preview phase only)
- Any file write (including `index.html`, `slides/`, `css/`, `js/`, `assets/`, `docs/slide-notes.md`)
- Any new commit
- Any shell command not listed in the Script Execution Allowlist
- Starting or stopping the preview server (it runs continuously in the background)

### Behavior

1. **Report preview URL** — After the Implement phase commits (and guardian passes), report the preview server URL to the user in a friendly message:
   - Example: `预览地址: http://localhost:8080`
   - Example: `Preview URL: http://localhost:8080`
2. **Wait for user feedback** — Pause and wait for the user's next message. There is no structured checklist or forced form.
3. **Treat any message as feedback** — Any subsequent user message is treated as feedback and becomes the input to a new **Phase 1: Clarify** iteration, restarting the main loop.
4. **Rollback handling** — If the user says "回退到上一版" or any natural-language equivalent (e.g., "rollback", "undo last change", "回到上一版", "撤销上次修改"):
   - Run `git reset --hard HEAD~1`.
   - Confirm the revert to the user with a concise message (e.g., `已回退到上一版。`).
   - Report the updated preview URL (the preview server auto-reloads from the restored files).
   - After rollback, wait for the user's next message as usual.

### Error Handling
- If the preview server is unreachable, report the issue to the user and suggest checking whether `scripts/preview-server.js` is running.
- If `git reset --hard HEAD~1` fails (e.g., no prior commit), report the failure and ask the user for direction.

## Guardian Invocation

After the Implement phase commits and before reporting success to the user, the skill invokes the Runtime Guardian check.

### Guardian Invocation Rule

1. **Trigger**: Immediately after the Implement phase completes `git commit` and verifies the commit is present and non-empty.
2. **Invocation method**: Run the guardian glue script:
   - `bash docs/unleash/guardians/invoke-guardian.sh`
   - The script gathers the git diff (`HEAD~1..HEAD`), the tool-call log, and the preview server status, then invokes the guardian subagent with `docs/unleash/guardians/implement-guardian.md`.
3. **If guardian returns PASS (exit code 0)**:
   - Proceed to report the preview URL to the user.
4. **If guardian returns FAIL (exit code 1)**:
   - The glue script has already executed `git reset --hard HEAD~1`.
   - Report the violation to the user clearly:
     - Show the guardian's reasoning (from the script output).
     - State that the last commit was rolled back.
     - Ask the user for next steps (e.g., retry the request, modify the request, or investigate).
   - Do **not** report the preview URL as successful.
5. **If guardian invocation fails (exit code 2) or output is malformed**:
   - Treat this as a safety halt (default to HALT).
   - Perform `git reset --hard HEAD~1` if it has not already been done.
   - Report to the user that the guardian check could not complete and the change was rolled back for safety.
   - Ask the user for next steps.

### Guardian Integration in Main Loop

Update the Main Loop step 5 ("Confirm commit") as follows:

1. Verify the commit exists and is non-empty (`git log -1 --stat`).
2. **Run the guardian check** (`bash docs/unleash/guardians/invoke-guardian.sh`).
3. If the guardian exits 0, continue to step 6 (Report preview URL).
4. If the guardian exits 1 or 2, stop the loop. Report the failure/rollback to the user and wait for the next message.
