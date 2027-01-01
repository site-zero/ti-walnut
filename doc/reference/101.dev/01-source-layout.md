---
title: 仓库源码布局
keywords: [源码布局, src, core, lib, types, index, pack:check, TiWalnut]
status: done
---

# 仓库源码布局

```text
ti-walnut/
├─ index.d.ts                 # 本地源码契约桶（保留兼容）：types/core/i18n/lib
├─ tsconfig.json              # TS/Vue 源码检查配置（paths 把 @site0/ti-walnut 指到 src/index.ts）
├─ tsconfig.build.json        # 声明专用构建配置（emitDeclarationOnly，输出 types/）
├─ src/
│  ├─ index.ts                # 库构建入口纯桶：与 index.d.ts 相同的 4 个 export *
│  ├─ _types/                # 公共 TypeScript 契约
│  ├─ core/                  # 服务单例、命令、路径、字典、主题与 ID
│  │  └─ support/            # core 内部支持逻辑
│  ├─ i18n/                  # 库级语言包
│  ├─ runtime/               # ./runtime 按需入口：load-mode.ts、group-loaders.ts、groups/<group>.ts 聚合
│  ├─ meta/                  # ./meta 纯元数据入口：com-metas.ts（脚本生成）与 index.ts 查询
│  └─ lib/
│     ├─ _features/          # 可复用 composable 数据能力
│     ├─ _store/             # 响应式数据模型
│     ├─ _support/           # 跨模块内部支持
│     ├─ wn-lazy-proxy-alias.ts # 包根与 runtime 共用的 WnLazzyProxy 别名 Info
│     ├─ action/             # 动作/面包屑等操作组件（WnObjCrumb）
│     ├─ edit/               # 编辑与配置组件
│     ├─ input/              # 对象输入与上传组件
│     ├─ shelf/              # 容器组件
│     ├─ tile/               # 小片组件
│     └─ view/               # 视图组件
├─ doc/
│  ├─ reference/             # 正式参考手册
│  ├─ skill/                 # Agent/维护者任务流程，不发布
│  ├─ note/                  # 非正式笔记，不发布
│  └─ www-gen-site.json5     # 文档站配置
├─ scripts/check-docs.mjs     # 文档结构、链接与 6 组 28 组件反向核对
├─ scripts/sync-wn-groups.mjs # 由 load-mode.ts 生成组聚合与纯元数据；--check 用于构建门禁
├─ scripts/finalize-dist.mjs  # 构建收尾：断言产物非空、复制 .umd.cjs、写 ti-walnut.js 壳
├─ scripts/check-pack.mjs     # --precheck / --clean-types / 裸 pack:check / 跨库 E2E
├─ scripts/bench-walnut.mjs   # 真实 tarball 消费端构建基准（不发布）
├─ typedoc.json               # TypeDoc API 入口配置
├─ vite.config.ts             # 包根库构建配置（entry 为 src/index.ts）
├─ vite.runtime.config.ts     # ./runtime 多入口 ES 构建（dist/runtime/）
├─ vite.meta.config.ts        # ./meta 纯元数据 ES 构建（dist/meta/）
├─ vite-plugin.mjs            # tiWalnutSourcePlugin：宿主链接本仓库时的源码联调插件（随包发布）
└─ vite-plugin.d.mts          # 上述插件的自包含类型声明（不引用外部 vite 类型，避免跨副本冲突）
```

## 包入口

仓库内保留两个纯导出桶：`index.d.ts` 是本地源码契约桶（与根 `index.d.ts` 保持一致，供本地契约与兼容基线检查读取），`src/index.ts` 是 Vite lib 构建与声明生成的入口；两者都只依次 `export *` 自 `_types`、`core`、`i18n`、`lib`，不新增或删除任何命名导出。`src/lib/index.ts` 在模块求值时通过 `tiPutComponents` 把库内组件注册到 TiJS 组件表，因此静态导入库即具有组件注册副作用。

发布包通过 `files` 只发布 `types`、`dist`、`assets`（历史 `assets` 目录当前不存在时 npm 自动忽略）以及根目录联调插件 `vite-plugin.mjs` / `vite-plugin.d.mts`，根物理 `index.d.ts` 不进包；包说明符 `@site0/ti-walnut/index.d.ts` 由 `exports["./index.d.ts"]` 映射到 `./types/index.d.ts`，深类型子路径由 `./types/*.d.ts` 与 `./types/*` 双通配覆盖。绕过 `exports` 直接读物理文件 `node_modules/@site0/ti-walnut/index.d.ts` 的方式在发布包中不可用（外部只读扫描 0 处此类用法）。`types/` 下声明（含 `types/index.d.ts` 与各分类 `index.d.ts`）由 `tsconfig.build.json` 生成，顶层 `types` 字段与 `exports["."].types` 都指向 `./types/index.d.ts`。

