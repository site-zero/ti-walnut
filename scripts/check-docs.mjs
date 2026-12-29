import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const opts = { root: null, tijsRoot: null, skipCrossLibExists: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--root") opts.root = argv[++i];
    else if (arg === "--tijs-root") opts.tijsRoot = argv[++i];
    else if (arg === "--skip-cross-lib-exists") opts.skipCrossLibExists = true;
    else if (arg === "--help" || arg === "-h") opts.help = true;
    else throw new Error(`未知参数: ${arg}`);
  }
  return opts;
}

let cli;
try {
  cli = parseArgs(process.argv.slice(2));
} catch (err) {
  console.error(String(err?.message ?? err));
  process.exit(2);
}

if (cli.help) {
  console.log(`用法: node scripts/check-docs.mjs [--root <仓库根>] [--tijs-root <TiJS仓库根>] [--skip-cross-lib-exists]

  --root <dir>                 检查仓库根（默认按脚本位置推导）
  --tijs-root <dir>            TiJS 仓库根；也可用环境变量 TIJS_ROOT。未指定时从 --root 逐级向上找兄弟 tijs/doc/reference。
  --skip-cross-lib-exists      显式跳过跨库目标存在性检查（跨库格式检查仍执行，并在输出中明示）。默认绝不静默跳过。`);
  process.exit(0);
}

const root = path.resolve(cli.root || path.resolve(scriptDir, ".."));
const referenceDir = path.join(root, "doc", "reference");
const errors = [];
const statusCount = { draft: 0, done: 0, deprecated: 0 };

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(target);
    return entry.isFile() && target.endsWith(".md") ? [target] : [];
  });
}

function walkFiles(dir, predicate) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) return walkFiles(target, predicate);
    return entry.isFile() && predicate(target) ? [target] : [];
  });
}

function posix(value) {
  return value.split(path.sep).join("/");
}

function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\r\n]*/g, "");
}

function parseKeywords(text) {
  const m = text.match(/^keywords:\s*\[([^\]]*)\]/m);
  if (!m) return null;
  const items = m[1].split(",").map((s) => s.trim()).filter(Boolean);
  return items.length > 0 ? items : null;
}

