# MCbrian 01

**[Watch the 54-second showcase](https://brianlukonsolo.github.io/MCbrian-01/)** · [Explore in 3D](https://brianlukonsolo.github.io/MCbrian-01/?studio) · [Inspect the camera](https://brianlukonsolo.github.io/MCbrian-01/?cockpit)

[![MCbrian 01 with a golden airframe, twin tail surfaces, rear propeller and clear camera dome](docs/studio.jpg)](https://brianlukonsolo.github.io/MCbrian-01/)

At 16:33 on 18 September 2014, I took a screenshot of a drone I was designing in Autodesk 3ds Max. I called it **MCbrian 01**. Twelve years later, I used that one screenshot and OpenAI Codex to bring the design back to life in 3D.

The latest version, R5, has a 1,330 mm wingspan and a clear dome over a camera that can look straight down. Switch to **X-ray** to see where the Raspberry Pi 5 and other electronics would fit.

— Brian Lukonsolo

## Studio orbit

Download the eight-second camera orbit as a [looping GIF](https://github.com/brianlukonsolo/MCbrian-01/releases/download/orbit-v1/MCbrian-01-Orbit.gif) or a [50 fps MP4](https://github.com/brianlukonsolo/MCbrian-01/releases/download/orbit-v1/MCbrian-01-Orbit.mp4).

## Explore the model

- Choose **Explore 3D** to leave the tour. Drag to orbit, scroll or pinch to zoom, and right-drag or use two fingers to pan.
- Open **Inspect** for close-ups of the camera, motor, control linkage and electronics. Choose **Clear dome** to adjust the camera tilt or lift the transparent shell.
- Use **Home** to reset the view. Select **Showcase** to restart the tour. During playback, use the arrow keys for chapters and **Esc** to enter the studio.

This is a digital concept. The dimensions and component layout are estimates. **Airflow** replays an earlier R2 wing and tail study. It excludes the propeller wake, flow separation and the new camera dome. Flight performance remains unverified.

## Run and rebuild

Download this repository and open `docs/index.html` in a browser with WebGL 2. All model data and scripts are bundled for offline viewing. GitHub Pages serves the same file from `main` under `/docs`.

To change the viewer, install Node.js 22 and run these commands from the repository root.

```sh
npm ci
npm run build
```

The [viewer](src/viewer.js) handles navigation, [finish.js](src/finish.js) assembles the model, and [sequence.js](src/sequence.js) defines the camera moves. The build embeds the textures in [maps.json](src/maps.json) and the airflow data in [streamlines.json](src/streamlines.json). The renderer uses [Three.js under the MIT licence](docs/three-license.txt).