运行时与样式产物对应关系：

- `exports["."].import` 与 `default` 指向 `dist/ti-walnut.es.js`（真实 ESM 入口；条件 `types` 排最前）。
- `package.json` 的 `module` 保持 `./dist/ti-walnut.js`，该文件是由 `finalize-dist.mjs` 生成的 `export * from "./ti-walnut.es.js";` 转发壳（与根 ESM 同一模块实例）；`exports` 中的 `./dist/ti-walnut.js` 与 `./dist/ti-walnut.es.js` 显式键的 `import`/`default` 也指向 `./dist/ti-walnut.es.js` 并带 `types`。
- `main` 与 `exports["."].require` 均为 `./dist/ti-walnut.umd.cjs`（由 `ti-walnut.umd.js` 字节级复制，CJS `require()` 走它）；物理 `dist/ti-walnut.umd.js` 保留，其他 `dist/` 文件由 `./dist/*` 通配放行。
- 样式经 `"./style.css": "./dist/style.css"` 导出（`./dist/style.css` 也可经 `./dist/*` 访问），`package.json` 本身可由 `./package.json` 导出。`vue` 与 `@site0/tijs`（含 `@site0/tijs/` 子路径）在 Rollup 中 `external`，避免把 TiJS 注册表与字段/列单例内联成第二份实例。
- **按需子路径**：`exports["./runtime"]` 指向 `dist/runtime/index.es.js`（声明 `types/runtime/index.d.ts`），`exports["./meta"]` 指向 `dist/meta/index.es.js`（声明 `types/meta/index.d.ts`）。
- **宿主源码联调插件**：`@site0/ti-walnut/vite-plugin.mjs` 导出 `tiWalnutSourcePlugin(options?)`（`options.mode` 为 `'auto' | 'source' | 'dist'`，默认 `'auto'`，也可用环境变量 `TI_WALNUT_SOURCE` 覆盖）。在宿主 `vite.config.ts` 的 `plugins` 中加入 `tiWalnutSourcePlugin()` 后：若链接的包目录含 `src/index.ts`（`yarn link` 工程），dev 与 build 都自动走 `src/` 源码（映射根入口、`meta`、`runtime` 子入口，`dedupe` 含 `vue` 与 `vue-router`，`fs.allow` 同时保留宿主 root 并放行本仓库目录），改源码无需先 build 本库；若为普通 npm 安装（包内无 `src/`），插件自动 no-op 走 `dist`。与 `tijsSourcePlugin()` 一起使用时两者子路径互不重叠，共用同一份 `vue` 与 `@site0/tijs` 实例。包根因 `WnObjPreview` 异步 `import("highlight.js")` 也会拆出 `dist/index-*.js` 共享/异步 chunk，全部位于 `dist/` 内并由 `./dist/*` 覆盖；`dist/ti-walnut.js` 转发壳保持不变。

### 三次 Vite 构建的顺序与约束

`npm run build` 依次执行 `vite build`（包根，清空并生成 `dist/` 根文件）→ `vite build --config vite.runtime.config.ts`（`outDir` 为子目录 `dist/runtime`，`emptyOutDir: true` 只清该子目录，不碰根 `dist/style.css`）→ `vite build --config vite.meta.config.ts`（子目录 `dist/meta`）→ 声明清理与 `vue-tsc -p tsconfig.build.json` → `finalize-dist.mjs`。`dist/runtime/style.css` 是按需构建抽出的同名样式副本，发布文档仍只引导引根 `@site0/ti-walnut/style.css`（根样式已含全部 28 组件样式，未被覆盖）。

按需构建依赖两道源码重写插件（均在 `scripts/` 下、不发布）：