function stripFences(text) {
  // 将围栏代码块替换为空格，保留换行与原行号
  return text.replace(/^(```|~~~)[^\r\n]*\r?\n[\s\S]*?^\1[^\r\n]*$/gm, (block) =>
    block.replace(/[^\r\n]/g, " ")
  );
}

function resolveLinksFrom(text, baseDir) {
  const out = [];
  for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    let target = match[1].trim().replace(/^<|>$/g, "");
    if (/^(?:[a-z]+:|\/|#)/i.test(target)) continue;
    const clean = target.split("#")[0];
    if (!clean) continue;
    out.push({ label: match[0].slice(1, match[0].indexOf("](")), raw: target, abs: path.resolve(baseDir, decodeURIComponent(clean)) });
  }
  return out;
}

// ---------------------------------------------------------------------------
// 1. 跨库纯文本路径与 TiJS 根解析（固定预期行为）
// ---------------------------------------------------------------------------
const explicitTijs = cli.tijsRoot || process.env.TIJS_ROOT || null;
let tijsRoot = null;
if (explicitTijs) {
  tijsRoot = path.resolve(explicitTijs);
  if (!cli.skipCrossLibExists && !existsSync(path.join(tijsRoot, "doc", "reference"))) {
    errors.push(`指定的 TiJS 文档根不可用（缺少 doc/reference）: ${tijsRoot}`);
  }
} else if (!cli.skipCrossLibExists) {
  let cur = root;
  while (true) {
    const candidate = path.join(cur, "tijs");
    if (existsSync(path.join(candidate, "doc", "reference"))) {
      tijsRoot = candidate;
      break;
    }
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
}

// ---------------------------------------------------------------------------
// 2. 从 src/lib/index.ts 与六个默认 TiComSet 反向扫描组件
// ---------------------------------------------------------------------------
const srcLibDir = path.join(root, "src", "lib");
const libIndexPath = path.join(srcLibDir, "index.ts");
let components = [];
const groupCounts = {};
let groupNames = [];

function evalDefaultComSet(text, label) {
  const clean = stripComments(text);
  const m = clean.match(/export\s+default\s*(\{[\s\S]*?\})\s*as\s+TiComSet\b/);
  if (!m) throw new Error(`${label}: 未找到 export default { ... } as TiComSet`);

  // 解析 import 绑定名，用于把字面量值安全地映射回信息变量名
  const bindings = new Map();
  for (const im of clean.matchAll(/import\s*(?:type\s*)?\{([\s\S]*?)\}\s*from\s*["']([^"']+)["']/g)) {
    for (const part of im[1].split(",")) {
      const token = part.trim().replace(/^type\s+/, "");
      if (!token) continue;
      const pieces = token.split(/\s+as\s+/);
      const imported = pieces[0].trim();
      const local = (pieces[1] || pieces[0]).trim();
      bindings.set(local, { imported, specifier: im[2] });
    }
  }

  const params = [...bindings.keys()];
  const args = params.map((p) => ({ __infoVar: p }));
  let evaluated;
  try {
    const fn = new Function(...params, `"use strict"; return (${m[1]});`);
    evaluated = fn(...args);
  } catch (err) {
    throw new Error(`${label}: 求值默认 TiComSet 字面量失败 ${String(err?.message ?? err)}`);
  }
  if (!evaluated || typeof evaluated !== "object" || Array.isArray(evaluated)) {
    throw new Error(`${label}: 默认 TiComSet 不是普通对象`);
  }
  return { entries: Object.entries(evaluated), bindings };
}

if (!existsSync(libIndexPath)) {
  errors.push("缺少默认注册入口 src/lib/index.ts");
} else {
  const libIndexText = readFileSync(libIndexPath, "utf8");
  const seenGroups = new Set();
  for (const m of libIndexText.matchAll(/tiPutComponents\(\s*_com_set_([A-Za-z0-9_]+)\s*\)/g)) {
    if (!seenGroups.has(m[1])) {
      seenGroups.add(m[1]);
      groupNames.push(m[1]);
    }
  }
  if (groupNames.length === 0) {
    errors.push("src/lib/index.ts 未找到 tiPutComponents(_com_set_*) 形式的默认组件集注册");
  }

  // 预索引 src/lib 下所有 *-index.ts 的命名导出，定位各 Wn*Info 定义文件
  const infoExports = new Map();
  const indexTsFiles = walkFiles(srcLibDir, (p) => p.endsWith("-index.ts"));
  for (const file of indexTsFiles) {
    const text = stripComments(readFileSync(file, "utf8"));
    const exported = new Set();
    for (const m of text.matchAll(/export\s*\{([^}]+)\}(?:\s*from\s*["'][^"']+["'])?/g)) {
      for (const part of m[1].split(",")) {
        const token = part.trim().replace(/^type\s+/, "");
        if (!token) continue;
        const ps = token.split(/\s+as\s+/);
        exported.add((ps[1] || ps[0]).trim());
      }
    }
    for (const m of text.matchAll(/export\s+(?:const|let|function|class)\s+([A-Za-z0-9_$]+)/g)) {
      exported.add(m[1]);
    }
    for (const name of exported) {
      if (!infoExports.has(name)) infoExports.set(name, []);
      infoExports.get(name).push(file);
    }
  }

  const seenComponentKeys = new Map();
  for (const group of groupNames) {
    const groupIndexPath = path.join(srcLibDir, group, "index.ts");
    if (!existsSync(groupIndexPath)) {
      errors.push(`src/lib/index.ts 引用的分组入口不存在: src/lib/${group}/index.ts`);
      continue;
    }
    let parsed;
    try {
      parsed = evalDefaultComSet(readFileSync(groupIndexPath, "utf8"), `src/lib/${group}/index.ts`);
    } catch (err) {
      errors.push(String(err?.message ?? err));
      continue;
    }
    groupCounts[group] = parsed.entries.length;
    for (const [key, val] of parsed.entries) {
      const infoVar = val && typeof val === "object" ? val.__infoVar : null;
      if (!infoVar || typeof infoVar !== "string") {
        errors.push(`src/lib/${group}/index.ts: 组件键 ${key} 的值不是已导入的组件信息标识符`);
        continue;
      }
      if (seenComponentKeys.has(key)) {
        errors.push(`默认 TiComSet 组件键重复: ${key} 同时出现在 ${seenComponentKeys.get(key)} 与 ${group}`);
        continue;
      }
      seenComponentKeys.set(key, group);
      const candidates = (infoExports.get(infoVar) || []).filter((f) =>
        existsSync(f)
      );
      if (candidates.length !== 1) {
        errors.push(`${key}: 信息对象 ${infoVar} 的 *-index.ts 导出定位不唯一（找到 ${candidates.length} 个）`);
        continue;
      }
      const infoFile = candidates[0];
      const infoText = readFileSync(infoFile, "utf8");
      const cm = infoText.match(/const\s+COM_TYPE\s*=\s*["']([^"']+)["']/);
      const comType = cm ? cm[1] : null;
      if (!comType || comType !== key) {
        errors.push(`${key}: ${posix(path.relative(root, infoFile))} 中 COM_TYPE 为 ${comType ?? "未找到"}，与 TiComSet 键不一致`);
      }
      const globalNames = [];
      for (const gm of infoText.matchAll(/app\.component\(\s*([^,\)]+)/g)) {
        const arg = gm[1].trim();
        const quoted = arg.match(/^["']([^"']+)["']$/);
        if (quoted) globalNames.push(quoted[1]);
        else if (arg === "COM_TYPE" && comType) globalNames.push(comType);
      }
      const rm = infoText.match(/race\s*:\s*TiComRace\.([A-Z_]+)/);
      components.push({
        key,
        group,
        infoVar,
        comType,
        race: rm ? rm[1] : null,
        globalNames,
        compDirRel: posix(path.relative(root, path.dirname(infoFile))) + "/",
        infoRel: posix(path.relative(root, infoFile)),
      });
    }
  }
}

const totalComponents = components.length;

// ---------------------------------------------------------------------------
// 3. 原有逐篇检查（front-matter、H1、相对死链、源码路径、INDEX 正向收录）
// ---------------------------------------------------------------------------
const files = walk(referenceDir);
const indexPath = path.join(referenceDir, "INDEX.md");
const indexText = existsSync(indexPath) ? readFileSync(indexPath, "utf8") : "";
const indexLines = indexText.split(/\r?\n/);
if (!existsSync(indexPath)) errors.push("缺少 doc/reference/INDEX.md");

const pageKeywordsByRel = new Map();
const pageTextByRel = new Map();

for (const file of files) {
  const relative = posix(path.relative(referenceDir, file));
  const text = readFileSync(file, "utf8");
  const lines = text.split(/\r?\n/);
  pageTextByRel.set(relative, text);

  const frontMatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!frontMatter) {
    errors.push(`${relative}: 缺少 YAML front-matter`);
  } else {
    const meta = frontMatter[1];
    if (!/^title:\s*\S+/m.test(meta)) errors.push(`${relative}: 缺少 title`);
    if (!/^keywords:\s*\[[^\]]+\]/m.test(meta)) errors.push(`${relative}: keywords 必须是非空行内数组`);
    else {
      const kws = parseKeywords(text);
      if (kws) pageKeywordsByRel.set(relative, kws);
    }
    const status = meta.match(/^status:\s*(draft|done|deprecated)\s*$/m)?.[1];
    if (!status) errors.push(`${relative}: status 必须为 draft | done | deprecated`);
    else statusCount[status] += 1;
  }

  if (!lines.some((line) => /^#\s+\S+/.test(line))) {
    errors.push(`${relative}: 缺少 H1 标题`);
  }

  for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    let target = match[1].trim().replace(/^<|>$/g, "");
    if (/^(?:[a-z]+:|\/|#)/i.test(target)) continue;
    target = decodeURIComponent(target.split("#")[0]);
    if (!target) continue;
    const resolved = path.resolve(path.dirname(file), target);
    if (!existsSync(resolved)) errors.push(`${relative}: 死链 ${match[1]}`);
  }

  for (const match of text.matchAll(/`(src\/[A-Za-z0-9_./-]+)`/g)) {
    const sourcePath = match[1];
    if (!existsSync(path.join(root, sourcePath))) {
      errors.push(`${relative}: 源码路径不存在 ${sourcePath}`);
    }
  }

  if (relative !== "INDEX.md" && relative !== "SOURCEMAP.md") {
    const linked = indexText.includes(`](${relative})`) || indexText.includes(`](${relative}#`);
    if (!linked) errors.push(`${relative}: 未收录到 INDEX.md`);
  }
}

