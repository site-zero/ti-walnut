/**
 * Ti Walnut 包体积与按需加载基准脚本（开发基建，不进入 npm 发布 files）。
 *
 * 用法：
 *   node scripts/bench-walnut.mjs [--label phase2-baseline] [--out-dir <absDir>] [--tijs-tarball <absTgz>]
 *
 * 方法：
 *   1. 对当前 Walnut dist 打真实 npm pack tarball（TiJS 缺省也现场打本地 tarball，均解压到消费目录 node_modules/@site0 下，零软链）；
 *   2. 第三方依赖从本仓库 node_modules 硬链接复制（失败回退普通复制）；
 *   3. 默认 Vite 分包（不设 manualChunks）构建 4 个标准用例：
 *      legacy-root（包根全量老接入）、runtime-full（默认全量模式）、runtime-admin（管理模式）、runtime-site（网站模式）；
 *   4. 从消费产物 sourcemap 的 sources 路径精确统计首屏静态同步闭包与 mount 前闭包（含模式首屏动态分组及其静态依赖）中
 *      highlight.js 语言文件数、markdown-it 模块数、lodash 模块数与总体积（min/gzip-6）。
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { removeDirSafe } from "./check-pack.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

function argValue(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : undefined;
}

const label = argValue("--label") || "bench";
const outDir = path.resolve(argValue("--out-dir") || path.join(repoRoot, ".tmp", "bench-walnut-out"));
const providedTiTgz = argValue("--tijs-tarball");

function resolveNpmCli() {
  const candidates = [
    process.env.npm_execpath,
    path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js"),
    path.join(path.dirname(process.execPath), "..", "lib", "node_modules", "npm", "bin", "npm-cli.js"),
  ].filter(Boolean);
  for (const c of candidates) if (fs.existsSync(c) && c.endsWith(".js")) return c;
  throw new Error("无法定位 npm-cli.js");
}
const npmCli = resolveNpmCli();

function run(cmd, args, cwd) {
  const res = spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, npm_config_audit: "false", npm_config_fund: "false", npm_config_update_notifier: "false" },
    maxBuffer: 64 * 1024 * 1024,
  });
  return { code: res.status ?? -1, stdout: res.stdout || "", stderr: res.stderr || "" };
}

function extractTarGzToPackageDir(tgzPath, destRoot) {
  const buf = zlib.gunzipSync(fs.readFileSync(tgzPath));
  let offset = 0, longName = null, paxPath = null;
  while (offset + 512 <= buf.length) {
    const header = buf.subarray(offset, offset + 512);
    if (header.every((b) => b === 0)) break;
    const name = header.subarray(0, 100).toString("utf8").replace(/\0+$/, "");
    const size = parseInt(header.subarray(124, 136).toString("utf8").replace(/\0.*$/, "").trim() || "0", 8);
    const typeFlag = String.fromCharCode(header[156]);
    const dataStart = offset + 512;
    const body = buf.subarray(dataStart, dataStart + size);
    offset = dataStart + Math.ceil(size / 512) * 512;
    if (typeFlag === "x" || typeFlag === "g") {
      const m = body.toString("utf8").match(/path=([^\n]+)\n/);
      if (m && typeFlag === "x") paxPath = m[1];
      continue;
    }
    if (typeFlag === "L") { longName = body.toString("utf8").replace(/\0+$/, ""); continue; }
    const entryName = paxPath || longName || name;
    paxPath = null; longName = null;
    const parts = entryName.split("/").filter(Boolean);
    if (parts[0] === "package") parts.shift();
    if (!parts.length) continue;
    const outAbs = path.resolve(destRoot, parts.join("/"));
    if (!outAbs.startsWith(path.resolve(destRoot) + path.sep)) throw new Error("tar 路径越界: " + entryName);
    if (typeFlag === "5" || entryName.endsWith("/")) fs.mkdirSync(outAbs, { recursive: true });
    else if (typeFlag === "0" || typeFlag === "\0") { fs.mkdirSync(path.dirname(outAbs), { recursive: true }); fs.writeFileSync(outAbs, body); }
  }
}

function linkOrCopyDir(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const s = path.join(srcDir, entry.name);
    const d = path.join(dstDir, entry.name);
    if (entry.isDirectory()) linkOrCopyDir(s, d);
    else if (entry.isFile()) {
      try { fs.linkSync(s, d); } catch { fs.cpSync(s, d, { dereference: true }); }
    }
  }
}

function linkNodeModules(srcModules, dstModules) {
  fs.mkdirSync(dstModules, { recursive: true });
  for (const entry of fs.readdirSync(srcModules, { withFileTypes: true })) {
    if (entry.name === ".bin" || entry.name === "@site0" || entry.name.startsWith(".")) continue;
    const s = path.join(srcModules, entry.name);
    const d = path.join(dstModules, entry.name);
    if (entry.isDirectory() && entry.name.startsWith("@")) {
      fs.mkdirSync(d, { recursive: true });
      for (const sub of fs.readdirSync(s, { withFileTypes: true })) {
        if (!sub.name.startsWith(".")) linkOrCopyDir(path.join(s, sub.name), path.join(d, sub.name));
      }
    } else if (entry.isDirectory()) linkOrCopyDir(s, d);
    else if (entry.isFile()) {
      try { fs.linkSync(s, d); } catch { fs.cpSync(s, d); }
    }
  }
}

const TI_MODES = {
  full: ["basic", "layout", "html-content", "form-core", "form-date", "form-select", "upload", "filter", "data-table", "schedule", "form-advanced", "rich-edit", "code-edit", "map"],
  admin: ["basic", "layout", "form-core", "form-date", "form-select", "upload", "filter", "data-table"],
  site: ["basic", "layout", "html-content"],
};
const WN_MODES = {
  full: ["wn-base", "wn-upload", "wn-table", "wn-browser", "wn-preview", "wn-hub", "wn-tools"],
  admin: ["wn-base", "wn-upload", "wn-table", "wn-browser", "wn-hub"],
  site: ["wn-base"],
};

const CASES = [
  { key: "legacy-root", mode: null },
  { key: "runtime-full", mode: "full" },
  { key: "runtime-admin", mode: "admin" },
  { key: "runtime-site", mode: "site" },
];

function writeCaseFiles(caseDir, caseKey, mode) {
  fs.mkdirSync(path.join(caseDir, "src"), { recursive: true });
  fs.writeFileSync(path.join(caseDir, "package.json"), JSON.stringify({ name: "bench-" + caseKey, private: true, version: "0.0.0", type: "module" }, null, 2) + "\n");
  fs.writeFileSync(path.join(caseDir, "index.html"), '<!doctype html><html><body><div id="app"></div><script type="module" src="/src/main.ts"></script></body></html>\n');
  fs.writeFileSync(
    path.join(caseDir, "vite.config.mjs"),
    [
      'import { defineConfig } from "vite";',
      'import vue from "@vitejs/plugin-vue";',
      'export default defineConfig({ plugins: [vue()], build: { sourcemap: true, outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 3000 } });',
      "",
    ].join("\n")
  );
  const schema = [
    "WnObjCrumb", "WnObjThumb", "WnObjTitle", "WnObjTable", "WnObjList",
    "WnObjMeta", "WnObjUploadBar", "WnObjWall", "WnHubFoot", "WnObjPreview",
  ];
  const common = [
    'import { createApp, defineComponent, h } from "vue";',
  ];
  const appDef = [
    `const schema = ${JSON.stringify(schema)};`,
    "const App = defineComponent({",
    "  setup() {",
    '    return () => h("div", schema.map((t) => {',
    '      const c = (tiGetComponent as any)(t, "");',
    '      return c && c.com ? h(c.com as any) : h("div");',
    "    }));",
    "  },",
    "});",
  ];
  let lines;
  if (!mode) {
    lines = [
      ...common,
      'import { tiGetComponent, installTiComponents, installTiCoreI18n } from "@site0/tijs";',
      'import { installWalnutI18n } from "@site0/ti-walnut";',
      'import "@site0/tijs/style.css";',
      'import "@site0/ti-walnut/style.css";',
      'installTiCoreI18n("zh-cn"); installWalnutI18n("zh-cn");',
      ...appDef,
      "const app = createApp(App);",
      "installTiComponents(app);",
      'app.mount("#app");',
      "",
    ];
  } else {
    lines = [
      ...common,
      'import { tiInitComponents, tiGetComponent } from "@site0/tijs/runtime";',
      'import { wnInitComponents } from "@site0/ti-walnut/runtime";',
      'import "@site0/tijs/style.css";',
      'import "@site0/ti-walnut/style.css";',
      ...appDef,
      "async function boot() {",
      "  const app = createApp(App);",
      `  await tiInitComponents(app, { mode: "${mode}", lang: "zh-cn" });`,
      `  await wnInitComponents(app, { mode: "${mode}", lang: "zh-cn" });`,
      '  app.mount("#app");',
      "}",
      "boot();",
      "",
    ];
  }
  fs.writeFileSync(path.join(caseDir, "src/main.ts"), lines.join("\n"));
}

function analyzeDist(distDir, wave1Groups) {
  const assetsDir = path.join(distDir, "assets");
  const html = fs.readFileSync(path.join(distDir, "index.html"), "utf8");
  const entryRel = [];
  for (const m of html.matchAll(/<script[^>]+src=["']([^"']+\.js)["']/g)) entryRel.push(m[1].replace(/^\//, ""));
  for (const m of html.matchAll(/<link[^>]+href=["']([^"']+\.js)["'][^>]*>/g)) {
    if (m[0].includes("modulepreload")) entryRel.push(m[1].replace(/^\//, ""));
  }
  const files = new Map();
  for (const f of fs.readdirSync(assetsDir)) {
    if (!f.endsWith(".js")) continue;
    const rel = "assets/" + f;
    const raw = fs.readFileSync(path.join(assetsDir, f));
    const mapPath = path.join(assetsDir, f + ".map");
    let sources = [];
    if (fs.existsSync(mapPath)) {
      try { sources = JSON.parse(fs.readFileSync(mapPath, "utf8")).sources || []; } catch {}
    }
    files.set(rel, { raw, size: raw.length, gzip: zlib.gzipSync(raw, { level: 6 }).length, sources });
  }
  const staticImportRe = /(?:^|[;\n])\s*import\s*(?:[\s\S]*?from\s*)?["']([^"']+\.js)["']/g;
  function collectStaticClosure(startRels) {
    const out = new Set();
    const queue = startRels.map((r) => (r.startsWith("assets/") ? r : "assets/" + path.basename(r)));
    while (queue.length) {
      const cur = queue.shift();
      if (out.has(cur) || !files.has(cur)) continue;
      out.add(cur);
      for (const m of files.get(cur).raw.toString("utf8").matchAll(staticImportRe)) {
        const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(cur), m[1]));
        if (files.has(resolved) && !out.has(resolved)) queue.push(resolved);
      }
    }
    return out;
  }
  const ALL_WN_GROUPS = WN_MODES.full;
  function summarize(relSet) {
    let min = 0, gz = 0;
    const srcSet = new Set();
    let hasHljsFullPack = false;
    for (const rel of relSet) {
      const info = files.get(rel);
      min += info.size; gz += info.gzip;
      for (const s of info.sources) srcSet.add(s.split("\\").join("/"));
      if (info.raw.toString("utf8").includes("mathematica")) hasHljsFullPack = true;
    }
    const wnGroupsInClosure = ALL_WN_GROUPS.filter((g) =>
      [...relSet].some((rel) => files.get(rel).sources.some((s) => s.split("\\").join("/").endsWith(`/dist/runtime/groups/${g}.js`)))
    );
    const tiRootChunkInClosure = [...srcSet].some((s) => /\/@site0\/tijs\/dist\/index-[^/]+\.js$/.test(s));
    return {
      chunks: relSet.size,
      kb: +(min / 1000).toFixed(2),
      gzipKb: +(gz / 1000).toFixed(2),
      wnGroupsInClosure,
      hljsFullPackPresent: hasHljsFullPack,
      tiRootPrebuiltChunkPresent: tiRootChunkInClosure,
    };
  }
  const sync = collectStaticClosure(entryRel);
  const wave1Starts = [];
  for (const [rel, info] of files.entries()) {
    if (info.sources.some((s) => wave1Groups.some((g) => s.split("\\").join("/").endsWith(`/dist/runtime/groups/${g}.js`)))) {
      wave1Starts.push(rel);
    }
  }
  const wave1Closure = collectStaticClosure(wave1Starts);
  const beforeMount = new Set([...sync, ...wave1Closure]);
  let allMin = 0, allGz = 0;
  for (const info of files.values()) { allMin += info.size; allGz += info.gzip; }
  return {
    sync: summarize(sync),
    beforeMount: summarize(beforeMount),
    totalJs: { kb: +(allMin / 1000).toFixed(2), gzipKb: +(allGz / 1000).toFixed(2), chunks: files.size },
    wave1ChunkFoundCount: wave1Starts.length,
  };
}

function main() {
  removeDirSafe(outDir);
  const packDir = path.join(outDir, "pack");
  fs.mkdirSync(packDir, { recursive: true });
  const pack = (cwd) => {
    const before = fs.readdirSync(cwd).filter((f) => f.endsWith(".tgz"));
    const r = run(process.execPath, [npmCli, "pack", "--pack-destination", packDir, "--ignore-scripts", "--json"], cwd);
    if (r.code !== 0) throw new Error("npm pack 失败: " + r.stderr);
    const info = JSON.parse(r.stdout.slice(r.stdout.indexOf("[")))[0];
    const after = fs.readdirSync(cwd).filter((f) => f.endsWith(".tgz"));
    if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error("仓库根残留 .tgz");
    return path.isAbsolute(info.filename) ? info.filename : path.join(packDir, info.filename);
  };
  const wnTgz = pack(repoRoot);
  const tiTgz = providedTiTgz ? path.resolve(providedTiTgz) : pack(path.resolve(repoRoot, "../tijs"));
  const viteBin = path.join(repoRoot, "node_modules", "vite", "bin", "vite.js");

  const out = { label, generatedAt: new Date().toISOString(), walnutVersion: JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8")).version, cases: {} };
  for (const c of CASES) {
    const caseDir = path.join(outDir, c.key);
    writeCaseFiles(caseDir, c.key, c.mode);
    const nm = path.join(caseDir, "node_modules");
    linkNodeModules(path.join(repoRoot, "node_modules"), nm);
    extractTarGzToPackageDir(tiTgz, path.join(nm, "@site0", "tijs"));
    extractTarGzToPackageDir(wnTgz, path.join(nm, "@site0", "ti-walnut"));
    const r = run(process.execPath, [viteBin, "build"], caseDir);
    const log = r.stdout + "\n" + r.stderr;
    fs.writeFileSync(path.join(outDir, c.key + "-build.log"), log, "utf8");
    if (r.code !== 0) throw new Error(`${c.key} vite build 失败:\n` + log.slice(-2500));
    const hasWarn = log.includes("Some chunks are larger than");
    const wave1 = c.mode ? [...TI_MODES[c.mode], ...WN_MODES[c.mode]] : [];
    const stats = analyzeDist(path.join(caseDir, "dist"), wave1);
    out.cases[c.key] = { hasChunkWarning: hasWarn, ...stats };
    console.log(`[${c.key}] warn=${hasWarn} syncGz=${stats.sync.gzipKb}KB beforeMountGz=${stats.beforeMount.gzipKb}KB beforeMountWnGroups=[${stats.beforeMount.wnGroupsInClosure.join(",")}] hljsInBM=${stats.beforeMount.hljsFullPackPresent} tiRootInBM=${stats.beforeMount.tiRootPrebuiltChunkPresent} totalJsGz=${stats.totalJs.gzipKb}KB`);
  }
  const reportPath = path.join(outDir, `${label}-result.json`);
  fs.writeFileSync(reportPath, JSON.stringify(out, null, 2) + "\n", "utf8");
  console.log("report saved: " + reportPath);
}

main();
