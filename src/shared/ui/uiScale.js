// Machine-independent UI size (main side: electron/ui-scale.cjs). The factor
// cancels Windows display scaling against the monitor's real pixel density;
// styles/index.css multiplies every UI token by --inkdesk-ui-physical.
const apply = (state) => {
  const factor = Number(state?.factor);
  if (Number.isFinite(factor) && factor > 0)
    document.documentElement.style.setProperty('--inkdesk-ui-physical', String(factor));
};

export function startUiScale(desktop = window.inkdesk) {
  desktop?.getUiScale?.().then(apply, () => {});
  return desktop?.onUiScale?.(apply);
}
