#!/usr/bin/env node
/**
 * Walnut 分组与纯元数据同步脚本：
 * - 从六个分类桶默认导出对象解析真实的 28 个注册键 -> Info 变量与声明文件；
 * - 加上固定兼容别名 WnLazzyProxy（定义在 src/lib/wn-lazy-proxy-alias.ts）共 29 键；
 * - 按 src/runtime/load-mode.ts 中的 WN_GROUP_MEMBERS / wn_mode_map 校验分组完备性、互斥性与模式引用合法性；
 * - 生成 src/runtime/groups/<group>.ts（7 个分组真实 Info 聚合入口）与 src/meta/com-metas.ts（纯元数据，零 .vue 引用）。
 *
 * 用法：
 *   node scripts/sync-wn-groups.mjs          # 写入生成
 *   node scripts/sync-wn-groups.mjs --check  # 仅校验，漂移时退出码 1（用于 build 门禁）
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const srcRoot = path.join(repoRoot, "src");
const checkOnly = process.argv.includes("--check");

const CATEGORY_BARRELS = ["action", "edit", "input", "shelf", "tile", "view"];
const ALIAS_KEY = "WnLazzyProxy";

function toPosix(p) {
  return p.split(path.sep).join("/");
}

function normalizeEol(text) {
  return text.replace(/\r\n?/g, "\n");
}

function relImport(fromFile, targetAbsFile) {
  let r = toPosix(path.relative(path.dirname(fromFile), targetAbsFile));
  r = r.replace(/\.(ts|tsx)$/, "");
  if (!r.startsWith(".")) r = "./" + r;
  return r;
}

function parseSf(file) {
  return ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
}

function unwrapAs(node) {
  let cur = node;
  while (ts.isAsExpression(cur) || ts.isSatisfiesExpression(cur)) cur = cur.expression;
  return cur;
}

/** TiComRace 枚举键 -> 字符串值 */
function readRaceEnumMap() {
  const tiEntry = path.join(repoRoot, "node_modules/@site0/tijs/package.json");
  // 直接读本地源码枚举（与安装版本一致时保持一致；若 yarn link 不可用则回退到字符串同名）
  const candidates = [
    path.resolve(repoRoot, "../tijs/src/_type/core-types.ts"),
  ];
  const out = {};
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      const sf = parseSf(c);
      for (const st of sf.statements) {
        if (ts.isEnumDeclaration(st) && st.name.text === "TiComRace") {
          for (const m of st.members) {
            const k = m.name.getText(sf).replace(/['"]/g, "");
            out[k] = m.initializer && ts.isStringLiteral(m.initializer) ? m.initializer.text : k;
          }
        }
      }
      if (Object.keys(out).length) return out;
    }
  }
  for (const k of ["INPUT", "EDIT", "SHELF", "ACTION", "TILE", "PLAY", "VIEW", "INNER"]) out[k] = k;
  return out;
}

function collectInfoDecls() {
  const byFileVar = new Map();
  const byVar = new Map();
  function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) {
        if (e.name !== "__tests__" && e.name !== "example") walk(p);
      } else if (e.name.endsWith("-index.ts")) {
        const sf = parseSf(p);
        const constVals = {};
        for (const st of sf.statements) {
          if (ts.isVariableStatement(st)) {
            for (const dec of st.declarationList.declarations) {
              if (ts.isIdentifier(dec.name) && dec.initializer && ts.isStringLiteral(dec.initializer)) {
                constVals[dec.name.text] = dec.initializer.text;
              }
            }
          }
        }
        for (const st of sf.statements) {
          if (!ts.isVariableStatement(st)) continue;
          for (const dec of st.declarationList.declarations) {
            if (!dec.type || !dec.type.getText(sf).includes("TiComInfo") || !dec.initializer || !ts.isObjectLiteralExpression(dec.initializer)) continue;
            const varName = dec.name.getText(sf);
            const info = { absFile: p, relFile: toPosix(path.relative(srcRoot, p)), varName, name: constVals.COM_TYPE || null, race: null, icon: undefined, text: undefined };
            for (const prop of dec.initializer.properties) {
              if (!ts.isPropertyAssignment(prop)) continue;
              const pn = prop.name.getText(sf).replace(/['"]/g, "");
              const init = prop.initializer;
              if (pn === "name") {
                if (ts.isStringLiteral(init)) info.name = init.text;
                else if (ts.isIdentifier(init) && constVals[init.text]) info.name = constVals[init.text];
              } else if (pn === "race") {
                const m = init.getText(sf).match(/TiComRace\.(\w+)/);
                info.raceKey = m && m[1];
              } else if (pn === "icon" && ts.isStringLiteral(init)) {
                info.icon = init.text;
              } else if (pn === "text" && ts.isStringLiteral(init)) {
                info.text = init.text;
              }
            }
            byFileVar.set(info.relFile + "#" + varName, info);
            if (!byVar.has(varName)) byVar.set(varName, info);
          }
        }
      }
    }
  }
  walk(path.join(srcRoot, "lib"));
  return { byFileVar, byVar };
}

