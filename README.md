# Slide Agent

A Claude Code plugin that creates and manages reveal.js + GSAP HTML slide decks through natural language conversation. No design tools, no manual HTML editing — just describe what you want, and the agent handles layout, styling, animation, asset acquisition, versioning, and live preview.

> **Constraint as the path to freedom.** Built with the Unleash methodology.

## Features

- **Natural language interface** — "Make a dark-themed AI introduction deck, about 8 slides"
- **Intelligent clarification** — the agent asks targeted questions when your intent is ambiguous (audience, style, duration)
- **Dynamic aesthetic design** — autonomously picks styles, recommends options, or follows your references
- **Auto-versioning** — every edit is a `git commit`; rollback with "revert to previous version"
- **Live preview** — auto-detected local HTTP server (Vite preferred, Python fallback)
- **AI image generation** — built-in wrappers for Nano Banana Pro and GPT Image Edit
- **GSAP animations** — entrance presets (fade-up, scale-in, blur-in, etc.) hooked into reveal.js slide changes

## Installation

### Via Marketplace (recommended)

If your Claude Code is configured with the `lanbasara` marketplace:

```
/plugin install slide-agent@lanbasara
```

Or browse via `/plugin > Discover`.

### Manual Install

Clone this repository into your Claude Code skills directory:

```bash
git clone https://github.com/Lanbasara/slide-agent.git ~/.claude/plugins/cache/lanbasara/slide-agent/0.1.0
```

Then add to `~/.claude/settings.json`:

```json
{
  "enabledPlugins": {
    "slide-agent@lanbasara": true
  }
}
```

## Quick Start

1. Create an empty directory for your slide deck.
2. Tell Claude what you want:
   > "帮我做个关于 AI 趋势的幻灯片，暗色科技风格，大概 10 页"
3. The agent will scaffold the project, generate content, and start a live preview.
4. Iterate with natural language feedback:
   > "把第三页改成两列布局"
   > "标题动画放慢一点"
   > "回退到上一版"

## Architecture

```
┌─────────┐   ┌─────────┐   ┌─────────┐   ┌─────────┐
│ Clarify │ → │ Design  │ → │Implement│ → │ Preview │
│ 澄清意图 │   │ 设计稿   │   │ 生成代码 │   │ 人工审核 │
└─────────┘   └─────────┘   └─────────┘   └─────────┘
     ↑__________________________________________│
              （用户反馈循环）
```

- **Clarify** — evaluates 5 dimensions (audience, core message, structure, style, duration) and asks targeted questions.
- **Design** — produces a transient `design-draft.md` with color palette, typography, animation strategy, and asset needs.
- **Implement** — writes HTML/CSS/JS, downloads/generates assets, refreshes preview, commits to git.
- **Preview** — human reviews in browser; any feedback restarts the loop at Clarify.

## Project Structure

```
slide-agent/
├── .claude-plugin/
│   └── plugin.json
├── skills/
│   └── slides/
│       └── SKILL.md          # Core skill definition
├── scripts/
│   ├── init-project.js       # Scaffold a new slide project
│   ├── preview-server.js     # Launch local preview server
│   └── image-gen/
│       ├── nano-banana.js    # Nano Banana Pro image generation
│       └── gpt-image-edit.js # GPT Image Edit wrapper
├── templates/
│   └── slide-project/        # Starter template with reveal.js + GSAP
├── docs/
│   └── unleash/guardians/    # Runtime guardian for Implement phase
└── README.md
```

## Requirements

- **Node.js** (for `init-project.js`, `preview-server.js`, and image generation scripts)
- **Git** (for auto-versioning)
- **Python 3** (fallback preview server if Vite is not available)
- **Vite** (optional, preferred preview server)

For AI image generation, create `.env` from `.env.example` and add your API keys.

## License

MIT
