import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_RECORDING_MS,
  RECORDING_BITRATE,
  RECORDING_FPS,
  pickRecordingType,
} from './recording.js';

/**
 * Records the overlay's monitor (desktop + drawings) to a video file.
 * `desktop` is window.inkdesk (armRecording / saveRecording / openRecording).
 * Returns { status, elapsed, result, start, stop, toggle, dismiss, open }.
 *   status: 'idle' | 'starting' | 'recording' | 'saving'
 *   result: null | { filePath, name } | { error }
 */
export function useScreenRecording(desktop) {
  const [status, setStatus] = useState('idle');
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState(null);
  const session = useRef(null); // { recorder, stream, chunks, type, startedAt, timer, limit }
  const supported = !!(
    desktop?.armRecording &&
    navigator.mediaDevices?.getDisplayMedia &&
    typeof MediaRecorder !== 'undefined'
  );

  const finish = useCallback(async () => {
    const s = session.current;
    session.current = null;
    if (!s) return;
    clearInterval(s.timer);
    clearTimeout(s.limit);
    s.stream.getTracks().forEach((track) => track.stop());
    setStatus('saving');
    try {
      const blob = new Blob(s.chunks, { type: s.type });
      const saved = await desktop.saveRecording({
        data: await blob.arrayBuffer(),
        mimeType: s.type,
      });
      setResult(saved?.status === 'saved' ? saved : null);
    } catch (error) {
      setResult({ error: error.message });
    } finally {
      setStatus('idle');
      setElapsed(0);
    }
  }, [desktop]);

  const stop = useCallback(() => {
    const recorder = session.current?.recorder;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  }, []);

  const start = useCallback(async () => {
    if (!supported || session.current) return;
    setResult(null);
    setStatus('starting');
    let stream;
    try {
      const type = pickRecordingType((t) => MediaRecorder.isTypeSupported(t));
      if (!type) throw new Error('This system cannot record video');
      await desktop.armRecording();
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: RECORDING_FPS },
        audio: false,
      });
      const recorder = new MediaRecorder(stream, {
        mimeType: type,
        videoBitsPerSecond: RECORDING_BITRATE,
      });
      const s = { recorder, stream, chunks: [], type, startedAt: performance.now() };
      recorder.ondataavailable = (event) => event.data?.size && s.chunks.push(event.data);
      recorder.onstop = () => finish();
      // The capture can end from outside (monitor unplugged, …).
      stream.getVideoTracks()[0]?.addEventListener('ended', () => stop());
      s.timer = setInterval(() => setElapsed(performance.now() - s.startedAt), 250);
      s.limit = setTimeout(() => stop(), MAX_RECORDING_MS);
      session.current = s;
      recorder.start(1000);
      setElapsed(0);
      setStatus('recording');
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      setStatus('idle');
      setResult({ error: error.message });
    }
  }, [desktop, finish, stop, supported]);

  // Closing the overlay window mid-recording drops the clip cleanly.
  useEffect(
    () => () => {
      const s = session.current;
      if (!s) return;
      session.current = null;
      clearInterval(s.timer);
      clearTimeout(s.limit);
      s.stream.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  return {
    supported,
    status,
    elapsed,
    result,
    start,
    stop,
    toggle: () => (session.current ? stop() : status === 'idle' && start()),
    dismiss: () => setResult(null),
    open: (reveal) => result?.filePath && desktop.openRecording(result.filePath, reveal),
  };
}
