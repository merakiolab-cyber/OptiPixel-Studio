# OptiPixel Studio - Project Memory & Changelog

This document acts as the persistent memory and architectural registry for OptiPixel Studio across AI sessions and development cycles.

---

## 🧠 System Architecture & Context

### Core Technology Stack
- **UI Framework**: React 19 (`react`, `react-dom`)
- **Language**: TypeScript 5.8+ (Strict mode)
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`, `autoprefixer`)
- **Animation**: Motion (`motion`)
- **Icons**: Phosphor Icons (`@phosphor-icons/react`)
- **Archive Generation**: JSZip (`jszip`)
- **Build Tool**: Vite 6+
- **Desktop Runtime**: Tauri v2 (Rust 2024 edition, WebView2 on Windows 11)

### Directory Structure & Responsibilities
```
Optipixel-Studio/
├── src/
│   ├── assets/              # Static visuals and preview images
│   ├── components/          # Modular React components (<250 LOC each)
│   │   ├── ComparisonModal.tsx  # Side-by-side or split visual comparison
│   │   ├── ConfirmDeleteModal.tsx # Safe deletion modal confirmation
│   │   ├── ControlPanel.tsx     # Format, quality, resize controls & batch actions
│   │   ├── ConversionIndicator.tsx # Progress feedback during batch processing
│   │   ├── DropZone.tsx         # Drag & drop upload area with click fallback
│   │   ├── Header.tsx           # Application header with actions and stats
│   │   ├── ImageCard.tsx        # Individual image card with action controls
│   │   └── SummaryStats.tsx     # Space savings, aggregate file size metrics
│   ├── utils/
│   │   └── converter.ts     # HTML5 Canvas client-side conversion logic
│   ├── App.tsx              # Main state container and coordinator
│   ├── index.css            # Tailwind directives and custom theme styles
│   ├── main.tsx             # React DOM entry point
│   └── types.ts             # TypeScript definitions for image models & options
├── src-tauri/               # Tauri v2 native Windows 11 shell
│   ├── capabilities/        # Security capability declarations
│   ├── icons/               # Windows icon assets (.ico, .png)
│   ├── src/                 # Rust entry point (main.rs, lib.rs)
│   ├── Cargo.toml           # Rust package configuration
│   └── tauri.conf.json      # Tauri app configuration & security CSP
├── GEMINI.md                # Agent & Project Guidelines
├── CHANGELOG.md             # Project Memory and change log (This file)
├── package.json             # NPM package scripts & dependencies
└── vite.config.ts           # Vite bundler configuration
```

### Core Architecture Patterns
1. **100% In-Browser & Local Canvas Processing**:
   - Conversions (`WebP`, `JPEG`, `PNG`) run strictly using HTML5 Canvas (`drawImage`, `toBlob`).
   - Resizing modes supported: `Original`, `Width Only`, `Height Only`, `Custom WxH`, `Percentage Scale`, `Fit Within Max Bounds`.
   - Quality control slider (`1% - 100%`).
2. **Batch Compression & Zip Export**:
   - Multiple files processed sequentially or in small asynchronous batches to keep the UI at 60 FPS.
   - JSZip generates archives directly in memory.
3. **Memory Lifecycle**:
   - Generated Blob URLs are tracked and released via `URL.revokeObjectURL()` upon file clearance or component unmount.

---

## 📜 Version History & Context Log

### [1.1.0-win11] - 2026-10-30: Windows 11 Desktop Adaptation & Context Memory
- **App Icon & Branding**:
  - Created high-resolution vector brand icon (`public/icon.svg`) matching the app's 4x4 digital pixel matrix in emerald/mint hues (`#3ECF8E`, `#6EE7B7`, `#A7F3D0`) with subtle ambient glow and dark Fluent squircle chassis.
  - Linked SVG favicon into `index.html`.
  - Generated full multi-resolution icon bundle (`icon.ico`, `icon.png`, `Square*Logo.png`, `icon.icns`) via Tauri CLI.
- **Rules & Memory**:
  - Initialized `GEMINI.md` establishing Windows 11 Fluent UX standards, strict typing, security baselines, and token efficiency guidelines.
  - Created `CHANGELOG.md` as the unified project memory.
- **Desktop Build Integration**:
  - Integrated **Tauri v2** for Windows 11 desktop packaging.
  - Added scripts: `npm run desktop:dev`, `npm run desktop:portable`, and `npm run desktop:build`.
  - Configured strict Content Security Policy (`CSP`) and non-elevated (`currentUser`) NSIS installer specs.
  - Configured window properties: minimum dimensions (900x600), default size (1280x820), centered start, native Windows 11 frame.
  - Verified compilation: standalone release executable generated with embedded brand icon at `src-tauri/target/release/optipixel-studio.exe` (~3.3 MB).

### [1.0.0] - 2026-10-10: Initial Web Release (GitHub merakiolab-cyber/OptiPixel-Studio)
- Complete client-side image converter and pixel resizer.
- WebP, JPEG, and PNG conversion with real-time compression estimation.
- Side-by-side modal comparison before/after conversion.
- Batch processing, individual downloads, and ZIP archive packaging.
- Dark mode modern UI with Tailwind CSS and responsive layout.

---

## 🎯 Next Steps & Future Enhancements
- [ ] Add Windows 11 Mica / Acrylic backdrop integration via Tauri window effects.
- [ ] Custom Fluent Titlebar with native Windows 11 Snap Layout support (`WM_NCHITTEST`).
- [ ] Batch drag-and-drop directly from Windows Explorer into desktop window.
- [ ] Native file save dialogs via Tauri dialog plugin (`@tauri-apps/plugin-dialog`) as an optional enhancement over browser downloads.

