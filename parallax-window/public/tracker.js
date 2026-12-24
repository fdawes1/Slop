import { FaceLandmarker, FilesetResolver } from '/vendor/mediapipe/vision_bundle.mjs';

const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

/** The model is fetched once, then served from browser cache so the app works offline. */
async function loadModel() {
  const cache = await caches.open('face-model-v1');
  let res = await cache.match(MODEL);
  if (!res) {
    res = await fetch(MODEL);
    if (!res.ok) throw new Error(`Face model download failed (${res.status})`);
    await cache.put(MODEL, res.clone());
  }
  return new Uint8Array(await res.arrayBuffer());
}

export async function createLandmarker(runningMode = 'VIDEO') {
  const [files, model] = await Promise.all([FilesetResolver.forVisionTasks('/vendor/mediapipe/wasm'), loadModel()]);
  const make = (delegate) => FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: model.slice(), delegate }, runningMode, numFaces: 1,
  });
  try { return await make('GPU'); } catch (e) {
    console.warn('GPU face tracking unavailable, using CPU', e);
    return make('CPU');
  }
}

export class Tracker {
  /** onFace(landmarks | null, width, height, timeMs) runs once per webcam frame. */
  constructor(video, onFace, onEnd) { Object.assign(this, { video, onFace, onEnd, running: false }); }

  async start() {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 }, facingMode: 'user' },
    });
    try {
      this.landmarker ??= await createLandmarker();
      this.video.srcObject = stream;
      await this.video.play();
    } catch (e) {
      stream.getTracks().forEach((t) => t.stop());
      throw e;
    }
    this.stream = stream;
    this.running = true;
    stream.getVideoTracks()[0].addEventListener('ended', () => { this.stop(); this.onEnd(); });
    const tick = (now) => {
      if (!this.running) return;
      const { videoWidth: w, videoHeight: h } = this.video;
      if (w) this.onFace(this.landmarker.detectForVideo(this.video, now).faceLandmarks[0] ?? null, w, h, now);
      this.video.requestVideoFrameCallback(tick);
    };
    this.video.requestVideoFrameCallback(tick);
  }

  stop() {
    this.running = false;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.video.srcObject = null;
  }
}
