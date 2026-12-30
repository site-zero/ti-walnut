---
title: 组件注册模型
keywords: [组件注册, TiComInfo, tiPutComponents, installTiComponents, 注册名]
status: done
---

# 组件注册模型

## 要解决的问题

Ti Walnut 组件既要在 Vue 模板中使用，也要能被 TiJS 的 schema 动态渲染。两种用法需要同一份组件名、默认配置和实现映射。

## 解决思路

Walnut 提供两条并行的加载路径，最终写入的都是 TiJS 同一个共享注册表（`ALL_TI_COMS`，Map 键为 kebab-case 组件键）：

```text
路径 A：包根全量兼容（默认老行为）
  组件 *-index.ts 的 WnXxxInfo（com = 真 SFC，install 闭包）
    → 分类 index.ts 汇总 6 个默认 TiComSet + 别名 wnLazzyProxyInfo
    → src/lib/index.ts 顶层调用 tiPutComponents
    → 应用调用 installTiComponents(app) 把注册表内组件装到 Vue

路径 B：./runtime 两波按需（可选增量入口）
  WN_COM_METAS 纯元数据（./meta，0 .vue 引用）
    → wnInitComponents(app?, { mode, lang })
        第二波壳：非首屏组写 defineAsyncComponent 壳（tiPutComponents 包装 TiComImpl）
        第一波真件：wnLoadGroup 拉对应 dist/runtime/groups/<group>.js 分组 chunk
        原地升级：写回该组完整 Info 的 .com 与原始 install（保留别名各自 install 闭包）
    → 挂载后渲染非首屏 comType 时由异步壳自动拉取对应组 chunk
```

导入 `@site0/ti-walnut` 会执行 `src/lib/index.ts`，因此组件先进入 TiJS 注册表；应用仍需调用 `installTiComponents(app)` 完成 Vue 安装。`@site0/ti-walnut/runtime` 本身顶层**不做**全量预填副作用，只有调用 `wnInitComponents` / `wnLoadGroup` 才按组写注册表。

## 关键细节

- 模板名以 `COM_TYPE` / `WnXxxInfo.name` 为准，不从文件名猜测。例如登录组件注册为 `WnSignin`、OTP 登录表单注册为 `WnSignInOTP`；懒代理推荐规范名 `WnLazyProxy`（schema `comType` 与全局标签一致），旧拼写 `WnLazzyProxy` 作为兼容别名仍可解析。
- 文档目录按源码目录分类；`TiComRace` 是组件注册元数据，两者可能不同。例如 `WnObjCrumb` 位于 `src/lib/action/obj-crumb/`，注册的 `race` 是 `TILE`。
- 默认注册的规范组件来自 `src/lib/index.ts` 传入 `tiPutComponents` 的 **6 个分组默认 `TiComSet`**（`action` 1、`edit` 2、`input` 4、`shelf` 1、`tile` 1、`view` 19），合计 **28 个**；组件总目录只统计这 28 个默认注册组件。
- 两个不要混算的边界：`WnSky` 有组件索引，但不在默认 `TiComSet` 中；包根另向 TiJS 注册表写入旧拼写别名 `WnLazzyProxy`（定义在 `src/lib/wn-lazy-proxy-alias.ts` 的 `wnLazzyProxyInfo`），因此运行时 `tiAllComponents()` 枚举出的 Walnut Map 键是 28 个规范键加 1 个别名共 **29 个**，文档组件总目录仍以六个默认 `TiComSet` 为准。
- **双入口共享与边界**：TiJS 生产产物中包根与 `./runtime` 通过同一个全局 Map 存储（i18n 文案同样共享同一个全局消息表），所以 `wnInitComponents` 写入的 Walnut 键与 `tiInitComponents` / `installTiComponents` 写入的 TiJS 键互不覆盖。`wnInitComponents(app, ...)` 只调用 29 个 Walnut 键的 `install`，不代替 TiJS 的 `tiInitComponents` 或 `installTiComponents`。
- **`WnGroup` 与 `ComGroup` 分治**：Walnut 的 7 个分组（`wn-base`、`wn-upload`、`wn-table`、`wn-browser`、`wn-preview`、`wn-hub`、`wn-tools`）由 `src/runtime/load-mode.ts` 的 `WN_GROUPS` 与 `WN_GROUP_MEMBERS` 表达；`TiComInfo.group` 只接受 TiJS 的 `ComGroup`，Walnut 壳对象与 `Info` 不把 `wn-*` 写进该字段。`WnLazyProxy` 与 `WnLazzyProxy` 固定同组（`wn-base`），升级时直接使用各自原始 `install` 函数引用，避免别名全局名被覆盖成规范名。TiJS 通用注册机制见纯文本跨库路径 `tijs/doc/reference/10.concepts/01-component-model.md`。
- 修改注册名会影响模板与 schema，应同时检查分类索引、组件文档和调用方，并运行 `npm run docs:check` 做反向核对；若新增默认注册键，还需同步 `WN_GROUP_MEMBERS` 并运行 `node scripts/sync-wn-groups.mjs`（否则构建门禁 `sync-wn-groups.mjs --check` 会拒绝分组遗漏或越界键）。

## 主要代码入口

- `src/lib/index.ts`：六类组件集（`_com_set_action/edit/input/shelf/tile/view`）与兼容别名的包根预填入口。
- `src/lib/wn-lazy-proxy-alias.ts`：包根与 `./runtime` 共用的 `wnLazzyProxyInfo` 别名定义。
- `src/runtime/load-mode.ts`：`WN_GROUPS`、`WN_GROUP_MEMBERS`、`WN_GROUP_OF_COM_TYPE`、`wn_mode_map`。
- `src/runtime/index.ts`：`wnInitComponents`、`wnLoadGroup`、`wnPreloadComponent`、`wnRegisterMode` 实现。
- `src/meta/index.ts`：纯元数据查询 `wnGetComMeta` 与分组常量导出。
- `src/lib/action/index.ts`：`action` 分组默认 `TiComSet`（`WnObjCrumb`）。
- `src/lib/view/index.ts`：视图组件清单与注册名。
- 各组件 `*-index.ts`：`TiComInfo` 和实现导出。

## 延伸阅读

- **源码入口**
  - `src/lib/index.ts` —— 默认组件集注册。
  - `src/runtime/index.ts`、`src/runtime/load-mode.ts` —— `./runtime` 两波加载入口与分组/模式常量。
  - `src/meta/index.ts` —— `./meta` 纯元数据入口。
  - `src/lib/action/index.ts`、`src/lib/view/index.ts`、`src/lib/input/index.ts` —— 分类组件集入口。
  - `src/lib/view/misc/signin/wn-signin-index.ts` —— 注册名与实现名不同的例子。
- **相关文档**
  - [组件总目录](../30.components/README.md) —— 当前默认注册组件的唯一全量清单。
