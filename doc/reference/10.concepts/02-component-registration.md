---
title: 组件注册模型
keywords: [组件注册, TiComInfo, tiPutComponents, installTiComponents, 注册名]
status: done
---

# 组件注册模型

## 要解决的问题

Ti Walnut 组件既要在 Vue 模板中使用，也要能被 TiJS 的 schema 动态渲染。两种用法需要同一份组件名、默认配置和实现映射。

## 解决思路

```text
每个组件的 *-index.ts
  → 导出 WnXxxInfo: TiComInfo
  → 分类 index.ts 汇总为 TiComSet
  → src/lib/index.ts 调用 tiPutComponents
  → installTiComponents(app) 安装到 Vue
```

导入 `@site0/ti-walnut` 会执行 `src/lib/index.ts`，因此组件先进入 TiJS 注册表；应用仍需调用 `installTiComponents(app)` 完成 Vue 安装。

## 关键细节

- 模板名以 `COM_TYPE` / `WnXxxInfo.name` 为准，不从文件名猜测。例如登录组件注册为 `WnSignin`、OTP 登录表单注册为 `WnSignInOTP`；懒代理推荐规范名 `WnLazyProxy`（schema `comType` 与全局标签一致），旧拼写 `WnLazzyProxy` 作为兼容别名仍可解析。
- 文档目录按源码目录分类；`TiComRace` 是组件注册元数据，两者可能不同。例如 `WnObjCrumb` 位于 `src/lib/action/obj-crumb/`，注册的 `race` 是 `TILE`。
- 默认注册的规范组件来自 `src/lib/index.ts` 传入 `tiPutComponents` 的 **6 个分组默认 `TiComSet`**（`action` 1、`edit` 2、`input` 4、`shelf` 1、`tile` 1、`view` 19），合计 **28 个**；组件总目录只统计这 28 个默认注册组件。
- 两个不要混算的边界：`WnSky` 有组件索引，但不在默认 `TiComSet` 中；`src/lib/index.ts` 另向 TiJS 注册表写入旧拼写别名 `WnLazzyProxy`（`src/lib/index.ts:12-22`），因此运行时 `tiAllComponents()` 枚举出的 Map 键会比 28 个规范键多 1 个别名，文档清单仍以六个默认 `TiComSet` 为准。TiJS 通用注册机制见纯文本跨库路径 `tijs/doc/reference/10.concepts/01-component-model.md`。
- 修改注册名会影响模板与 schema，应同时检查分类索引、组件文档和调用方，并运行 `npm run docs:check` 做反向核对。

## 主要代码入口

- `src/lib/index.ts`：六类组件集（`_com_set_action/edit/input/shelf/tile/view`）的注册顺序与兼容别名。
- `src/lib/action/index.ts`：`action` 分组默认 `TiComSet`（`WnObjCrumb`）。
- `src/lib/view/index.ts`：视图组件清单与注册名。
- 各组件 `*-index.ts`：`TiComInfo` 和实现导出。

## 延伸阅读

- **源码入口**
  - `src/lib/index.ts` —— 默认组件集注册。
  - `src/lib/action/index.ts`、`src/lib/view/index.ts`、`src/lib/input/index.ts` —— 分类组件集入口。
  - `src/lib/view/misc/signin/wn-signin-index.ts` —— 注册名与实现名不同的例子。
- **相关文档**
  - [组件总目录](../30.components/README.md) —— 当前默认注册组件的唯一全量清单。
