import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(rootDir, 'dist');

for (const rel of ['ti-walnut.es.js', 'ti-walnut.umd.js', 'style.css']) {
  const abs = path.join(distDir, rel);
  assert.ok(fs.existsSync(abs) && fs.statSync(abs).isFile() && fs.statSync(abs).size > 0, `缺少或为空: dist/${rel}`);
}

fs.copyFileSync(path.join(distDir, 'ti-walnut.umd.js'), path.join(distDir, 'ti-walnut.umd.cjs'));
fs.writeFileSync(path.join(distDir, 'ti-walnut.js'), 'export * from "./ti-walnut.es.js";\n', 'utf8');
console.log('[finalize-dist] OK: ti-walnut.umd.cjs, ti-walnut.js, style.css');