// ---------------------------------------------------------------------------
// 4. INDEX 关键词照抄检查：组件篇必须带关键词后缀，其他带「关键词：」的行也必须一致
// ---------------------------------------------------------------------------
function parseIndexLineKeywords(line) {
  const m = line.match(/关键词：([^（）\n]+)$/);
  if (!m) return null;
  return m[1].split(",").map((s) => s.trim()).filter(Boolean);
}

function extractIndexDocRel(line) {
  const m = line.match(/\]\(([^)#]+?)(?:#[^)]*)?\)/);
  return m ? m[1] : null;
}

for (const line of indexLines) {
  if (!line.includes("](")) continue;
  const rel = extractIndexDocRel(line);
  if (!rel || rel === "INDEX.md" || rel === "SOURCEMAP.md") continue;
  const text = pageTextByRel.get(rel);
  const hasKwSuffix = line.includes("关键词：");
  const isCompDoc = rel.startsWith("30.components/") && rel !== "30.components/README.md";
  if (isCompDoc && !hasKwSuffix && line.includes(`](${rel})`)) {
    errors.push(`INDEX.md: 组件索引行缺少「关键词：」后缀 (${rel})`);
    continue;
  }
  if (hasKwSuffix && text) {
    const idxKws = parseIndexLineKeywords(line);
    const fmKws = pageKeywordsByRel.get(rel);
    if (!fmKws || !idxKws || fmKws.join(",") !== idxKws.join(",")) {
      errors.push(`INDEX.md: keywords 与 front-matter 不一致 (${rel})`);
    }
  }
}

// ---------------------------------------------------------------------------
// 5. 组件 README / INDEX / SOURCEMAP 反查与一一对应、防幽灵页、计数与分组
// ---------------------------------------------------------------------------
const compReadmeRel = "30.components/README.md";
const compReadmePath = path.join(referenceDir, compReadmeRel);
const sourcemapPath = path.join(referenceDir, "SOURCEMAP.md");
const sourcemapText = existsSync(sourcemapPath) ? readFileSync(sourcemapPath, "utf8") : "";
const compReadmeText = existsSync(compReadmePath) ? readFileSync(compReadmePath, "utf8") : "";

// 只把列表项（- [名称](...)）视为组件总目录的清单登记链接，避免被散文段落里的提及链接掩盖漏登
const compReadmeLinks = new Set();
for (const line of compReadmeText.split(/\r?\n/)) {
  if (!/^\s*[-*]\s+\[[^\]]+\]\(/.test(line)) continue;
  for (const item of resolveLinksFrom(line, path.dirname(compReadmePath))) {
    const relToRef = posix(path.relative(referenceDir, item.abs));
    if (relToRef.startsWith("30.components/") && relToRef.endsWith(".md") && relToRef !== compReadmeRel) {
      compReadmeLinks.add(relToRef);
    }
  }
}

// SOURCEMAP 候选行：源码目录前缀 + 文档链接
const smRows = [];
for (const line of sourcemapText.split(/\r?\n/)) {
  if (!line.startsWith("|")) continue;
  const cells = line.split("|").slice(1, -1).map((s) => s.trim());
  if (cells.length < 2 || /^[\s:-]+$/.test(cells[0])) continue;
  const srcDirs = [...cells[0].matchAll(/`([^`]+)`/g)]
    .map((m) => m[1])
    .filter((s) => s.startsWith("src/lib/") && s.endsWith("/"));
  const links = [...cells[1].matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)]
    .map((m) => ({ label: m[1], target: m[2].split("#")[0] }))
    .filter((l) => l.target.startsWith("30.components/") && l.target.endsWith(".md") && l.target !== compReadmeRel);
  if (srcDirs.length > 0 && links.length > 0) smRows.push({ srcDirs, links });
}

const expectedComponentDocs = new Map(); // key -> rel
for (const comp of components) {
  const matches = [];
  for (const row of smRows) {
    const dirMatches = row.srcDirs.filter((s) => comp.compDirRel.startsWith(s));
    if (dirMatches.length === 0) continue;
    const maxLen = Math.max(...dirMatches.map((s) => s.length));
    for (const link of row.links) {
      matches.push({
        target: link.target,
        exactLabel: link.label === comp.key ? 1 : 0,
        prefixLen: maxLen,
      });
    }
  }
  matches.sort((a, b) => b.exactLabel - a.exactLabel || b.prefixLen - a.prefixLen);
  const best = matches[0];
  if (!best || matches.filter((m) => m.exactLabel === best.exactLabel && m.prefixLen === best.prefixLen && m.target !== best.target).length > 0) {
    errors.push(`${comp.key}: SOURCEMAP.md 未找到唯一组件目录映射（源码目录 ${comp.compDirRel}）`);
    continue;
  }
  const docRel = best.target;
  expectedComponentDocs.set(comp.key, docRel);
  const docAbs = path.join(referenceDir, docRel);
  const docText = pageTextByRel.get(docRel);
  if (!existsSync(docAbs) || docText === undefined) {
    errors.push(`${comp.key}: 组件文档不存在 ${docRel}（SOURCEMAP.md 映射目标）`);
  } else {
    if (!docText.includes(comp.key)) {
      errors.push(`${comp.key}: 组件文档 ${docRel} 正文未包含组件名`);
    }
    if (docRel.split("/").pop() === "README.md") {
      errors.push(`${comp.key}: 组件文档映射到了 README.md`);
    }
  }

  // 必须出现在组件总目录链接集合中
  if (!compReadmeLinks.has(docRel)) {
    errors.push(`${comp.key}: 组件文档未在 30.components/README.md 列出 (${docRel})`);
  }

  // 必须被 INDEX 收录且关键词照抄（上方通用循环在漏后缀时已报；此处补精确定位到组件名）
  const inIndex = indexLines.some((l) => l.includes(`](${docRel})`) || l.includes(`](${docRel}#`));
  if (!inIndex) {
    errors.push(`${comp.key}: 组件文档未收录到 INDEX.md (${docRel})`);
  }

  // 组件元信息 sanity：全局注册名与 comType 应能从 install 解析到（若源码采用该模式）
  if (comp.globalNames.length > 0 && !comp.globalNames.includes(comp.key)) {
    errors.push(`${comp.key}: install 的全局注册名 ${comp.globalNames.join(", ")} 与组件键不一致`);
  }
}

// 一一对应：28 个组件必须映射到 28 篇不同文档，30.components 下不得有幽灵页或漏页
const uniqueDocSet = new Set(expectedComponentDocs.values());
if (uniqueDocSet.size !== totalComponents) {
  errors.push(`默认组件与组件文档不是一一对应：组件 ${totalComponents} 个，映射文档 ${uniqueDocSet.size} 篇`);
}
for (const rel of pageTextByRel.keys()) {
  if (rel.startsWith("30.components/") && rel !== compReadmeRel && !uniqueDocSet.has(rel)) {
    errors.push(`${rel}: 组件参考页不属于六个默认 TiComSet 映射（疑似幽灵页或未默认注册组件页）`);
  }
}
for (const rel of compReadmeLinks) {
  if (!uniqueDocSet.has(rel)) {
    errors.push(`${rel}: 30.components/README.md 链接了不属于默认组件集合的页面`);
  }
}
for (const line of indexLines) {
  const rel = extractIndexDocRel(line);
  if (rel && rel.startsWith("30.components/") && rel !== compReadmeRel && !uniqueDocSet.has(rel)) {
    errors.push(`INDEX.md: 收录了不属于默认组件集合的组件页 (${rel})`);
  }
}

// 计数与分组口径
const groupSummaryRe = /共\s*\*\*(\d+)\s*个\*\*（(\d+)\s*组默认\s*TiComSet：([^）]+)）/;
const summaryMatch = compReadmeText.match(groupSummaryRe);
if (!summaryMatch) {
  errors.push(`${compReadmeRel}: 缺少「共 **N 个**（G 组默认 TiComSet：分组 数量…）」计数与分组声明`);
} else {
  if (Number(summaryMatch[1]) !== totalComponents) {
    errors.push(`${compReadmeRel}: 组件总数不符，文档写 ${summaryMatch[1]}，源码默认 TiComSet 实测 ${totalComponents}`);
  }
  if (Number(summaryMatch[2]) !== groupNames.length) {
    errors.push(`${compReadmeRel}: 组件分组数不符，文档写 ${summaryMatch[2]} 组，源码注册 ${groupNames.length} 组`);
  }
  const statedGroups = {};
  for (const gm of summaryMatch[3].matchAll(/([A-Za-z0-9_]+)\s+(\d+)/g)) {
    statedGroups[gm[1]] = Number(gm[2]);
  }
  for (const [g, n] of Object.entries(groupCounts)) {
    if (statedGroups[g] !== n) {
      errors.push(`${compReadmeRel}: 分组 ${g} 数量不符，文档写 ${statedGroups[g] ?? "未列"}，源码默认 TiComSet 为 ${n}`);
    }
  }
  for (const g of Object.keys(statedGroups)) {
    if (!(g in groupCounts)) errors.push(`${compReadmeRel}: 文档列出源码不存在的分组 ${g}`);
  }
}

const indexCountMatch = indexText.match(/当前\s*(\d+)\s*个默认注册组件/);
if (!indexCountMatch || Number(indexCountMatch[1]) !== totalComponents) {
  errors.push(`INDEX.md: 默认组件计数口径与源码不符（文档为 ${indexCountMatch ? indexCountMatch[1] : "缺失"}，源码为 ${totalComponents}）`);
}
const refReadmeText = pageTextByRel.get("README.md") || "";
const refCountMatch = refReadmeText.match(/当前\s*(\d+)\s*个(?:默认)?注册组件/);
if (!refCountMatch || Number(refCountMatch[1]) !== totalComponents) {
  errors.push(`doc/reference/README.md: 组件计数口径与源码不符（文档为 ${refCountMatch ? refCountMatch[1] : "缺失"}，源码为 ${totalComponents}）`);
}
const rootReadmePath = path.join(root, "README.md");
if (existsSync(rootReadmePath)) {
  const rootReadmeText = readFileSync(rootReadmePath, "utf8");
  const rootCountMatch = rootReadmeText.match(/等\s*(\d+)\s*个注册组件/);
  if (rootCountMatch && Number(rootCountMatch[1]) !== totalComponents) {
    errors.push(`README.md: 组件计数口径与源码不符（文档为 ${rootCountMatch[1]}，源码为 ${totalComponents}）`);
  }
}

// ---------------------------------------------------------------------------
// 6. 跨库路径格式检查（非 Markdown 链接、工作区根相对逻辑路径、无 ./ ../）与目标存在性
// ---------------------------------------------------------------------------
const crossRefSuffixes = [];
for (const file of files) {
  const relative = posix(path.relative(referenceDir, file));
  const rawText = pageTextByRel.get(relative) ?? readFileSync(file, "utf8");
  const scanText = stripFences(rawText);

  for (const match of scanText.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const target = match[1].trim().replace(/^<|>$/g, "").split("#")[0];
    if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
    if (
      /^(?:\.\.?\/)*(?:tijs|ti-walnut)\//.test(target) ||
      /(?:^|\/)tijs\/doc\//.test(target) ||
      /(?:^|\/)ti-walnut\/doc\//.test(target)
    ) {
      errors.push(`${relative}: 跨库文档引用必须用纯文本 \`tijs/doc/reference/...\`（工作区根相对逻辑路径），不得写成 Markdown 链接: [..](${target})`);
    }
  }

  for (const match of scanText.matchAll(/`([^`\n]+)`/g)) {
    const span = match[1];
    if (span.includes("tijs/doc/") || span.includes("ti-walnut/doc/")) {
      const valid =
        /^(?:tijs|ti-walnut)\/doc\/reference\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*\.md$/.test(span) &&
        !span.split("/").includes("..") &&
        !span.split("/").includes(".");
      if (!valid) {
        errors.push(`${relative}: 跨库路径格式错误，须为工作区根相对纯文本 \`tijs/doc/reference/...md\`（无 ./、../ 前缀）: \`${span}\``);
        continue;
      }
      if (span.startsWith("tijs/doc/")) {
        crossRefSuffixes.push({ rel: relative, span, suffix: span.slice("tijs/".length) });
      } else if (span.startsWith("ti-walnut/doc/")) {
        if (!existsSync(path.join(root, span.slice("ti-walnut/".length)))) {
          errors.push(`${relative}: 跨库路径目标不存在 ${span}（本库 ${root}）`);
        }
      }
    }
  }

  for (const match of scanText.matchAll(/(?<![\w/])(?:\.\.?\/)+tijs\/doc\/[A-Za-z0-9_.\/-]+/g)) {
    errors.push(`${relative}: 跨库路径不得带 ./ 或 ../ 前缀: ${match[0]}`);
  }
}

