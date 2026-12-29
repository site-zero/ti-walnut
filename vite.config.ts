import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { defineConfig } from 'vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

// https://vitejs.dev/config/
export default defineConfig({
  resolve: {
    alias: [
      { find: /^vue$/, replacement: 'vue/dist/vue.esm-bundler.js' },
      // 包内自引用 @site0/ti-walnut 固定到源码入口，避免命中 dist 旧产物或 exports.types 产生双实例。
      { find: /^@site0\/ti-walnut$/, replacement: path.resolve(rootDir, 'src/index.ts') },
    ],
  },
  plugins: [
    {
      // 仅把越过 src 解析到仓库根的相对导入转到 src/index.ts，不影响解析到 src/lib 的 ../../..。
      name: 'ti-walnut-self-root',
      enforce: 'pre',
      resolveId(source, importer) {
        if (!importer || !source.startsWith('.')) return null;
        const cleanImporter = importer.split('?')[0];
        const resolved = path.resolve(path.dirname(cleanImporter), source);
        if (resolved === rootDir) return path.resolve(rootDir, 'src/index.ts');
        return null;
      },
    },
    vue(),
  ],
  css: {
    preprocessorOptions: {
      scss: {
        api: 'modern-compiler',
      },
    },
  },
  optimizeDeps: {
    exclude: ['vitest'],
  },
  build: {
    // 单位是 KB
    chunkSizeWarningLimit: 800,
    outDir: 'dist',
    assetsDir: './assert',
    lib: {
      entry: path.resolve(rootDir, 'src/index.ts'),
      // 浏览器 UMD 全局名独立为 window.TiWalnut；不能叫 Ti（会覆盖 TiJS 的 window.Ti 并读空对象）。
      name: 'TiWalnut',
      fileName: (format) => `ti-walnut.${format}.js`,
    },
    sourcemap: true,
    rollupOptions: {
      // external TiJS 与 Vue：避免组件注册表、字段/列单例内联成第二份实例。
      external: ['vue', '@site0/tijs', /^@site0\/tijs\//],
      output: {
        globals: {
          vue: 'Vue',
          '@site0/tijs': 'Ti',
        },
        // 配置样式输出（原样保留）
        assetFileNames: (assetInfo) => {
          const assetName = assetInfo.name ?? '';
          if (assetName.endsWith('.scss')) {
            return 'style.scss';
          }
          return assetName || 'assets/[name][extname]';
        },
      },
    },
  },
});
