// Screen recording helpers. Pure; useScreenRecording.js runs the recorder.

/** Longest clip; recording stops and saves on its own after this. */
export const MAX_RECORDING_MS = 5 * 60 * 1000;
export const RECORDING_FPS = 30;
export const RECORDING_BITRATE = 8_000_000;

// MP4 (H.264) plays everywhere and pastes into slides and chat apps; WebM is
// the fallback where the recorder cannot write MP4.
export const RECORDING_TYPES = [
  'video/mp4;codecs=avc1',
  'video/mp4',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];

/** The first type the recorder supports, or null. */
export function pickRecordingType(isSupported) {
  for (const type of RECORDING_TYPES) {
    try {
      if (isSupported(type)) return type;
    } catch {}
  }
  return null;
}

/** 65_000 → "1:05"; 3_725_000 → "1:02:05". */
export function formatElapsed(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600),
    m = Math.floor((total % 3600) / 60),
    s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
