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
      'smart-listing-ui',
      'smart-listing-presets',
      'document-ui',
      'document-pdf',
      'document-manual',
    ]
  : [
      'pinned-properties',
      'visibility',
      'main',
      'updater',
      'capture',
      'gdi',
      'live-zoom',
      'live-integration',
      'zoom-modes',
      'ui-scale',
      'dock-view',
      'spotlight',
      'fading-ink',
      'screen-recorder',
      'grid-snap',
      'laser-sweep',
      'context-menu',
      'system-magnifier',
      'native-capability',
      'native-helper',
      'manuals-model',
      'manuals-store',
      'smart-listing',
      'document-model',
      'document-layout',
      'document-structure',
      'html-export',
      'toon',
      'manual-spec',
      'ai-generate',
    ];
for (const suite of suites) {
  console.log(`\nTesting ${suite}`);
  execFileSync(process.execPath, [`tests/${suite}.cjs`], { stdio: 'inherit', windowsHide: true });
}
