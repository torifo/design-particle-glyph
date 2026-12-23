[**日本語**](./README.md) ・ [English](./README.en.md)

# GPUパーティクル・グリフ(design-particle-glyph)

<!-- tech-stack:start (auto-generated) -->
<p align="center">
  <img src="https://img.shields.io/badge/WebGL2-990000?style=for-the-badge&logo=webgl&logoColor=white" alt="WebGL2">
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" alt="JavaScript">
  <img src="https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="HTML5">
</p>
<!-- tech-stack:end -->

**任意の文字を点群化して字形に再結晶**させる GPU パーティクル・ロゴ。カーソルを乗せると粒がよけ、掴んで動かすとその場で崩れて戻る。色は青→緑→赤の LUT。
バックエンドなし・依存ゼロ・素の ES モジュールだけで動き、カスタム要素 `<particle-glyph>` としても JS API としても組み込める。dip コーポレートサイトの演出（GPU 流体 × パーティクル）を縮約・再構成した作品。

**遊ぶ**: https://torifo.github.io/design-particle-glyph/

## スクリーンショット

![torifo（既定設定）](docs/screenshots/torifo.jpeg)

## 遊ぶ / デモ

- **プレイグラウンド**（`index.html`）: 文字を打ち替え、スライダーで反応を調整。GitHub Pages で公開していて、ブラウザだけで誰でも遊べる。
- **組み込みデモ**（`demo.html`）: カスタム要素・属性・JS API・調整パネルの実例。

## 使い方（3通り）

### ① カスタム要素（HTMLだけ）

```html
<script type="module" src="particle-glyph.js"></script>

<particle-glyph text="torifo"
  style="display:block; width:600px; height:300px"></particle-glyph>
```

> 要素には**必ずサイズを指定**してください（`width`/`height` か親のサイズ）。高さ 0 だと表示されません。

### ② JS API

```js
import { ParticleGlyph } from './particle-glyph.js';

const logo = new ParticleGlyph(document.querySelector('#stage'), {
  text: 'torifo',
  radius: 0.22,     // 反応半径
  strength: 1.0,    // 反応の強さ
});

logo.setText('hello');             // 文字を差し替え
logo.setOptions({ scatter: 0.3 }); // ランタイム調整
logo.destroy();                    // 破棄（SPA / アンマウント時は必須）
```

### ③ React

```jsx
import { useEffect, useRef } from 'react';
import { ParticleGlyph } from './particle-glyph.js';

export function Logo({ text = 'torifo' }) {
  const ref = useRef(null);
  useEffect(() => {
    const logo = new ParticleGlyph(ref.current, { text });
    return () => logo.destroy();          // クリーンアップ
  }, []);
  return <div ref={ref} style={{ width: '100%', height: 320 }} />;
}
```

## オプション（既定値＝調整済みの推奨値）

| オプション | 既定 | 説明 |
|---|---|---|
| `text` | `'torifo'` | 表示文字（任意テキスト・日本語可） |
| `strength` | `1.0` | 反応の強さ（押しのける力・飛ばす量） |
| `radius` | `0.22` | 反応半径（clip 単位の有効半径。大きいほど広範囲） |
| `spring` | `5` | 戻る力（大きいほど速く再結晶） |
| `scatter` | `0.18` | ばらけ（休止時の粒状感／エッジの甘さ。`0` でカッチリ） |
| `pointSize` | `2.6` | 粒サイズ（CSS px、DPR 倍される） |
| `particleCount` | `65536` | 粒子数（内部で最も近い平方数に丸め） |
| `colors` | 青→緑→赤の5色 | 色 LUT（`['#0064ff', …]`）。左→右／上→下へ補間 |
| `colorMode` | `'gradient-x'` | `'gradient-x'` \| `'gradient-y'` \| `'random'` \| `'uniform'` |
| `background` | `'#000000'` | 背景色。`'transparent'` で透過（加算合成のため暗色推奨） |
| `fontFamily` | `'"Helvetica Neue", Arial, sans-serif'` | 字形のフォント |
| `fontWeight` | `900` | フォントウェイト |
| `fitWidth` | `0.72` | 文字幅をコンテナ幅の何割に収めるか |
| `maxDPR` | `2` | devicePixelRatio の上限（負荷対策） |
| `fullscreen` | `false` | `true` でビューポート全面（背景用） |
| `controls` | `false` | `true` で調整パネル表示（値決め用） |
| `autoPause` | `true` | 画面外に出たら描画停止（省電力） |

カスタム要素では上記をケバブケース属性で指定できます（例：`radius`、`point-size`、`colors="#a,#b,#c"`、`controls`、`fullscreen`）。属性を変えると即反映されます。

## 操作

| 操作 | 起きること |
|---|---|
| **ホバー**（乗せるだけ） | ごく弱く揺らぐ程度。文字は崩れない |
| **クリック＆ドラッグ** | カーソルから粒を押しのけ、通り道に空洞ができる → 離すと字形へ戻る |

## メソッド

| メソッド | 説明 |
|---|---|
| `setText(text)` | 文字を差し替え（点群を再構築） |
| `setColors(colors, colorMode?)` | 配色を変更 |
| `setOptions(opts)` | 任意オプションを更新（`text`/`colors`/`particleCount` 以外は即反映） |
| `pause()` / `resume()` | 描画の一時停止／再開 |
| `destroy()` | ループ停止・リスナ解除・GL リソース解放・DOM 除去 |

## スタック

- **描画**: WebGL2（ping-pong FBO で位置・速度を GPU 更新、`GL_POINTS` を加算合成）＋ GLSL / Simplex ノイズ
- **構成**: 素の ES モジュール（ビルド不要）・依存ゼロ・CDN なし。単一ファイル `particle-glyph.js` をコピーするだけ
- **フォールバック**: WebGL2 / `EXT_color_buffer_float` 非対応時は生成時に例外 → `try/catch` で静的ロゴに差し替え可

## 動かし方・検証

ES モジュールは `file://` 直開き不可（CORS）。http(s) で配信して開く:

```sh
python3 -m http.server 8123   # → http://localhost:8123/ （index.html = プレイグラウンド / demo.html）
```

```sh
node --check particle-glyph.js   # JS 構文チェック
```

> 実際の描画・操作感は WebGL2 対応ブラウザ（近年の Chrome / Safari / Firefox / Edge）での目視確認が前提。

## 公開（GitHub Pages）

リポジトリ作成後、**Settings → Pages** で `main` / `/ (root)` を公開すると、`index.html`（プレイグラウンド）がそのまま遊び場として動きます。相対パス（`./particle-glyph.js`）のみで追加設定は不要です。

## 仕組み（概要）

1. 文字をオフスクリーン canvas に描画 → `getImageData` で不透明ピクセルを点群化し、各粒子の「目標位置」に。
2. 位置・速度を float テクスチャに格納し、ping-pong FBO で GPU 更新：目標へバネで復元（再結晶）／カーソルから放射状に押しのけ／粒子ごとの非干渉ノイズで“ばらけ”。
3. `GL_POINTS` を加算合成で描画。密集部が明るく輝き、散ると個々の色が見える。

> 本家 dip との差分：本格的な Navier-Stokes 流体、および他ユーザーのカーソルを共有する WebSocket 連携は省略しています。

## ライセンス

[MIT](LICENSE) © 2026 torifo