function extractDefaultKeys(raceEnum) {
  const { byVar } = collectInfoDecls();
  const result = {};
  for (const cat of CATEGORY_BARRELS) {
    const f = path.join(srcRoot, "lib", cat, "index.ts");
    const sf = parseSf(f);
    const importMap = {};
    for (const st of sf.statements) {
      if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier) && st.importClause?.namedBindings && ts.isNamedImports(st.importClause.namedBindings)) {
        for (const el of st.importClause.namedBindings.elements) {
          importMap[el.name.text] = (el.propertyName || el.name).text;
        }
      }
    }
    for (const st of sf.statements) {
      if (!ts.isExportAssignment(st)) continue;
      const obj = unwrapAs(st.expression);
      if (!ts.isObjectLiteralExpression(obj)) continue;
      for (const p of obj.properties) {
        if (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) {
          const key = p.name.getText(sf).replace(/['"]/g, "");
          const localVar = ts.isPropertyAssignment(p) ? p.initializer.getText(sf) : key;
          const importedVar = importMap[localVar];
          const info = importedVar && byVar.get(importedVar);
          if (!info) throw new Error(`无法从声明解析默认导出键 ${key} -> ${localVar}（imported: ${importedVar || "?" }）`);
          if (!info.raceKey || !raceEnum[info.raceKey]) throw new Error(`组件 ${key} 的 Info.race 非法: ${info.raceKey}`);
          result[key] = { ...info, race: raceEnum[info.raceKey] };
        }
      }
    }
  }
  return result;
}

