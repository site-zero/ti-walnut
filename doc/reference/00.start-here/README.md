---
title: 入门导引
keywords: [入门, start here, 安装, 引导, 快速上手, init_ti_std_fields, init_ti_std_columns, style.css]
status: done
---

# 入门导引

这一分区只解决一个问题：让 Vue 3 应用完成 TiJS、Ti Walnut 与 Walnut 服务的初始化，并能放置第一个组件。

```text
静态 import 模块求值（@site0/ti-walnut 默认组件经 tiPutComponents 进入 TiJS 注册表）
  → 安装语言包（installTiCoreI18n → installWalnutI18n，lang 用下划线键如 "zh_cn"）
  → 注册标准字段与列（init_ti_std_fields → init_ti_std_columns）
  → createApp(App) → installTiComponents(app) → updateInstalledComponentsLangs(lang)
  → 分支 A（服务可达）：Walnut.init(...) 成功后 .then 内 app.mount("#app")
  → 分支 B（本地无后端 smoke）：跳过 Walnut.init，直接 app.mount("#app")
```

上图先画静态 `import` 的模块求值副作用（早于 `main.ts` 函数体执行），再画显式运行时调用顺序；`Walnut.init({ lang })` 内部也会按 `lang` 再应用一次语言包（`src/core/wn-server.ts:243-247`），提前安装语言包是为了让标准字段标题与组件语言在挂载前就绪。默认 meta 表单和默认对象表格依赖 `init_ti_std_fields()`/`init_ti_std_columns()`，两库 import 本身只注册组件、不会自动调用它们。`lang` 用下划线键 `"zh_cn"` 以满足 `I18nLang` 类型；联网分支用 `.then` 挂载以兼容 Vite 默认 `build.target`；本地无后端时 `Walnut.init` 内部 `loadLoginSetup` 的网络请求未捕获异常会导致 Promise reject，故离线 smoke 跳过它直接挂载。

样式入口依次包含三部分：入口 `style.scss` 中按顺序 `@use` TiJS 的 `_all.scss` 与 `app.scss` 两个公开 Sass 入口（提供变量/mixin 与全局基础样式），`main.ts` 中显式导入 `@site0/tijs/style.css`（TiJS 组件样式）与 `@site0/ti-walnut/style.css`（Walnut 组件样式）；两行 Sass 不含 `.ti-input-box` 等 TiJS 组件样式，两库 CSS 都不会由 JS 自动注入。完整写法与安装说明见 [快速上手](./01-getting-started.md)。

## 篇目

- [快速上手](01-getting-started.md)：安装与样式入口、标准字段/列初始化、联网与无后端 smoke 两版 `main.ts`、`ServerConfig` 与登录/对象浏览器示例。

## 延伸阅读

- **源码入口**
  - `src/index.ts` —— 库构建入口纯导出桶。
  - `src/lib/index.ts` —— 组件注册副作用与库导出入口。
  - `src/core/wn-server.ts` —— `Walnut.init` 初始化流程。
- **相关文档**
  - [架构分层](../10.concepts/01-architecture.md) —— 理解各初始化步骤属于哪一层。
