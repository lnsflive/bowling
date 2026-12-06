<p align="center">
  <a href="docs/cover-art/cover.png"><img src="docs/cover-art/cover.png" width="480" alt="After Hours Bowling cover with a blue ball and wooden lanes"></a>
</p>

<h1 align="center">After Hours Bowling</h1>

<p align="center">Play ten frames in two browser bowling alleys.</p>

<p align="center"><a href="https://jaimegonzalezjr.com/games/bowling/">Play bowling</a> · <a href="#run-locally">Run locally</a></p>

## Index

- [Screenshots](#screenshots)
- [Overview](#overview)
- [Features](#features)
- [Tools and environment](#tools-and-environment)
- [Process](#process)
- [Run locally](#run-locally)
- [Verification](#verification)

## Screenshots

<table>
  <tr>
    <td><a href="docs/screenshots/original-alley.png"><img src="docs/readme/screenshots/original-alley.webp" width="240" alt="Bowler’s view with the dotted aim guide in the Original Alley"></a></td>
    <td><a href="docs/screenshots/ball-return.png"><img src="docs/readme/screenshots/ball-return.webp" width="240" alt="Blue bowling ball coming back through the ball return"></a></td>
  </tr>
</table>

Select either gameplay screenshot to view it at full size. [Media provenance](docs/cover-art/README.md)

## Overview

After Hours Bowling is a single-player bowling game for the browser. Choose the original six-lane hall or the After Hours single alley, then play ten frames.

## Features

- Classic Timing lets you lock the starting position and release angle in two steps. In Manual mode, set the aim, power, and hook with sliders.
- The aim guide spans the lane, with more closely spaced dashes at higher power.
- Pins react to the ball and to each other. The pinsetter sweeps the deck or saves standing pins for the next ball.
- The scorecard tracks strikes, spares, and tenth-frame bonus rolls.

## Tools and environment

| Purpose | Tools |
| --- | --- |
| Rendering | Babylon.js and WebGL |
| Physics | cannon-es |
| Application | JavaScript, HTML, and CSS |
| Build | Vite and npm |
| Verification | Node's test runner and Chromium |

## Process

Jaime Gonzalez created the original lane, ball, and pins for the Unity game. The browser version uses those models and textures alongside a second alley built from Babylon.js geometry. The Single Alley floor uses a Canvas 2D texture with individually drawn maple boards, seams, and grain.

The physics simulation handles the ball, gutters, pins, and pit. The pinsetter and camera follow the roll through scoring and ball return.

## Run locally

Use Node.js 20.19 or later in the 20.x line, or Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The game requires WebGL.

## Verification

Run `npm test` to check lane layout, guide spacing, power ranges, gutter and pin collisions, and pinsetter behavior. Run `npm run build` to produce the static site in `dist/`.