if (!cli.skipCrossLibExists && crossRefSuffixes.length > 0 && !tijsRoot) {
  errors.push(`未找到 TiJS 文档根（共 ${crossRefSuffixes.length} 处 tijs/doc 引用待核存在性）。请用 --tijs-root <dir> 或环境变量 TIJS_ROOT 指定，或在脱离工作区的 CI 中显式传 --skip-cross-lib-exists（仍做格式检查）。`);
}
if (tijsRoot && !cli.skipCrossLibExists && existsSync(path.join(tijsRoot, "doc", "reference"))) {
  for (const item of crossRefSuffixes) {
    if (!existsSync(path.join(tijsRoot, item.suffix))) {
      errors.push(`${item.rel}: 跨库路径目标不存在 ${item.span}（TiJS 根 ${tijsRoot}）`);
    }
  }
}

if (errors.length > 0) {
  console.error(`文档检查失败，共 ${errors.length} 项：`);
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  const groupDesc = groupNames.map((g) => `${g} ${groupCounts[g]}`).join("、");
  console.log(`组件反向核对通过：${groupNames.length} 组 ${totalComponents} 个（${groupDesc}）。`);
  console.log(
    `文档检查通过：${files.length} 篇；done ${statusCount.done}，draft ${statusCount.draft}，deprecated ${statusCount.deprecated}。`
  );
  if (cli.skipCrossLibExists) {
    console.log("提示：已显式传 --skip-cross-lib-exists，跳过 TiJS 跨库路径存在性检查（格式检查已执行）。");
  }
}
