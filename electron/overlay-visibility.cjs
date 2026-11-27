// Serialize hide/show requests so a late native exit or capture cannot reshow a
// hidden overlay. Hiding never destroys its renderer or drawing scene.
module.exports = function createVisibility({
  win,
  exitLive = async () => {},
  onChange = () => {},
  onShown = () => {},
  onHidden = () => {},
}) {
  let hidden = false,
    queue = Promise.resolve();
  return {
    isHidden: () => hidden,
    revealIntent() {
      hidden = false;
    },
    hide() {
      if (hidden) return queue;
      hidden = true;
      const action = queue
        .catch(() => {})
        .then(async () => {
          if (!hidden || win.isDestroyed()) return;
          await exitLive();
          if (hidden && !win.isDestroyed()) {
            win.hide();
            onHidden();
            onChange();
          }
        });
      queue = action.catch((error) => {
        hidden = false;
        if (!win.isDestroyed()) {
          win.setFocusable(true);
          win.show();
          win.focus();
          onChange();
        }
        throw error;
      });
      return queue;
    },
    show() {
      hidden = false;
      return (queue = queue
        .catch(() => {})
        .then(async () => {
          if (hidden || win.isDestroyed()) return;
          win.setFocusable(true);
          await onShown();
          if (!hidden && !win.isDestroyed()) {
            win.show();
            win.focus();
            onChange();
          }
        }));
    },
  };
};
