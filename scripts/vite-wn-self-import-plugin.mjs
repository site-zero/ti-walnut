import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

/**
 * Walnut 构建期自引用解环插件（仅供 vite.runtime.config.ts 与 vite.meta.config.ts 使用，不进发布包）：
 * 将 src 内部 `import { ... } from "@site0/ti-walnut"` / `from "../../.."` / 分类桶自引用
 * 在编译前直接重写到各符号的源定义叶子文件（或 .vue 文件），避免组 chunk 反向静态拉入包根全量桶。
 * 参考并适配自 tijs/scripts/vite-self-import-plugin.mjs。
 */
export function wnSelfImportRewritePlugin() {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(__dirname, "..");
  const srcRoot = path.join(repoRoot, "src");
  let symbolMap = null;

  function buildSymbolMap() {
    const tsConfigPath = path.join(repoRoot, "tsconfig.json");
    const cfg = ts.readConfigFile(tsConfigPath, ts.sys.readFile).config;
    const parsed = ts.parseJsonConfigFileContent(cfg, ts.sys, repoRoot);
    const program = ts.createProgram(parsed.fileNames, parsed.options);
    const checker = program.getTypeChecker();

    const nameMap = {};
    const entryFiles = [
      path.join(srcRoot, "index.ts"),
      path.join(srcRoot, "lib/index.ts"),
    ];
    const exportList = [];
    for (const ef of entryFiles) {
      const esf = program.getSourceFile(ef);
      const esym = esf && checker.getSymbolAtLocation(esf);
      if (esym) for (const ex of checker.getExportsOfModule(esym)) exportList.push(ex);
    }

    function resolveAlias(sym) {
      let cur = sym;
      let guard = 0;
      while (cur && (cur.flags & ts.SymbolFlags.Alias) && guard++ < 20) {
        try {
          const next = checker.getAliasedSymbol(cur);
          if (!next || next === cur) break;
          cur = next;
        } catch {
          break;
        }
      }
      return cur;
    }

    function resolveVueDefaultFromFile(file, exportedName) {
      // 在 *-index.ts 或目录桶文件中追踪 `export { Local as exportedName }` / `import Local from './x.vue'` / `export { default as X } from './x.vue'`
      let sf;
      try {
        sf = ts.createSourceFile(file, ts.sys.readFile(file), ts.ScriptTarget.Latest, true);
      } catch {
        return null;
      }
      const importDefaults = {};
      const exportSpecs = [];
      for (const st of sf.statements) {
        if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier)) {
          if (st.importClause?.name) importDefaults[st.importClause.name.text] = st.moduleSpecifier.text;
          const nb = st.importClause?.namedBindings;
          if (nb && ts.isNamedImports(nb)) {
            for (const el of nb.elements) importDefaults[el.name.text] = st.moduleSpecifier.text + "#" + (el.propertyName || el.name).text;
          }
        } else if (ts.isExportDeclaration(st)) {
          if (st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier)) {
            if (!st.exportClause) continue;
            if (ts.isNamedExports(st.exportClause)) {
              for (const el of st.exportClause.elements) {
                exportSpecs.push({ exported: el.name.text, orig: (el.propertyName || el.name).text, spec: st.moduleSpecifier.text });
              }
            }
          } else if (st.exportClause && ts.isNamedExports(st.exportClause)) {
            for (const el of st.exportClause.elements) {
              exportSpecs.push({ exported: el.name.text, orig: (el.propertyName || el.name).text, spec: null });
            }
          }
        }
      }
      for (const es of exportSpecs) {
        if (es.exported !== exportedName) continue;
        if (es.spec) {
          if (es.orig === "default") {
            const b = path.resolve(path.dirname(file), es.spec);
            for (const cand of [b, b + ".vue", b + ".ts", path.join(b, "index.ts")]) {
              if (ts.sys.fileExists(cand)) return cand;
            }
          }
          const b = path.resolve(path.dirname(file), es.spec);
          let target = null;
          for (const cand of [b, b + ".ts", b + ".vue", path.join(b, "index.ts")]) {
            if (ts.sys.fileExists(cand)) { target = cand; break; }
          }
          if (target) {
            if (target.endsWith(".vue")) return target;
            const sub = resolveVueDefaultFromFile(target, es.orig);
            if (sub) return sub;
          }
        } else if (importDefaults[es.orig] !== undefined) {
          const val = importDefaults[es.orig];
          const spec = val.split("#")[0];
          const b = path.resolve(path.dirname(file), spec);
          for (const cand of [b, b + ".vue", path.join(b, "index.ts")]) {
            if (ts.sys.fileExists(cand)) {
              if (cand.endsWith(".vue")) return cand;
              const sub = resolveVueDefaultFromFile(cand, val.includes("#") ? val.split("#")[1] : es.orig);
              if (sub) return sub;
            }
          }
        }
      }
      if (importDefaults[exportedName]) {
        const spec = importDefaults[exportedName].split("#")[0];
        const b = path.resolve(path.dirname(file), spec);
        for (const cand of [b, b + ".vue", path.join(b, "index.ts")]) {
          if (ts.sys.fileExists(cand) && cand.endsWith(".vue")) return cand;
        }
      }
      return null;
    }

    for (const exp of exportList) {
      if (nameMap[exp.name] || exp.name === "default") continue;
      const name = exp.name;
      const target = resolveAlias(exp);
      const isValue = !!(exp.flags & ts.SymbolFlags.Value) || !!(target && (target.flags & ts.SymbolFlags.Value));

      // namespace export: export * as Foo from '...'
      const rawDecls = exp.getDeclarations() || [];
      const nsDecl = rawDecls.find((d) => d.kind === ts.SyntaxKind.NamespaceExport);
      if (nsDecl) {
        let exportDecl = nsDecl.parent;
        while (exportDecl && !ts.isExportDeclaration(exportDecl)) exportDecl = exportDecl.parent;
        const modSpec = exportDecl && exportDecl.moduleSpecifier;
        if (modSpec && ts.isStringLiteral(modSpec)) {
          const resolvedMod = path.resolve(path.dirname(exportDecl.getSourceFile().fileName), modSpec.text);
          for (const ext of [".ts", "/index.ts"]) {
            if (ts.sys.fileExists(resolvedMod + ext)) {
              nameMap[name] = { kind: "namespace", file: (resolvedMod + ext).split("\\").join("/"), isValue: true };
              break;
            }
          }
          if (nameMap[name]) continue;
        }
      }

      const decls = target?.getDeclarations() || [];
      const directVue = decls.find((d) => d.getSourceFile().fileName.endsWith(".vue"));
      if (directVue) {
        nameMap[name] = { kind: "default", file: directVue.getSourceFile().fileName.split("\\").join("/"), isValue: true };
        continue;
      }

      // 优先从原始 export 声明文件追踪本地 .vue 默认导入（避免命中 vite-env.d.ts 通配模块声明）
      for (const d of rawDecls) {
        const f = d.getSourceFile().fileName;
        if (f.includes("index.ts")) {
          const vf = resolveVueDefaultFromFile(f, name);
          if (vf) {
            nameMap[name] = { kind: "default", file: vf.split("\\").join("/"), isValue: true };
            break;
          }
        }
      }
      if (nameMap[name]) continue;

      const candFiles = [];
      for (const d of decls) {
        const f = d.getSourceFile().fileName.split("\\").join("/");
        const bn = path.basename(f);
        if (bn === "index.ts" || bn.endsWith(".d.ts")) continue;
        candFiles.push(f);
      }
      if (!candFiles.length) {
        for (const d of rawDecls) {
          const f = d.getSourceFile().fileName.split("\\").join("/");
          if (!f.endsWith("index.ts")) candFiles.push(f);
        }
      }
      if (!candFiles.length) continue;
      const chosen = isValue ? (candFiles.find((f) => !f.endsWith("-types.ts")) || candFiles[0]) : candFiles[0];
      const csf = program.getSourceFile(chosen);
      const csym = csf && checker.getSymbolAtLocation(csf);
      let exportName = name;
      if (csym) {
        for (const e2 of checker.getExportsOfModule(csym)) {
          if (resolveAlias(e2) === target || e2 === exp) {
            exportName = e2.name;
            break;
          }
        }
      }
      nameMap[name] = {
        kind: exportName === "default" ? "default" : "named",
        exportName,
        file: chosen,
        isValue,
      };
    }
    return nameMap;
  }

  const barrelPaths = new Set(
    [
      path.join(srcRoot, "index.ts"),
      path.join(srcRoot, "lib/index.ts"),
      ...["action", "edit", "input", "shelf", "tile", "view"].map((c) => path.join(srcRoot, "lib", c, "index.ts")),
    ].map((p) => p.split("\\").join("/"))
  );

  return {
    name: "ti-walnut-self-import-rewrite",
    enforce: "pre",
    resolveId(source, importer) {
      // 兼容少量越过 src 指到仓库根的相对自引用（如 ../../.. 或 ../../../../..）：固定转到 src/index.ts，
      // 避免被 package.json exports 解析成旧的 dist/ti-walnut.es.js 打进按需产物。
      if (!importer || !source.startsWith(".")) return null;
      const cleanImporter = importer.split("?")[0];
      const resolved = path.resolve(path.dirname(cleanImporter), source);
      if (resolved === repoRoot) return path.join(srcRoot, "index.ts");
      return null;
    },
    buildStart() {
      symbolMap = buildSymbolMap();
    },
    transform(code, id) {
      const cleanId = id.split("?")[0].split("\\").join("/");
      if (!cleanId.startsWith(srcRoot.split("\\").join("/") + "/")) return null;
      if (cleanId.includes("/__tests__/") || cleanId.endsWith(".test.ts")) return null;
      if (!cleanId.endsWith(".ts") && !cleanId.endsWith(".vue")) return null;
      if (!code.includes("@site0/ti-walnut") && !/from\s*['"]\.{2}/.test(code)) return null;
      if (!symbolMap) symbolMap = buildSymbolMap();

      const baseDir = path.dirname(cleanId);
      function resolveSpec(spec) {
        if (spec === "@site0/ti-walnut") return path.join(srcRoot, "index.ts").split("\\").join("/");
        if (!spec.startsWith(".")) return null;
        const rawAbs = path.resolve(baseDir, spec);
        if (rawAbs === repoRoot) return path.join(srcRoot, "index.ts").split("\\").join("/");
        const p = rawAbs.split("\\").join("/");
        for (const cand of [p, p + ".ts", p + ".vue", p + "/index.ts"]) {
          if (ts.sys.fileExists(cand)) return cand.split("\\").join("/");
        }
        return null;
      }

      const re = /import\s+(type\s+)?\{([^}]*)\}\s*from\s*["']([^"']+)["']\s*;?/g;
      let changed = false;
      const out = code.replace(re, (full, typeKeyword, inner, spec, offset) => {
        const lineStart = code.lastIndexOf("\n", offset) + 1;
        if (code.slice(lineStart, offset).trim().startsWith("//")) return full;
        const resolved = resolveSpec(spec);
        if (!resolved || !barrelPaths.has(resolved)) return full;

        const items = [];
        for (const rawPart of inner.split(",")) {
          const part = rawPart.split("\n").map((l) => l.replace(/\/\/.*$/, "").trim()).filter(Boolean).join(" ");
          if (!part) continue;
          let p2 = part;
          let explicitType = !!typeKeyword;
          if (p2.startsWith("type ")) {
            explicitType = true;
            p2 = p2.slice(5).trim();
          }
          const m = /^(\w+)(?:\s+as\s+(\w+))?$/.exec(p2);
          if (!m) continue;
          items.push({ imported: m[1], local: m[2] || m[1], isType: explicitType });
        }
        if (!items.length) return full;

        const groups = new Map();
        for (const it of items) {
          const info = symbolMap[it.imported];
          if (!info) continue;
          const g = groups.get(info.file) || { typeItems: [], valItems: [] };
          if (info.kind === "namespace") {
            if (it.isType) return; // namespace 类型导入极少见，跳过由兜底处理
            g.valItems.push({ text: it.local, ns: true });
          } else if (it.isType || !info.isValue) {
            if (info.kind === "default") g.valItems.push({ text: it.local, def: true });
            else g.typeItems.push(info.exportName === it.local ? info.exportName : `${info.exportName} as ${it.local}`);
          } else if (info.kind === "default") {
            g.valItems.push({ text: it.local, def: true });
          } else {
            g.valItems.push({ text: info.exportName === it.local ? info.exportName : `${info.exportName} as ${it.local}` });
          }
          groups.set(info.file, g);
        }
        if (!groups.size) return full;

        const lines = [];
        for (const [file, g] of groups) {
          for (const nsItem of g.valItems.filter((v) => v.ns)) {
            lines.push(`import * as ${nsItem.text} from "${file}";`);
          }
          const defaultItems = g.valItems.filter((v) => v.def);
          const namedItems = g.valItems.filter((v) => !v.def && !v.ns).map((v) => v.text);
          for (const defaultItem of defaultItems) {
            lines.push(`import ${defaultItem.text} from "${file}";`);
          }
          if (namedItems.length) lines.push(`import { ${namedItems.join(", ")} } from "${file}";`);
          if (g.typeItems.length) lines.push(`import type { ${g.typeItems.join(", ")} } from "${file}";`);
        }
        if (!lines.length) return full;
        changed = true;
        return lines.join("\n");
      });
      return changed ? { code: out, map: null } : null;
    },
  };
}