function readLoadMode() {
  const f = path.join(srcRoot, "runtime/load-mode.ts");
  const sf = parseSf(f);
  let groups = null;
  const groupMembers = {};
  const modeMap = {};
  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st)) continue;
    for (const d of st.declarationList.declarations) {
      const dn = d.name.getText(sf);
      if (dn === "WN_GROUPS") {
        groups = unwrapAs(d.initializer).elements.map((e) => e.text);
      } else if (dn === "WN_GROUP_MEMBERS") {
        for (const prop of unwrapAs(d.initializer).properties) {
          if (!ts.isPropertyAssignment(prop)) continue;
          const g = prop.name.getText(sf).replace(/['"]/g, "");
          groupMembers[g] = unwrapAs(prop.initializer).elements.map((el) => el.text);
        }
      } else if (dn === "wn_mode_map") {
        for (const prop of unwrapAs(d.initializer).properties) {
          if (!ts.isPropertyAssignment(prop)) continue;
          const m = prop.name.getText(sf).replace(/['"]/g, "");
          modeMap[m] = unwrapAs(prop.initializer).elements.map((el) => el.text);
        }
      }
    }
  }
  if (!groups || !groups.length) throw new Error("load-mode.ts 缺少 WN_GROUPS");
  return { groups, groupMembers, modeMap };
}

function buildAll() {
  const raceEnum = readRaceEnumMap();
  const defaultKeys = extractDefaultKeys(raceEnum);
  const { groups, groupMembers, modeMap } = readLoadMode();
  const groupSet = new Set(groups);

  const expectedKeys = new Set([...Object.keys(defaultKeys), ALIAS_KEY]);
  const seen = new Map();
  for (const [g, keys] of Object.entries(groupMembers)) {
    if (!groupSet.has(g)) throw new Error(`WN_GROUP_MEMBERS 含未在 WN_GROUPS 声明的分组: ${g}`);
    for (const k of keys) {
      if (!expectedKeys.has(k)) throw new Error(`分组 ${g} 引用了非默认注册键/别名: ${k}`);
      if (seen.has(k)) throw new Error(`注册键 ${k} 同时出现在多个分组: ${seen.get(k)} 与 ${g}`);
      seen.set(k, g);
    }
  }
  const missing = [...expectedKeys].filter((k) => !seen.has(k));
  if (missing.length) throw new Error(`以下注册键未分配到任何分组: ${missing.join(", ")}`);
  for (const [m, gs] of Object.entries(modeMap)) {
    for (const g of gs) if (!groupSet.has(g)) throw new Error(`模式 ${m} 引用了未知分组 ${g}`);
  }
  if (modeMap.full) {
    const fullSet = new Set(modeMap.full);
    const missingFull = groups.filter((g) => !fullSet.has(g));
    if (missingFull.length || fullSet.size !== groups.length) {
      throw new Error(`wn_mode_map.full 必须覆盖全部 WN_GROUPS（缺少: ${missingFull.join(", ")}）`);
    }
  }

  const outputs = new Map();
  for (const group of groups) {
    const outFile = path.join(srcRoot, "runtime/groups", `${group}.ts`);
    const keys = groupMembers[group];
    const imports = [];
    const entries = [];
    const usedVars = new Set();
    for (const key of keys) {
      if (key === ALIAS_KEY) {
        const impVar = "wnLazzyProxyInfo";
        usedVars.add(impVar);
        const targetAbs = path.join(srcRoot, "lib/wn-lazy-proxy-alias.ts");
        imports.push(`import { wnLazzyProxyInfo } from "${relImport(outFile, targetAbs)}";`);
        entries.push(`  ${JSON.stringify(key)}: ${impVar},`);
      } else {
        const info = defaultKeys[key];
        let localVar = info.varName;
        if (usedVars.has(localVar) && localVar !== key) {
          localVar = key + "Info";
        }
        usedVars.add(localVar);
        const targetAbs = path.join(srcRoot, info.relFile);
        const imp = localVar === info.varName ? `{ ${info.varName} }` : `{ ${info.varName} as ${localVar} }`;
        imports.push(`import ${imp} from "${relImport(outFile, targetAbs)}";`);
        entries.push(`  ${JSON.stringify(key)}: ${localVar},`);
      }
    }
    const content = [
      "// <auto-generated by scripts/sync-wn-groups.mjs —— 请勿手改；修改分组请在 load-mode.ts 维护后重新运行脚本>",
      'import type { TiComInfo } from "@site0/tijs";',
      ...[...new Set(imports)].sort(),
      "",
      `/** 分组 ${group} 的完整组件 Info（含真实 SFC 与原始 install） */`,
      "export const groupInfos: Record<string, TiComInfo> = {",
      ...entries,
      "};",
      "",
      "export default groupInfos;",
      "",
    ].join("\n");
    outputs.set(outFile, content);
  }

  // 生成纯元数据 com-metas.ts（仅 type 导入，产物 JS 不 import TiJS 或 .vue）
  const metaLines = [
    "// <auto-generated by scripts/sync-wn-groups.mjs —— 纯元数据物料，禁止加入 .vue 或桶值导入>",
    'import type { TiComRace } from "@site0/tijs";',
    'import type { WnGroup } from "../runtime/load-mode";',
    "",
    "export interface WnComMeta {",
    "  name: string;",
    "  race: TiComRace;",
    "  icon?: string;",
    "  text?: string;",
    "  group: WnGroup;",
    "}",
    "",
    "export const WN_COM_METAS: Record<string, WnComMeta> = {",
  ];
  const allKeysSorted = [...expectedKeys].sort();
  for (const key of allKeysSorted) {
    const g = seen.get(key);
    const meta = key === ALIAS_KEY ? { ...defaultKeys.WnLazyProxy, name: ALIAS_KEY } : defaultKeys[key];
    const fields = [`name: ${JSON.stringify(key)}`, `race: ${JSON.stringify(meta.race)} as TiComRace`];
    if (meta.icon !== undefined) fields.push(`icon: ${JSON.stringify(meta.icon)}`);
    if (meta.text !== undefined) fields.push(`text: ${JSON.stringify(meta.text)}`);
    fields.push(`group: ${JSON.stringify(g)} as WnGroup`);
    metaLines.push(`  ${JSON.stringify(key)}: { ${fields.join(", ")} },`);
  }
  metaLines.push("};", "");
  outputs.set(path.join(srcRoot, "meta/com-metas.ts"), metaLines.join("\n"));

  return { outputs, defaultKeys, groupMembers, modeMap };
}

const { outputs } = buildAll();
let drift = 0;
for (const [file, content] of outputs) {
  const existing = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  const isDifferent =
    existing === null || normalizeEol(existing) !== normalizeEol(content);
  if (checkOnly) {
    if (isDifferent) {
      console.error(`[sync-wn-groups] 漂移: ${toPosix(path.relative(repoRoot, file))}`);
      drift++;
    }
  } else {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (isDifferent) fs.writeFileSync(file, content, "utf8");
    console.log(`[sync-wn-groups] 已写入 ${toPosix(path.relative(repoRoot, file))}`);
  }
}

// 检查是否残留已删除分组的旧生成文件
const groupsDir = path.join(srcRoot, "runtime/groups");
if (fs.existsSync(groupsDir)) {
  for (const name of fs.readdirSync(groupsDir)) {
    const full = path.join(groupsDir, name);
    if (name.endsWith(".ts") && !outputs.has(full)) {
      console.error(`[sync-wn-groups] 存在未在 WN_GROUPS 中声明的分组文件: ${toPosix(path.relative(repoRoot, full))}，请手动确认并移除`);
      drift++;
    }
  }
}

if (checkOnly) {
  if (drift) {
    console.error(`[sync-wn-groups] 校验失败（${drift} 处漂移），请执行 node scripts/sync-wn-groups.mjs 更新`);
    process.exit(1);
  }
  console.log("[sync-wn-groups] --check 通过（7 个分组、29 键与纯元数据均最新）");
}
