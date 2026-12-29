---
title: 开发者参考手册
keywords: [开发规范, 源码布局, 新增组件, 文档同步, pack:check, build]
status: done
---

# 开发者参考手册

这一分区面向修改本仓库的开发者与 AI Agent，重点是可重复的工程流程，而不是使用方 API。

## 篇目

- [仓库源码布局](01-source-layout.md)：入口、分层和组件目录组成。
- [新增一个组件](02-add-component.md)：实现、注册、导出和文档同步步骤。
- [文档维护与验收](03-documentation.md)：状态口径、索引、检查与站点构建。

## 常用命令

```bash
npm install
npm run build
npm run pack:check
npm test
npm run docs:check
npm run docs:build
```

`docs:build` 需要本机已安装 `www-gen-site`；其他命令使用仓库现有 Node.js 工具链。

### `build` 流水线与包产物检查（W-PKG）

`npm run build` 的真实流水线顺序为：

`node scripts/check-pack.mjs --precheck` → `vue-tsc --noEmit` → `vite build`（lib 入口 `src/index.ts`，external `vue` 与 `@site0/tijs`，UMD 全局名 `TiWalnut`）→ `node scripts/check-pack.mjs --clean-types` → `vue-tsc -p tsconfig.build.json`（声明输出到 `types/`）→ `node scripts/finalize-dist.mjs`（复制生成 `ti-walnut.umd.cjs`、写 `ti-walnut.js` 转发壳并断言 `style.css` 非空）。

- `--precheck` 在构建写入前只检查仓库根 `types`、`dist`、`.tmp` 及其仓库内父级不是符号链接/junction，**不删除任何文件**。
- `--clean-types` 只经 lstat 安全算法删除仓库根普通 `types` 目录（链接只删链接自身，不进入目标），执行后立即返回，不进入打包检查主流程。

`npm run pack:check`（即 `node scripts/check-pack.mjs`）面向 W-GOV 等外部治理任务，自包含、无需外部传入 TiJS tarball 或工作区基线文件：内部先跑 `--precheck`、lstat junction 哨兵沙箱自测与源码禁递归删除静态自检，再执行 `npm run build`（可用 `--skip-build` 跳过构建但仍重新 `npm pack`），把 tarball pack 到仓库内临时 scratch 目录并用纯 Node 解包核对文件集合与 `exports` 目标、UMD `TiWalnut={}` 包装器、含 `ImportTypeNode` 的虚拟 host 声明闭包（`brokenEdges === 0`）、公共类型导出不减少（内嵌 330 基线，当前实际导出 334 全包含）、JS 闭包与 CSS，以及 `git show HEAD:package.json` 的版本/`dependencies`/`peerDependencies`/`engines` 一致断言。临时目录在 `finally` 中安全清理，成功时输出 `PACK_CHECK_OK` 并以 exit `0` 结束。

跨库双 tarball 干净消费 E2E 用可选参数追加执行：

`node scripts/check-pack.mjs --tijs-tarball <TiJS tarball 绝对路径>`（可再加 `--skip-build`）

E2E 先跑完上述裸 `pack:check` 断言，再在独立 scratch 工程安装本地 TiJS tarball 与刚 `npm pack` 出的 Walnut tarball，验证单一 `vue@3.5.21`（无嵌套 `vue`）、Node `import.meta.resolve`/`require.resolve`、从根 `README.md` 与 `doc/reference/00.start-here/01-getting-started.md` **实时原样抽取**两种 `main.ts` 变体与 `App.vue`/`style.scss` 分别跑 `vue-tsc --noEmit`（`skipLibCheck` false/true）和默认 `vite build`（不设 `build.target`）及纯 TS `tsc --noEmit`、离线构建产物在 `fetch` 计数拒绝探针下挂载与 `Walnut.init` reject 边界、分进程 ESM/CJS 加载与 17 字段/17 列键检查、`<script>` 链 UMD 下 `window.Ti` 不变与 `window.TiWalnut` 导出一致、Sass `pkg:` 入口编译。全部通过输出 `E2E_CROSS_LIB_OK`。

只有在本机实际执行过并拿到 exit `0` 的命令，才能写“已验证通过”；本页记录的 `build`、`pack:check` 与带 `--tijs-tarball` 的 E2E 在 W-PKG 实施中均已实际运行并通过（实测退出码与日志见该任务的实施报告）。

## 延伸阅读

- **源码入口**
  - `package.json`、`vite.config.ts`、`tsconfig.json`、`tsconfig.build.json` —— 构建、声明输出与脚本契约。
  - `AGENTS.md` —— Agent 最少阅读路线。
- **相关文档**
  - [文档写作规范](../../skill/write-ti-walnut-doc.skill.md) —— 文档任务的完整流程。
