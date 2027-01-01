import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

/**
 * 自动识别“链接源码工程”与“普通 npm 安装”的 @site0/ti-walnut Vite 插件。
 *
 * 判定依据：
 * - 普通 npm 安装：package.json `files` 只发布 dist/types/assets 与插件本身，包目录里没有 src/，插件自动 no-op（走 dist）。
 * - yarn link / npm link 到 ti-walnut 仓库：包目录里有 src/index.ts，插件自动让 dev 与 build 都走 src 源码，
 *   无需先跑 ti-walnut 的 build（改源码即热更新，build 拿到的也是最新源码而非旧 dist）。
 *
 * 可选参数 options.mode：'auto'（默认，按 src/ 是否存在自动判定）| 'source'（强制源码）| 'dist'（强制 dist）。
 * 也可用环境变量 TI_WALNUT_SOURCE=source|dist（或 1|0）覆盖。
 */
export function tiWalnutSourcePlugin(options = {}) {
  const envFlag = process.env.TI_WALNUT_SOURCE;
  const envMode =
    envFlag === "0" || envFlag === "false" || envFlag === "dist"
      ? "dist"
      : envFlag === "1" || envFlag === "true" || envFlag === "source"
        ? "source"
        : undefined;
  const mode = options.mode || envMode || "auto";

  let walnutRoot = null;
  let srcDir = null;
  let indexFile = null;

  function locateWalnutRoot(appRoot) {
    try {
      const req = createRequire(path.join(appRoot, "package.json"));
      const pkgJsonPath = req.resolve("@site0/ti-walnut/package.json");
      return fs.realpathSync(path.dirname(pkgJsonPath));
    } catch {
      try {
        return fs.realpathSync(fileURLToPath(new URL(".", import.meta.url)));
      } catch {
        return null;
      }
    }
  }

  return {
    name: "ti-walnut-source-plugin",
    enforce: "pre",

    config(userConfig) {
      const appRoot = path.resolve(userConfig.root || process.cwd());
      const root = locateWalnutRoot(appRoot);
      if (!root) return {};

      const candidateSrcDir = path.join(root, "src");
      const candidateIndex = path.join(candidateSrcDir, "index.ts");
      const hasSrc = fs.existsSync(candidateIndex);

      const enabled = mode === "source" ? true : mode === "dist" ? false : hasSrc;
      if (!enabled) {
        if (mode === "source" && !hasSrc) {
          console.warn(
            `[ti-walnut-source-plugin] 指定了 source 模式，但包目录缺少 src/index.ts（${root}），回退使用 dist。`
          );
        }
        return {};
      }

      walnutRoot = root;
      srcDir = candidateSrcDir;
      indexFile = candidateIndex;
      const s = (rel) => path.join(root, rel).replace(/\\/g, "/");
      // 显式设置 fs.allow 会替换 Vite 默认探测的应用根目录，因此必须把宿主 root 与用户已有配置一并合并
      const rawUserAllow = userConfig.server?.fs?.allow;
      const userAllow = rawUserAllow
        ? (Array.isArray(rawUserAllow) ? rawUserAllow : [rawUserAllow]).map((p) =>
            path.resolve(appRoot, p)
          )
        : [];
      const fsAllow = [...new Set([appRoot, root, ...userAllow])];

      return {
        resolve: {
          alias: [
            // 精确匹配主入口与按需子入口，全部指向源码，防止源码与 dist 混用产生两份组件注册表
            { find: /^@site0\/ti-walnut$/, replacement: s("src/index.ts") },
            { find: /^@site0\/ti-walnut\/meta$/, replacement: s("src/meta/index.ts") },
            { find: /^@site0\/ti-walnut\/runtime$/, replacement: s("src/runtime/index.ts") },
          ],
          // 确保 ti-walnut 源码与宿主共用同一个 Vue / Vue Router 实例（tijs 由 tijsSourcePlugin 或 dist 引入）
          dedupe: ["vue", "vue-router"],
        },
        optimizeDeps: {
          exclude: ["@site0/ti-walnut"],
        },
        server: {
          fs: {
            allow: fsAllow,
          },
        },
      };
    },

    resolveId(source, importer) {
      // 与 ti-walnut vite.config.ts 的 ti-walnut-self-root 一致：仅把越过 src 精确解析到仓库根或 src 根的
      // 相对导入转到 src/index.ts，不影响解析到 src/lib 的 ../../..，也不影响宿主应用自己的相对路径。
      if (!walnutRoot || !importer || !source.startsWith(".")) return null;
      const cleanImporter = importer.split("?")[0];
      const cleanDir = path.resolve(cleanImporter);
      if (!cleanDir.startsWith(srcDir)) return null;
      const resolved = path.resolve(path.dirname(cleanImporter), source);
      if (resolved === walnutRoot || resolved === srcDir) {
        return indexFile;
      }
      return null;
    },
  };
}
