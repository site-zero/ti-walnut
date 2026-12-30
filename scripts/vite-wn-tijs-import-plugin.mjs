import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

/**
 * Walnut ./runtime 构建专用：TiJS 根桶导入解耦插件与零根桶泄漏断言。
 *
 * - 把 src 内 `import { X } from "@site0/tijs"` 中的运行时值导入改从 `@site0/tijs/kit` 导入；
 * - 纯类型导入保持 `import type { ... } from "@site0/tijs"`（编译期擦除，产物 JS 零根桶引用）；
 * - 若源码使用了 kit 尚未导出的新值符号，Rollup 会因标识符未定义直接构建失败（绝不静默漏打包）；
 * - writeBundle 断言 dist/runtime 下所有 .js 产物不存在任何来自 "@site0/tijs" 根桶的静态 import/export。
 */
export function wnTijsImportRewritePlugin() {
  const require = createRequire(import.meta.url);
  const pkgJsonPath = require.resolve("@site0/tijs/package.json");
  const tiPkgRoot = path.dirname(pkgJsonPath);
  const kitDistPath = path.join(tiPkgRoot, "dist/runtime/kit.es.js");

  const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
  const srcRoot = path.join(repoRoot, "src").split("\\").join("/");

  let kitNames = new Set();

  function readKitExportNames() {
    if (!fs.existsSync(kitDistPath)) {
      throw new Error(`[wn-tijs-rewrite] 找不到 TiJS kit 产物: ${kitDistPath}，请先在 ../tijs 执行 npm run build（需 >= 1.11.12）`);
    }
    const txt = fs.readFileSync(kitDistPath, "utf8");
    const sf = ts.createSourceFile(kitDistPath, txt, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS);
    const names = new Set();
    for (const st of sf.statements) {
      if (ts.isExportDeclaration(st) && st.exportClause) {
        if (ts.isNamedExports(st.exportClause)) {
          for (const el of st.exportClause.elements) names.add(el.name.text);
        } else if (ts.isNamespaceExport(st.exportClause)) {
          names.add(st.exportClause.name.text);
        }
      } else if (ts.isExportAssignment(st) === false && (st.modifiers || []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
        if (ts.isVariableStatement(st)) {
          for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name)) names.add(d.name.text);
        } else if ((ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st)) && st.name) {
          names.add(st.name.text);
        }
      }
    }
    return names;
  }

  return {
    name: "ti-walnut-tijs-import-rewrite",
    enforce: "pre",
    buildStart() {
      kitNames = readKitExportNames();
      if (!kitNames.has("Str") || !kitNames.has("TiIcon")) {
        throw new Error(`[wn-tijs-rewrite] TiJS kit 导出解析异常（仅解析到 ${kitNames.size} 个符号）`);
      }
    },
    transform(code, id) {
      const cleanId = id.split("?")[0].split("\\").join("/");
      if (!cleanId.startsWith(srcRoot + "/")) return null;
      if (cleanId.includes("/__tests__/") || cleanId.endsWith(".test.ts")) return null;
      if (!cleanId.endsWith(".ts") && !cleanId.endsWith(".vue")) return null;
      if (!code.includes("@site0/tijs")) return null;

      const re = /import\s+(type\s+)?\{([^}]*)\}\s*from\s*["']@site0\/tijs["']\s*;?/g;
      let changed = false;
      const out = code.replace(re, (full, typeKeyword, inner, offset) => {
        const lineStart = code.lastIndexOf("\n", offset) + 1;
        if (code.slice(lineStart, offset).trim().startsWith("//")) return full;

        const valueParts = [];
        const typeParts = [];
        for (const rawPart of inner.split(",")) {
          const part = rawPart.split("\n").map((l) => l.replace(/\/\/.*$/, "").trim()).filter(Boolean).join(" ");
          if (!part) continue;
          let p2 = part;
          let isType = !!typeKeyword;
          if (p2.startsWith("type ")) {
            isType = true;
            p2 = p2.slice(5).trim();
          }
          const m = /^(\w+)(?:\s+as\s+(\w+))?$/.exec(p2);
          if (!m) continue;
          const imported = m[1];
          const local = m[2] || m[1];
          const pretty = imported === local ? imported : `${imported} as ${local}`;
          if (!isType && kitNames.has(imported)) valueParts.push(pretty);
          else typeParts.push(pretty);
        }

        const lines = [];
        if (valueParts.length) lines.push(`import { ${valueParts.join(", ")} } from "@site0/tijs/kit";`);
        if (typeParts.length) lines.push(`import type { ${typeParts.join(", ")} } from "@site0/tijs";`);
        if (!lines.length) return full;
        changed = true;
        return lines.join("\n");
      });

      return changed ? { code: out, map: null } : null;
    },
    writeBundle(_options, bundle) {
      const runtimeDir = path.join(repoRoot, "dist/runtime");
      const offenders = [];
      for (const [fileName, output] of Object.entries(bundle || {})) {
        if (output.type !== "chunk") continue;
        for (const imp of output.imports || []) {
          if (imp === "@site0/tijs" || imp === "@site0/ti-walnut") {
            offenders.push(fileName + " -> static import " + imp);
          }
        }
        for (const exp of output.exports || []) void exp;
        const code = output.code || "";
        if (/export\s+[^'"]*\sfrom\s*["']@site0\/tijs["']/.test(code)) {
          offenders.push(fileName + " -> static re-export @site0/tijs");
        }
      }
      // 同时磁盘扫描兜底（包含非入口 chunk 间接路径）
      const checkDir = (d) => {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
          const p = path.join(d, e.name);
          if (e.isDirectory()) checkDir(p);
          else if (p.endsWith(".js")) {
            const t = fs.readFileSync(p, "utf8");
            if (/from\s*["']@site0\/tijs["']/.test(t) || /from\s*["']@site0\/ti-walnut["']/.test(t)) {
              offenders.push(path.relative(runtimeDir, p));
            }
          }
        }
      };
      if (fs.existsSync(runtimeDir)) checkDir(runtimeDir);
      if (offenders.length) {
        throw new Error(`[wn-tijs-rewrite] ./runtime 产物检测到 @site0/tijs 根桶静态引用（禁止）：\n` + offenders.join("\n"));
      }
      void _options;
    },
  };
}
