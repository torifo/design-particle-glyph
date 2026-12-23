[日本語](./README.md) ・ [**English**](./README.en.md)

# GPU Particle Glyph (design-particle-glyph)

<!-- tech-stack:start (auto-generated) -->
<p align="center">
  <img src="https://img.shields.io/badge/WebGL2-990000?style=for-the-badge&logo=webgl&logoColor=white" alt="WebGL2">
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" alt="JavaScript">
  <img src="https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="HTML5">
</p>
<!-- tech-stack:end -->

A GPU particle logo that turns **any text into a point cloud that crystallizes into the glyphs**. Hover and particles nudge aside; grab and drag to carve them open, release and they heal back into shape. Blue→green→red color LUT.
No backend, zero dependencies, runs on plain ES modules — usable as the `<particle-glyph>` custom element or via a JS API. A distilled reconstruction of the dip corporate site's effect (GPU fluid × particles).

**Play**: https://torifo.github.io/design-particle-glyph/

## Screenshot

![torifo (defaults)](docs/screenshots/torifo.jpeg)

## Play / Demo

- **Playground** (`index.html`): type any text, tune the reaction with sliders. It is published on GitHub Pages, so anyone can play in the browser.
- **Embed demo** (`demo.html`): live examples of the custom element, attributes, JS API, and the controls panel.

## Usage (3 ways)

### 1. Custom element (HTML only)

```html
<script type="module" src="particle-glyph.js"></script>

<particle-glyph text="torifo"
  style="display:block; width:600px; height:300px"></particle-glyph>
```

> The element **must have a size** (`width`/`height` or a sized parent). With height 0 it renders nothing.

### 2. JS API

```js
import { ParticleGlyph } from './particle-glyph.js';

const logo = new ParticleGlyph(document.querySelector('#stage'), {
  text: 'torifo',
  radius: 0.22,     // reaction radius
  strength: 1.0,    // reaction strength
});

logo.setText('hello');             // swap the text
logo.setOptions({ scatter: 0.3 }); // tune at runtime
logo.destroy();                    // required on SPA unmount
```

### 3. React

```jsx
import { useEffect, useRef } from 'react';
import { ParticleGlyph } from './particle-glyph.js';

export function Logo({ text = 'torifo' }) {
  const ref = useRef(null);
  useEffect(() => {
    const logo = new ParticleGlyph(ref.current, { text });
    return () => logo.destroy();          // cleanup
  }, []);
  return <div ref={ref} style={{ width: '100%', height: 320 }} />;
}
```

## Options (defaults = tuned recommended values)

| Option | Default | Description |
|---|---|---|
| `text` | `'torifo'` | Text to display (any string, non-Latin OK) |
| `strength` | `1.0` | Reaction strength (repel / throw force) |
| `radius` | `0.22` | Reaction radius (effective radius in clip units) |
| `spring` | `5` | Return force (higher = snaps back faster) |
| `scatter` | `0.18` | Looseness (grain / edge softness at rest; `0` = crisp) |
| `pointSize` | `2.6` | Particle size (CSS px, scaled by DPR) |
| `particleCount` | `65536` | Particle count (rounded to nearest square) |
| `colors` | blue→green→red (5) | Color LUT (`['#0064ff', …]`), interpolated left→right / top→bottom |
| `colorMode` | `'gradient-x'` | `'gradient-x'` \| `'gradient-y'` \| `'random'` \| `'uniform'` |
| `background` | `'#000000'` | Background color. `'transparent'` for alpha (dark is best; additive blending) |
| `fontFamily` | `'"Helvetica Neue", Arial, sans-serif'` | Glyph font |
| `fontWeight` | `900` | Font weight |
| `fitWidth` | `0.72` | Fraction of container width the text fills |
| `maxDPR` | `2` | devicePixelRatio cap (perf) |
| `fullscreen` | `false` | `true` for a full-viewport background |
| `controls` | `false` | `true` to show the tuning panel |
| `autoPause` | `true` | Pause rendering when off-screen (power saving) |

On the custom element, set these as kebab-case attributes (e.g. `radius`, `point-size`, `colors="#a,#b,#c"`, `controls`, `fullscreen`). Changing an attribute applies immediately.

## Interaction

| Action | Result |
|---|---|
| **Hover** | Faint shimmer only; the text stays intact |
| **Click & drag** | Particles are pushed aside, carving a cavity along the path → heals back into the glyphs on release |

## Methods

| Method | Description |
|---|---|
| `setText(text)` | Swap the text (rebuilds the point cloud) |
| `setColors(colors, colorMode?)` | Change the palette |
| `setOptions(opts)` | Update any options (all but `text`/`colors`/`particleCount` apply immediately) |
| `pause()` / `resume()` | Pause / resume rendering |
| `destroy()` | Stop the loop, remove listeners, free GL resources, remove the DOM |

## Stack

- **Rendering**: WebGL2 (position/velocity updated on GPU via ping-pong FBOs, `GL_POINTS` with additive blending) + GLSL / Simplex noise
- **Build**: plain ES modules (no build step), zero dependencies, no CDN — just copy the single `particle-glyph.js`
- **Fallback**: throws on construction when WebGL2 / `EXT_color_buffer_float` is unavailable — wrap in `try/catch` to fall back to a static logo

## Run / Verify

ES modules can't be opened via `file://` (CORS). Serve over http(s):

```sh
python3 -m http.server 8123   # → http://localhost:8123/ (index.html = playground / demo.html)
```

```sh
node --check particle-glyph.js   # JS syntax check
```

> Actual rendering and feel must be verified in a WebGL2 browser (recent Chrome / Safari / Firefox / Edge).

## Publish (GitHub Pages)

After creating the repository, enable **Settings → Pages** on `main` / `/ (root)` — `index.html` (the playground) becomes a live toy as-is. Only relative paths are used, so no extra config is needed.

## How it works

1. The text is drawn to an offscreen canvas → opaque pixels are sampled via `getImageData` into a point cloud, one target position per particle.
2. Positions and velocities live in float textures, updated on the GPU via ping-pong FBOs: spring back to the target (crystallize), radial repel away from the cursor, per-particle incoherent noise for looseness.
3. `GL_POINTS` are drawn with additive blending — dense areas glow bright, scattered ones reveal their individual colors.

> Differences from the original dip: the full Navier-Stokes fluid and the WebSocket layer that shares other visitors' cursors are omitted.

## License

[MIT](LICENSE) © 2026 torifo
