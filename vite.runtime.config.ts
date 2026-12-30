import vue from "@vitejs/plugin-vue";
import path from "path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { wnSelfImportRewritePlugin } from "./scripts/vite-wn-self-import-plugin.mjs";
import { wnTijsImportRewritePlugin } from "./scripts/vite-wn-tijs-import-plugin.mjs";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

// 按需运行时入口构建：入口 + 7 个 WnGroup 分组全部作为显式 entry，Rollup 原生保证每组一个独立 chunk，
// 跨组共享的 Walnut 模块自动提取到 dist/runtime/chunks/ 下。
// 不写入全局预填副作用；外部仅保留 vue 与 @site0/tijs（含 @site0/tijs/runtime 子路径）。
export default defineConfig({
  plugins: [wnSelfImportRewritePlugin(), wnTijsImportRewritePlugin(), vue()],
  resolve: {
    alias: [
      // 兜底：未被插件重写的自引用不指向包根 barrel
      {
        find: /^@site0\/ti-walnut$/,
        replacement: path.resolve(rootDir, "src/runtime/self-shim.ts"),
      },
      {
        find: /^vue$/,
        replacement: "vue/dist/vue.esm-bundler.js",
      },
    ],
  },
  css: {
    preprocessorOptions: {
      scss: { api: "modern-compiler" },
    },
  },
  build: {
    outDir: "dist/runtime",
    emptyOutDir: true,
    sourcemap: true,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 800,
    lib: {
      entry: {
        index: path.resolve(rootDir, "src/runtime/index.ts"),
        "groups/wn-base": path.resolve(rootDir, "src/runtime/groups/wn-base.ts"),
        "groups/wn-upload": path.resolve(rootDir, "src/runtime/groups/wn-upload.ts"),
        "groups/wn-table": path.resolve(rootDir, "src/runtime/groups/wn-table.ts"),
        "groups/wn-browser": path.resolve(rootDir, "src/runtime/groups/wn-browser.ts"),
        "groups/wn-preview": path.resolve(rootDir, "src/runtime/groups/wn-preview.ts"),
        "groups/wn-hub": path.resolve(rootDir, "src/runtime/groups/wn-hub.ts"),
        "groups/wn-tools": path.resolve(rootDir, "src/runtime/groups/wn-tools.ts"),
      },
      formats: ["es"],
    },
    rollupOptions: {
      external: ["vue", /^vue\//, "@site0/tijs", /^@site0\/tijs\//],
      output: {
        entryFileNames: (chunk) => (chunk.name === "index" ? "index.es.js" : `${chunk.name}.js`),
        chunkFileNames: "chunks/[name]-[hash].js",
        assetFileNames: (assetInfo) => (assetInfo.name?.endsWith(".css") ? "style.css" : "assets/[name][extname]"),
      },
    },
  },
});
