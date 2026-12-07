# Pocket Dashboard for Obsidian

Fast, local-first, iOS-polished mobile dashboard plugin for Obsidian with modular widgets, thumb-zone dock, and a native Bottom Sheet editor.

## Features

- **Zero external dependencies:** Pure TypeScript + CSS using Obsidian's native API and CSS variables (adapts cleanly to any light/dark theme).
- **iCloud-safe:** Debounced `data.json` writes (`500ms`) and atomic `.md` updates via `app.vault.process()`.
- **iOS-first UX:**
  - Non-Markdown `ItemView` (no accidental iOS keyboard popups while scrolling).
  - Thumb-zone bottom dock with `env(safe-area-inset-bottom)` and `backdrop-filter: blur(16px)`.
  - Native slide-up Bottom Sheet editor with swipe-to-dismiss on mobile (`Platform.isMobile`).
  - `≥44×44px` touch targets, tactile press feedback, and `scroll-snap` horizontal carousels.
- **5 Built-in Widgets:**
  1. **Quick Capture** — inline or Bottom Sheet capture into Inbox or today's Daily Note.
  2. **Bento Quick Launch** — 2×2 / 3×2 grid for notes, folders (with file counts), and Obsidian commands.
  3. **Continue Writing** — swipeable horizontal carousel of recently modified notes with plain-text previews.
  4. **Interactive Tasks** — uncompleted `- [ ]` tasks from Daily Note, file, or folder with instant tap-to-complete.
  5. **Activity Mini-Heatmap** — compact 28-day SVG heatmap + current streak counter.

## Development

```bash
npm install
npm test
npm run build
```

## License

MIT — © `chi-li-peppers`
