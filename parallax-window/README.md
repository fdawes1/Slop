# Parallax Window

Turns a monitor into a window. The webcam finds your eyes, and the 3D scene is redrawn for exactly where you are, so leaning left shows you more of the right-hand side.

## Run

Needs Node 18+ and a webcam. On Windows, double-click `start.bat`: it installs dependencies the first time and opens the app in its own Edge window. Anywhere else:

```bash
npm install
npm run serve   # then open http://localhost:5178 in Chrome or Edge
```

The first run needs internet to fetch the face model (cached afterwards). Video is processed in the browser and never uploaded.

## Getting a convincing effect

1. Go fullscreen (`F`).
2. In Settings (`S`), set **Screen size** to your monitor's diagonal.
3. Adjust **Webcam field of view** until the measured distance matches how far away you sit.
4. Sit in your normal spot and press `C` to centre.
5. Try closing one eye. Both eyes together can tell the screen is flat.

It works for one viewer at a time.

## Scenes

| Key | Scene | |
|---|---|---|
| `1` | Gallery | A room behind the glass, with a knot floating in front of it |
| `2` | Lookout | A window frame with hills and balloons beyond |
| `3` | Aquarium | Fish, one of which swims out of the tank |
| `4` | My screen | Pick a window to share; its text and icons become raised 3D |

For My screen, share a different window or monitor from the one showing the app, or you get a hall of mirrors.

## How it works

- `public/tracker.js`: MediaPipe Face Landmarker on each webcam frame.
- `public/geometry.js`: the distance between the outer eye corners gives range, which gives an eye position in centimetres. A One Euro filter removes jitter. The camera then uses an off-axis frustum whose cross-section at the screen is exactly the window.
- `public/scenes.js`: three.js scenes, sized in real centimetres.
- `npm test` checks the geometry.
