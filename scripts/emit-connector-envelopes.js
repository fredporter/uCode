// Emit the canonical SKIN/LENS connector envelopes from the GridSmith SDK.
//
// This is the regeneration source for the committed round-trip fixtures under
// tests/fixtures/connectors/gridsmith/. Those fixtures prove, cross-language,
// that a `ucode-skin/1` / `ucode-lens/1` envelope emitted by the TypeScript
// GridSmith tools validates through the Python `ucode_runtime.connector`
// validator (see tests/test_connector_roundtrip.py).
//
// Requires a GridSmith build first:
//   npm run -w @udos/gridsmith build
//   node scripts/emit-connector-envelopes.js
const path = require('path');
const repoRoot = path.resolve(__dirname, '..');
const {
  skinWeaver,
  writeSkinManifest,
  lensCraft,
  writeLensManifest,
} = require(path.join(repoRoot, 'agents/gridsmith/dist/index.cjs'));

const outputDir = path.join(repoRoot, 'tests/fixtures/connectors/gridsmith');

const skin = skinWeaver({
  source_assets: [
    { path: 'gfx/sprites/ship.png', type: 'sprite_data' },
    { path: 'gfx/maps/level1.bin', type: 'map_data' },
    { path: 'text/intro.txt', type: 'teletext_pages' },
  ],
  target: {
    locale: 'teletext_grid',
    resolution: { cols: 40, rows: 25 },
    palette: 'bbc_mode7',
  },
});
const skinPath = writeSkinManifest(skin, outputDir, 'yaml');

const lens = lensCraft({
  source_miner_report: {
    findings: {
      memory_map: [
        {
          label: 'SHIP_STATUS',
          address: '0x0222',
          type: 'byte',
          description: 'Ship status: 0=docked, 1=in flight',
          confidence: 0.95,
        },
        {
          label: 'SCORE_LOW',
          address: '0x1100',
          type: 'byte',
          description: 'Score low byte',
          confidence: 0.85,
        },
      ],
      functions: [],
    },
    source: 'programs/repton',
  },
  emulator: { type: '6502', endianness: 'little' },
  output: { language: 'python', module_name: 'roundtrip_lens' },
});
const lensPath = writeLensManifest(lens.manifest, outputDir, 'yaml');

process.stdout.write(
  'SKIN: ' + path.relative(repoRoot, skinPath) +
  '\nLENS: ' + path.relative(repoRoot, lensPath) + '\n',
);
