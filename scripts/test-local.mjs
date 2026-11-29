import { execFileSync } from 'node:child_process';
const suites = process.argv.includes('--renderer')
  ? [
      'styles',
      'new-tools',
      'listing',
      'listing-settings',
      'screenshot',
      'desktop-canvas',
      'live-renderer',
      'static-capture',
    ]
  : [
      'pinned-properties',
      'visibility',
      'main',
      'capture',
      'gdi',
      'live-zoom',
      'live-integration',
      'zoom-modes',
      'ui-scale',
      'dock-view',
      'grid-snap',
      'laser-sweep',
      'context-menu',
      'system-magnifier',
      'native-capability',
      'native-helper',
    ];
for (const suite of suites) {
  console.log(`\nTesting ${suite}`);
  execFileSync(process.execPath, [`tests/${suite}.cjs`], { stdio: 'inherit', windowsHide: true });
}
