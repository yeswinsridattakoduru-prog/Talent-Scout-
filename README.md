# Physical AI Builder Scout

A lightweight Next.js (App Router, TypeScript, Tailwind CSS) portfolio reviewer and proof-of-work datasheet for robotics, embedded systems, and Physical AI builders.

Enter a GitHub profile/URL, a hackathon/project link, or pasted build text to generate:

1. **Proof-of-Work Scorecard (0–100)** evaluating hardware & robotics depth, shipped proof of work, stack relevance, and builder velocity—with clickable links to verified repos, files, and commits.
2. **Three grounded intro note drafts** (`Founder`, `Recruiter`, `Peer Builder`) referencing specific artifacts from the analyzed data.

## Features

- **GitHub Mode:** Skips forks, ranks and inspects up to 8 original public repositories (`git/trees`, recent commits, and README excerpts), and extracts matched stack signals alongside verified URLs.
- **Project URL Mode:** Fetches hackathon/project pages server-side, strips HTML to text, detects linked GitHub repos, and prompts for manual paste when a site is client-rendered or blocks automated requests.
- **Paste Text Mode:** Scores pasted README excerpts, build logs, or hackathon writeups directly.
- **Strict Grounding:** Structured JSON output validated against a Zod schema (`BuilderScorecardSchema`). All cited evidence URLs are checked against a server-side allowlist of fetched URLs.
- **Swiss Hardware Datasheet UI:** Light-mode editorial layout using `Plus Jakarta Sans` and `IBM Plex Mono` with tabular numerals, hairline borders, and vermilion accents.

## Detected Signal Categories

Defined in [`lib/signals.ts`](lib/signals.ts):

| Category | Examples |
| --- | --- |
| **Robotics Middleware & Sim** | `.urdf`, `.xacro`, `.sdf`, `.world`, `.mjcf`, `.usd`, `package.xml`, `CMakeLists.txt`, `launch/`, `urdf/`, `rviz/`, `ros2`, `rclcpp`, `rclpy`, `nav2`, `moveit`, `ros2_control`, `gazebo`, `isaac-sim`, `mujoco`, `foxglove`, `tf2` |
| **Autonomy & Control** | `.msg`, `.srv`, `.action`, `.params`, `Kconfig`, `px4`, `mavlink`, `mavros`, `ardupilot`, `slam`, `vio`, `ekf`, `msckf`, `mppi`, `odometry`, `path-planning` |
| **Embedded & Hardware** | `.kicad_pcb`, `.kicad_sch`, `.ino`, `.step`, `.stl`, `platformio.ini`, `sdkconfig`, `Makefile`, `firmware/`, `pcb/`, `cad/`, `stm32`, `esp32`, `micro-ros`, `freertos`, `zephyr`, `canbus`, `uart`, `spi`, `i2c`, `pwm`, `bldc`, `odrive`, `dynamixel` |
| **Teleop, Vision & Edge AI** | `.onnx`, `.engine`, `.pt`, `Dockerfile`, `webrtc`, `aiortc`, `livekit`, `gstreamer`, `jetson`, `tensorrt`, `cuda`, `opencv`, `lerobot`, `vla` |

## Local Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and configure your keys:

   ```bash
   cp .env.example .env.local
   ```

   | Variable | Required | Description |
   | --- | --- | --- |
   | `GEMINI_API_KEY` | Yes | Google Gemini API key for scorecard synthesis |
   | `GITHUB_TOKEN` | Recommended | Personal access token to raise GitHub API limits (5,000 req/hr vs. 60 req/hr unauthenticated) |
   | `GEMINI_MODEL` | No | Overrides the default model (`gemini-3.5-flash-lite`) |

3. Start the development server:

   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000).

## Build & Type Check

```bash
npx tsc --noEmit
npm run build
```

## Deploy to Vercel

1. Import this repository at [vercel.com/new](https://vercel.com/new).
2. Add `GEMINI_API_KEY` (and optionally `GITHUB_TOKEN` and `GEMINI_MODEL`) in **Environment Variables**.
3. Click **Deploy**. Vercel auto-detects Next.js with zero extra configuration.

## Project Structure

```text
app/
  api/analyze/route.ts   # Backend analysis route (GitHub, URL, pasted text + Gemini)
  globals.css            # Design tokens and light-mode base styles
  icon.svg               # Minimal robot SVG favicon
  layout.tsx             # Root layout and next/font/google typography
  page.tsx               # Main single-page UI and mode switcher
components/
  DimensionCard.tsx      # Individual 0–25 evaluation dimension card
  IntroNotesPanel.tsx    # Tone tabs and copyable intro note drafts
  LoadingSteps.tsx       # Minimal indeterminate progress indicator
  ScoreGauge.tsx         # Tabular 0–100 score readout and signal tier label
  ScorecardView.tsx      # Full technical dossier layout
lib/
  fetch-project.ts       # Server-side URL fetcher and HTML-to-text stripper
  github.ts              # GitHub REST API inspector and URL allowlist builder
  schema.ts              # Zod schema and TypeScript types
  signals.ts             # Stack signal definitions and matchers
```
