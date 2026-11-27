// An independent process restores the owner's snapshot if its IPC pipe disappears.
const createNative = require('./magnification-native.cjs');
let native,
  previous,
  armed = false;
process.on('message', (message) => {
  if (message?.type === 'arm') {
    try {
      native = createNative();
      previous = message.previous;
      armed = true;
      process.send({ type: 'armed' });
    } catch (error) {
      process.send({ type: 'error', message: error.message });
    }
  }
  if (message?.type === 'disarm') {
    armed = false;
    native?.dispose();
    process.exit(0);
  }
});
process.on('disconnect', () => {
  let failed = false;
  if (armed) {
    try {
      native.setVisual(previous.visual);
    } catch (error) {
      failed = true;
      console.error(error);
    }
    try {
      native.setInput(previous.input);
    } catch (error) {
      failed = true;
      console.error(error);
    }
  }
  try {
    native?.dispose();
  } catch {}
  process.exit(failed ? 1 : 0);
});