1. `scripts/vite-wn-self-import-plugin.mjs`（`wnSelfImportRewritePlugin`）：把 `src` 内部对 `@site0/ti-walnut`、分类桶或越过 `src` 到仓库根的相对自引用（如 `../../..`、`../../../../..`）重写到源定义叶子文件 / `.vue` 文件。否则这些自引用会被 external 保留为包根说明符或被 `package.json` 解析成旧 `dist/ti-walnut.es.js`，组 chunk 就反向拉入全量根桶。
2. `scripts/vite-wn-tijs-import-plugin.mjs`（`wnTijsImportRewritePlugin`）：把 `src` 内 `@site0/tijs` 的运行时值导入重写到 `@site0/tijs/kit`（TiJS 侧与 `./runtime` 同次 Rollup 构建的配套叶子入口，共享模块单例），纯类型保持 `import type` 由编译擦除；`writeBundle` 硬断言 `dist/runtime` 所有 JS 产物**零 `@site0/tijs` 根桶与零 `@site0/ti-walnut` 根桶静态引用**。

`src/runtime/groups/*.ts` 与 `src/meta/com-metas.ts` 由 `scripts/sync-wn-groups.mjs` 依据 `src/runtime/load-mode.ts` 与六个分类桶默认导出自动生成，**不要手改**；`build` 前的 `--check` 会拒绝未重新生成的漂移，或分组未覆盖 28 默认键加 `WnLazzyProxy` 共 29 键的情况。

**UMD 浏览器全局与模块入口区分**：浏览器 `<script>` 方式加载 `dist/ti-walnut.umd.js` 挂载的全局对象是 **`window.TiWalnut`**（`lib.name: 'TiWalnut'`），TiJS 全局是 **`window.Ti`**（Vue 全局是 `window.Vue`），两者互不覆盖。原 `lib.name: 'Ti'` 一旦把 `@site0/tijs` 设为 external，Rollup 浏览器包装器会变成先建空对象赋给 `Ti` 再从它取 TiJS 导出的自覆盖形态，因此改为独立的 `TiWalnut`；`fileName` 仍为 `ti-walnut.${format}.js`，所有产物文件名不变。纯 `<script>` 顺序为 `vue.global.prod.js` → `window.vue = window.Vue`（TiJS 当前 UMD 包装器尾部引用小写 `window.vue` 的既有事实）→ `tijs.umd.js` → `ti-walnut.umd.js`；`main`/`require` 模块入口仍是 `dist/ti-walnut.umd.cjs`，`import` 是 `dist/ti-walnut.es.js`。

**CJS/ESM 单例边界**：在同一进程内混用 CJS `require('@site0/tijs')`（加载 `tijs.umd.cjs`）与 ESM `import('@site0/tijs')`（加载 `tijs.es.js`）会得到两套独立的模块级组件注册表和字段/列 Map。本库只承诺 ESM 与 CJS 在各自独立进程中可用且导出键集合一致，**不承诺同进程跨 ESM/CJS 共享 TiJS 单例**。

自举与自引用：`tsconfig.json` 的 `compilerOptions.paths` 和 `vite.config.ts` 的 `resolve.alias` 把包内自引用 `@site0/ti-walnut` 固定到 `src/index.ts`，保证 fresh checkout（尚无 `types/`）时 `vue-tsc --noEmit` 与 Vitest 不会解析到不存在的 `types/index.d.ts`；`vite.config.ts` 的 `ti-walnut-self-root` pre 插件只把越过 `src` 精确解析到仓库根的相对导入转到 `src/index.ts`，不影响解析到 `src/lib` 的相对导入。包根 `package.json` 的 `types` 字段也让 `types/` 内的目录型相对声明引用闭环。

## 组件目录组成

默认注册的 6 个分类组件集目录为 `src/lib/action/`、`edit/`、`input/`、`shelf/`、`tile/`、`view/`（合计 28 个规范组件键，分别由六个目录下 `index.ts` 默认导出 `TiComSet`）。

常见组件目录包含：

- `*-index.ts`：`TiComInfo`、注册名、`race`、实现和类型导出。
- `*-types.ts`：Props、Emitter 与相关契约。
- `WnXxx.vue`：模板、默认 Props、事件和样式接线。
- `use-*.ts`：组件内部计算和动作。
- `support/`、`i18n/`、`*.scss`：按需存在的支持文件。

并非每个组件都具备全部文件，以实际目录为准。

## 延伸阅读

- **源码入口**
  - `index.d.ts`、`src/index.ts`、`src/lib/index.ts` —— 本地契约桶、构建桶与组件注册入口。
  - `tsconfig.build.json` 与 `scripts/finalize-dist.mjs` —— 声明输出与 dist 收尾。
  - `src/lib/view/obj/obj-viewer/` —— 较完整组件目录示例。
- **相关文档**
  - [架构分层](../10.concepts/01-architecture.md) —— 各源码层次的运行时关系。
