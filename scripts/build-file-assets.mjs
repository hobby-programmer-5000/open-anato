import fs from 'fs';
import path from 'path';

/**
 * Generates lazy classic-script (`<script src="./file-assets/...js">`) data shims inside `docs/file-assets/`
 * so double-clicking `docs/index.html` directly via `file:///` works 100% in Chrome/Edge with ZERO HTTP server
 * and ZERO CORS errors, while GitHub Pages (`https://`) continues loading raw binary `.glb`/`.wasm` directly!
 */

const outDir = path.resolve(process.cwd(), process.argv[2] || 'docs');
const fileAssetsRoot = path.join(outDir, 'file-assets');

const targets = [
  'models/male.glb',
  'models/male_manifest.json',
  'models/body.glb',
  'draco/draco_decoder.wasm',
  'poses/mannequin-male.glb',
  'poses/mannequin-female.glb',
];

const coreTargets = new Set(targets);
const missingCore = [];

// Include all 241 pose animation clips
const animDir = path.join(outDir, 'poses', 'animations');
if (fs.existsSync(animDir)) {
  for (const name of fs.readdirSync(animDir)) {
    if (name.endsWith('.glb')) {
      targets.push(`poses/animations/${name}`);
    }
  }
}

let written = 0;
let skipped = 0;
let pruned = 0;
let totalBytes = 0;
const expectedDstPaths = new Set();

for (const rel of targets) {
  const srcPath = path.join(outDir, rel);
  if (!fs.existsSync(srcPath)) {
    if (coreTargets.has(rel)) missingCore.push(rel);
    continue;
  }
  const dstPath = path.join(fileAssetsRoot, `${rel}.js`);
  expectedDstPaths.add(path.resolve(dstPath));
  const srcStat = fs.statSync(srcPath);
  const expectedB64Len = Math.ceil(srcStat.size / 3) * 4;
  const expectedPrefixLen = Buffer.byteLength(`window.__OA_ASSET__&&window.__OA_ASSET__(${JSON.stringify(rel)},"");`, 'utf8');
  const expectedTotalSize = expectedPrefixLen + expectedB64Len;

  if (fs.existsSync(dstPath)) {
    const dstStat = fs.statSync(dstPath);
    if (dstStat.mtimeMs >= srcStat.mtimeMs && dstStat.size === expectedTotalSize) {
      skipped++;
      totalBytes += dstStat.size;
      continue;
    }
  }

  fs.mkdirSync(path.dirname(dstPath), { recursive: true });
  const b64 = fs.readFileSync(srcPath).toString('base64');
  const payload = `window.__OA_ASSET__&&window.__OA_ASSET__(${JSON.stringify(rel)},${JSON.stringify(b64)});`;
  fs.writeFileSync(dstPath, payload, 'utf8');
  written++;
  totalBytes += Buffer.byteLength(payload, 'utf8');
}

if (missingCore.length > 0) {
  console.error(`[build-file-assets] Missing required core assets: ${missingCore.join(', ')}`);
  process.exit(1);
}

// Prune stale .js shims from removed/renamed assets
function pruneStale(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      pruneStale(full);
    } else if (entry.name.endsWith('.js') && !expectedDstPaths.has(path.resolve(full))) {
      fs.unlinkSync(full);
      pruned++;
    }
  }
}
pruneStale(fileAssetsRoot);

// Ensure GitHub Pages serves docs/ verbatim without Jekyll filtering
fs.writeFileSync(path.join(outDir, '.nojekyll'), '', 'utf8');

console.log(
  `[build-file-assets] Ready in ${outDir}/file-assets -> ${written} generated, ${skipped} cached, ${pruned} pruned (${(totalBytes / 1024 / 1024).toFixed(1)} MB total across ${targets.length} lazy shims)`
);
