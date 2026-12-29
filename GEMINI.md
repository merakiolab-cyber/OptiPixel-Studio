# OptiPixel Studio - Project Rules & Guidelines

## 1. Project Overview & Philosophy
OptiPixel Studio is a high-performance, 100% private, client-side image converter and pixel resizer targeting modern Windows 11 desktop environments and modern web browsers.
- **Privacy First**: All image transformations, resizing, canvas drawing, and compression happen entirely locally in memory. No external API keys, telemetry, or remote processing.
- **Platform Focus**: Optimized for Windows 11 (Build 22000+) using Tauri v2 native shell integration, Fluent UX conventions, and React 19 + Tailwind CSS v4 frontend.

---

## 2. Windows 11 Standards & Fluent UX
- **Geometry & Depth**: Adhere to Windows 11 Fluent Design (rounded corners, standard padding, subtle elevation, translucent/acrylic surfaces where appropriate).
- **Theme Adaptability**: Provide seamless support for Dark Mode, Light Mode, and high-contrast readability.
- **Performance Budget**:
  - Zero UI-Thread blocking. All canvas and heavy zip/blob operations must yield to the event loop or use async chunking/workers.
  - Cold startup latency must be minimized. Avoid unnecessary preloads or heavy static assets on boot.
- **Desktop Window Management**:
  - Support Windows 11 Snap Layouts properly.
  - Safe desktop lifecycle handling (proper teardown of object URLs and event listeners).

---

## 3. Architecture & Code Hygiene
- **Strict Typing**: TypeScript without implicit `any`. All props, events, image metadata, and conversion options must have explicit interfaces or type aliases in `src/types.ts`.
- **Modularity & File Length**:
  - Keep components modular, focused, and under 250 lines of code.
  - Separate business logic (e.g. `src/utils/converter.ts`) from UI layout components.
- **Error Handling**:
  - Never silence errors with empty `catch` blocks.
  - Present user-friendly toasts or UI error states for invalid file types or failed conversions.
- **Minimal Diffs**:
  - When editing existing code, produce minimal targeted diffs. Do not rewrite whole files unnecessarily.

---

## 4. Security Baseline
- **Least Privilege**: The desktop application runs strictly under standard user privileges (`currentUser` installMode, no UAC admin elevation).
- **Strict Content Security Policy (CSP)**:
  - Disallow inline script injection or external script loading.
  - Disallow unparameterized shell spawning or unsafe IPC.
- **Object URL & Memory Safety**: Revoke blob URLs (`URL.revokeObjectURL`) when images are removed or replaced to prevent heap bloat.

---

## 5. Desktop Build & Runtime Toolchain
- **Frontend**: Vite + React 19 + TypeScript + Tailwind CSS v4.
- **Desktop Wrapper**: Tauri v2 (`@tauri-apps/cli`, Rust 2024 edition).
- **NPM Scripts**:
  - `npm run dev` - Web development server (port 3000)
  - `npm run build` - Production frontend compilation
  - `npm run desktop:dev` - Live Tauri desktop development mode
  - `npm run desktop:portable` - Builds a standalone `.exe` without installer
  - `npm run desktop:build` - Builds the full Windows NSIS installer

