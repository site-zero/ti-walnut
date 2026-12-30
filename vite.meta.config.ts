import vue from "@vitejs/plugin-vue";
import path from "path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { wnSelfImportRewritePlugin } from "./scripts/vite-wn-self-import-plugin.mjs";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

// 纯元数据入口构建：产物保持零 .vue 与零组件模块引用
export default defineConfig({
  plugins: [wnSelfImportRewritePlugin(), vue()],
  resolve: {
    alias: [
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
  build: {
    outDir: "dist/meta",
    emptyOutDir: true,
    sourcemap: true,
    cssCodeSplit: false,
    lib: {
      entry: {
        index: path.resolve(rootDir, "src/meta/index.ts"),
      },
      formats: ["es"],
    },
    rollupOptions: {
      external: ["vue", /^vue\//, "@site0/tijs", /^@site0\/tijs\//],
      output: {
        entryFileNames: "index.es.js",
        chunkFileNames: "chunks/[name]-[hash].js",
      },
    },
  },
});
