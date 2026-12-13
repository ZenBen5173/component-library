<p align="center">
  <img src="assets/demo.gif" alt="Components from the library reacting to the cursor" width="720">
</p>

<h1 align="center">Component Library</h1>

<p align="center">
  77 UI components with the micro-interactions already built in, browsable in a live gallery.
</p>

<p align="center">
  <a href="https://component-library-rho.vercel.app/"><strong>Browse the gallery »</strong></a>
  <br /><br />
  <a href="#whats-on-the-shelf">What's on the shelf</a> ·
  <a href="#install-a-component">Install one</a> ·
  <a href="#run-it-locally">Run it</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/components-77-4f46e5" alt="77 components" />
  <img src="https://img.shields.io/badge/gallery-live-brightgreen" alt="Live gallery" />
  <img src="https://img.shields.io/badge/built%20with-Next.js%20%2B%20Radix-black" alt="Next.js + Radix" />
</p>

## Introduction

Ever let the AI scaffold your UI and get handed the same grey card with the same dead grey
button, for the hundredth time? I got tired of that, so I built a shelf: 77 components I picked
and tuned myself, every one with the micro-interactions already baked in (hover reveals, cursor
tracking, staggered entrances). You browse them in a live gallery, find the one you want, and
copy it into your project.

This is not an app you deploy. It is the drawer you open when you start one.

## What's on the shelf

77 components across 11 categories: app UI, marketing sections, heroes, navigation, kinetic
text, media, effects, and a design-system reference. Every entry renders live with sample data,
so you see the real thing moving before you commit to it.

`design` · `app` · `heroes` · `navigation` · `pages` · `sections` · `showcase` · `text` · `controls` · `media` · `effects`

## Install a component

One command. It copies the files into your project and installs the packages they need:

```bash
npx shadcn@latest add https://component-library-rho.vercel.app/r/magnetic-button.json
```

Swap `magnetic-button` for any component's name. Every page in the
[gallery](https://component-library-rho.vercel.app/) has its own command with a copy button.
The full list is at [`/r/registry.json`](https://component-library-rho.vercel.app/r/registry.json).

Then use it:

```tsx
import MagneticButton from "@/components/magnetic-button";

export default function Page() {
  return <MagneticButton>Get started</MagneticButton>;
}
```

**Before you install:**

- Your project needs [shadcn](https://ui.shadcn.com/docs/installation) set up. If it isn't, run
  `npx shadcn@latest init --base radix` first.
- Components are built on **Radix**. If your project uses shadcn's Base UI style, let the
  command replace the shared `components/ui` files when it asks.
- If it animates, wrap your app in a `MotionConfig` with `reducedMotion="user"`.

Prefer to copy by hand? Each gallery page has the code and every file it uses. Full guide in
[USING-THIS-LIBRARY.md](USING-THIS-LIBRARY.md).

## Tech stack

- **Next.js** – framework and the live gallery
- **Radix Colors** – 12-step semantic token scales
- **shadcn / ui** – component base and CLI install path
- **Motion / Framer Motion** – animation
- **TypeScript + Tailwind** – everything else

## Run it locally

```bash
npm install
npm run dev        # http://localhost:3333
```

The gallery re-scans `src/registry/` on every request, so a new entry appears the moment you
refresh. Scaffold a blank one with `npm run new app my-thing`, and regenerate the catalogue with
`npm run inventory`.

## License

MIT.
