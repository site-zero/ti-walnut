---
title: 快速上手
keywords: [快速上手, getting started, 安装, main.ts, Walnut.init, ServerConfig, init_ti_std_fields, init_ti_std_columns, style.css, app.scss]
status: done
---

# 快速上手

## 安装

```bash
npm install @site0/tijs @site0/ti-walnut vue@3.5.21
```

Ti Walnut 的组件基于 TiJS 注册体系，服务初始化也复用 TiJS 的国际化与全局 UI 能力，因此两个库需要一起接入。

Walnut 与 TiJS 当前的 `dependencies` 都固定声明了 `"vue": "3.5.21"`（本库 `package.json` 与 TiJS `package.json`）。若写 `npm install ... vue` 不带版本，npm 会把根 Vue 解析到更新版本（实测为 `3.5.48`），并为两库各自嵌套一份 `vue@3.5.21`，多份 `@vue/runtime-core` 类型副本会让 `installTiComponents(app)` 报 `TS2345`/`TS2321`/`TS2451`；显式写 `vue@3.5.21` 可与两库依赖提升去重为同一份 Vue（`npm ls vue` 全部 `deduped`）。业务工程若已把 `package.json` 的 `vue` 固定为 `3.5.21`，直接 `npm install @site0/tijs @site0/ti-walnut` 亦可。

## 引入样式

在消费工程入口样式文件 `style.scss` 中写入下面两行 TiJS 公开 Sass 入口（提供变量/mixin 与主题/基础样式；TiJS 组件样式另需显式导入 `@site0/tijs/style.css`）：

```scss
@use "@site0/tijs/sass/_all.scss" as *;
@use "@site0/tijs/sass/app.scss";
```

- 使用 `.scss` 文件时宿主需安装 `sass`（如 `npm install -D sass`）。T-PKG 后 TiJS 样式随包发布在 `dist/sass/`，两个公开入口由 TiJS `exports` 的 `sass` 条件映射到 `dist/sass`。
- `@use "@site0/tijs/sass/_all.scss" as *;` 引入 TiJS mixins 与工具函数（`as *` 便于直接调用 `SZ` 等工具）；`@use "@site0/tijs/sass/app.scss";` 输出 `:root` 主题变量与全局基础样式。顺序固定先 `_all.scss` 后 `app.scss`。
- **TiJS 组件样式**：上面两行 Sass（`_all.scss` + `app.scss`）只提供全局变量/mixin 与主题/基础样式，**不含** `.ti-input-box`、`.ti-label`、`.ti-check` 等组件样式；TiJS 组件样式抽取在 `@site0/tijs/style.css`（`dist/style.css`）且库 JS 不自动注入，必须一并显式导入。
- **Walnut 组件样式**：库构建时已把组件样式抽取为 `dist/style.css`，库 JS 不会自动把 CSS 注入页面，必须显式导入 `import "@site0/ti-walnut/style.css";`。旧写法 `import "@site0/ti-walnut/dist/style.css";` 也可用（指向同一物理文件），二选一不要重复写。
- 在 `main.ts` 中依次写 `import "./style.scss";`（TiJS 变量与全局基础样式）→ `import "@site0/tijs/style.css";`（TiJS 组件样式）→ `import "@site0/ti-walnut/style.css";`（Walnut 组件样式），下面两个 `main.ts` 变体都按此顺序写好。组件 `<style lang="scss">` 内也可单独 `@use "@site0/tijs/sass/_all.scss" as *;`。
- **legacy 入口提示**：T-PKG 保留了 `@site0/tijs/style.scss`、`@site0/tijs/scss`、`@site0/tijs/sass/*` 与旧 `@site0/tijs/src/assets/style/*` 映射，老项目可用，新项目统一用上面两行。Walnut **没有**根级 SCSS 源入口，不要写 `@use "@site0/ti-walnut/style.scss"`。
- TiJS 侧通用机制（初始化、注册表与字段模型）可查阅跨库纯文本路径 `tijs/doc/reference/00.start-here/01-getting-started.md` 与 `tijs/doc/reference/40.features/field/field-overview.md`。

## 初始化应用

下面这份联网完整引导 `main.ts` 面向**可访问的 Walnut 服务**，按源码中的注册和初始化顺序组织：

```ts
import { createApp } from "vue";
import {
  init_ti_std_columns,
  init_ti_std_fields,
  installTiComponents,
  installTiCoreI18n,
  updateInstalledComponentsLangs,
} from "@site0/tijs";
import { Walnut, installWalnutI18n } from "@site0/ti-walnut";
import App from "./App.vue";
import "./style.scss";
import "@site0/tijs/style.css";
import "@site0/ti-walnut/style.css";

const lang = "zh_cn";

// 1. 语言包：先核心语言包，再 Walnut 语言包（标准字段/列标题含 i18n:wn-obj-* 文案）
installTiCoreI18n(lang);
installWalnutI18n(lang);

// 2. 标准表单字段与表格列：默认 meta 表单和默认对象表格的前置条件（只需在引导时调用一次）
init_ti_std_fields();
init_ti_std_columns();

// 3. 创建应用并安装组件（导入 @site0/ti-walnut 时组件已进入 TiJS 注册表）
const app = createApp(App);
installTiComponents(app);
updateInstalledComponentsLangs(lang);

// 4. 服务可达时初始化 Walnut 并挂载（protocal 是源码既有拼写；lang 用下划线 I18nLang 键）
Walnut.init({
  protocal: "http",
  host: "localhost",
  port: 8080,
  apiPrefix: "/api",
  lang,
}).then(() => {
  app.mount("#app");
});
```

1. **`lang` 为什么是 `"zh_cn"` 而不是 `"zh-cn"`**：`ServerConfig.lang`（`src/_types/wn-server-config.ts:2,11`）类型为 `I18nLang`，而 `I18nLang = keyof I18nSet`（TiJS `core-types.ts` 中 `I18nSet` 的键），合法键是 `"zh_cn"`、`"en_us"`、`"zh_hk"`、`"en_uk"`。`installTiCoreI18n(lang: string)` 形参较宽，传 `"zh-cn"` 那一行不报错，但传到 `Walnut.init` 会报 `TS2820`。内部 `I18n.toLangKey` 可兼容连字符输入，但 `ServerConfig.lang` 的 TypeScript 类型要求下划线键。`protocal` 是源码中的既有拼写，配置时不要改成 `protocol`。
2. **为什么用 `.then` 而不是顶层 `await`**：Vite 5 默认 `build.target` 为 `modules`（`es2020`/`chrome87`/`safari14` 等），不支持模块顶层 `await`，照抄到默认 Vite 模板跑 `vite build` 会报 `Top-level await is not available in the configured target environment`。`.then(() => { app.mount("#app"); })` 与现有工程（如 `wn-hub` 的 `main.ts`）Promise 链惯例一致，业务工程不需要改 `tsconfig` 或抬高 Vite `build.target`。
3. **哪些默认功能依赖两个 `init_ti_std_*`**：
   - `WnObjMeta` 默认 `fields`（`src/lib/view/obj/obj-meta/WnObjMeta.vue:16-40`）含 17 个 `obj.*` 字段键（`obj.nm` 到 `obj.md`）及分隔组，交给 `TiForm` 编译。
   - 默认对象表格 `WnObjTable` 默认 `columns`（`src/lib/view/obj/obj-table/WnObjTable.vue` 消费 `use-obj-table-columns.ts` 的 17 个 `obj.*` 列引用）；`WnObjGallery` 在 `mode === 'table'` 时渲染 `WnObjTable`。
   - `WnObjBrowser` 默认列表为 `WnObjGallery`，默认详情 `tabs` 为 `["preview", "meta"]`，meta 块使用 `WnObjMeta`。
   - **触发边界**：默认 `wall`/`preview` 首屏不一定立即报错；切到 `meta` 详情或 `table` gallery 时才编译 `obj.*` 定义，未初始化会抛 `Fail to found field` / `Fail to found column`（TiJS 字段/列注册表的 `getField`/`getColumn` 在键未注册时抛错）。这两个函数由 `@site0/tijs` 根导出，两库都不在 import 时自动调用。
   - **单例与次数**：默认字段集合与默认列集合是模块级单例，`setField`/`setColumn` 对已存在键先 `console.warn` 再覆盖，所以只在引导时调用一次即可；业务自定义覆盖放在标准初始化之后。标准字段/列标题含 `i18n:wn-obj-*` 文案，因此语言包（先 `installTiCoreI18n` 再 `installWalnutI18n`）必须放在两个 `init_ti_std_*` 之前。
4. **`Walnut.init` 的网络边界（为什么离线 smoke 不能带它）**：`Walnut.init`（`src/core/wn-server.ts:216-227`）调用 `_setup_config`（`:240-264`），末尾 `await this.loadLoginSetup()`（`:260`）会执行 `fetch(this.getUrl("/a/login_mode"))` 与 `resp.json()`（`:276-278`），这段网络/解析过程**没有 try/catch**。服务不可达导致 fetch 拒绝时，`Walnut.init` 的 Promise 会 reject，`.then(() => app.mount(...))` **不会执行**。若服务可达但返回 JSON `ok: false`，源码 `:281-283` 只打 `console.error` 并 return，Promise 仍 resolve。因此上面的 `main.ts` 面向服务可达的联网应用；纯本地无后端验证请用下一节的离线专用 `main.ts`。另外 `Walnut.init({ lang })` 内部 `_setup_config`（`:243-247`）也会再次安装语言包，提前显式调用是为了让标准字段标题与组件语言在挂载前就绪。
5. **ESM 静态 import 与组件注册的先后**：静态 `import ... from "@site0/ti-walnut"` 在模块求值阶段就执行了 `src/lib/index.ts` 的 `tiPutComponents`（默认组件先进入 TiJS 注册表 Map），早于 `main.ts` 函数体；随后的 `installTiComponents(app)` 才把组件安装为 Vue 全局组件，`updateInstalledComponentsLangs` 放在它之后。

`Walnut.init` 会保存服务配置，安装语言与字典等公共资源。如果应用由服务端页面输出 `<body server-config="..." server-base="...">` 等属性，也可以先调用 `Walnut.loadSettingFromDocument(document, version, title)`，再调用 `Walnut.prepare()` 读取远程配置。

## 按需两波加载（可选 `./runtime` 与 `./meta`）

上一节的包根接入保持完全兼容：导入包根即预填全部 Walnut 组件，默认模式等价于全量加载。若希望首屏只加载当前模式对应的 Walnut 分组、其余分组在 JSON `comType` 实际渲染时再异步拉取，可改用纯增量子路径 `@site0/ti-walnut/runtime` 与 `@site0/ti-walnut/meta`（二者都不要求改老用户的包根代码，但**建议不要在同一应用里既用包根预填又用 `./runtime` 重建异步壳**）。

`main.ts` 按需示例（样式顺序与包根接入一致，标准字段/列初始化见下方边界说明）：

```ts
import { createApp, defineComponent, h } from "vue";
import { tiInitComponents, tiGetComponent } from "@site0/tijs/runtime";
import { wnInitComponents } from "@site0/ti-walnut/runtime";
import "@site0/tijs/style.css";
import "@site0/ti-walnut/style.css";

const App = defineComponent({
  setup() {
    return () => {
      const com = tiGetComponent("WnObjCrumb");
      return com ? h(com.com as any, { data: [] }) : h("div");
    };
  },
});

async function boot() {
  const app = createApp(App);
  await tiInitComponents(app, { mode: "site", lang: "zh_cn" });
  await wnInitComponents(app, { mode: "site", lang: "zh_cn" });
  app.mount("#app");
}

boot();
```

契约与边界（均已通过非 watch Vitest 与真实分包构建 DOM smoke 核对）：

- **两波语义**：`wnInitComponents` 先为 `wn_mode_map[mode]` 以外的分组在 TiJS 共享注册表中写入 `defineAsyncComponent` 壳，再并发 `wnLoadGroup` 拉取首屏分组并把真实 SFC 与原始 `Info.install` 写回注册表；挂载后首次渲染某个非首屏 `comType` 时会自动触发整组下载。`wnLoadGroup(group)` 有 Promise 缓存，返回 `Record<注册键, 真实组件>`。
- **安装范围**：传入 `app` 时，`wnInitComponents` 只执行 29 个 Walnut 键各自的 `install`（含 `WnLazzyProxy` 别名注册到 `'WnLazzyProxy'` 全局名），不遍历安装 TiJS 的 76 个键；不传 `app` 时只更新共享注册表。
- **分组与模式**：`WnGroup` 有 `wn-base`、`wn-upload`、`wn-table`、`wn-browser`、`wn-preview`、`wn-hub`、`wn-tools` 7 组，与 TiJS `ComGroup` 互不混用；`wn_mode_map` 内置 `full`（默认，全 7 组）、`admin`（首屏 `wn-base, wn-upload, wn-table, wn-browser, wn-hub`）、`site`（首屏仅 `wn-base`）。自定义模式用 `wnRegisterMode(name, groups)` 注册。
- **i18n**：`wnInitComponents` 内部按 legacy 顺序安装核心语言包与 Walnut 语言包并合并组件 `Info.i18n`；懒加载分组首次下载完成后也会补合并一次当前语言的组件文案。
- **纯元数据 `./meta`**：`WN_GROUPS`、`WN_GROUP_MEMBERS`、`WN_GROUP_OF_COM_TYPE`、`wn_mode_map`、`WN_COM_METAS`、`wnGetComMeta(comType)` 可安全用于构建期/配置期物料清单，产物不 import 任何 `.vue`。
- **TiJS 配套入口**：`@site0/ti-walnut/runtime` 产物静态只依赖 `vue` 与 `@site0/tijs/runtime`；组 chunk 中来自 TiJS 的工具、hooks、弹窗与内建子组件从 `@site0/tijs/kit` 引入（构建有零根桶静态引用断言）。若业务再从 `@site0/tijs` 根桶导入 `init_ti_std_fields` 等根桶独有函数，TiJS 包根仍会进入消费端闭包；本地可用 `scripts/bench-walnut.mjs` 实测对比。

## ServerConfig 最小配置

- **`protocal`（`"http" | "https"`，必填）**：服务协议；注意字段名是源码既有拼写，不要改成 `protocol`。
- **`host`（`string`，必填）**：服务主机。
- **`port`（`number`，必填）**：服务端口；`getUrl` 对端口 `80` 不输出显式端口。
- **`apiPrefix`（`string`，可选）**：API 前缀；调用 `getApiUrl` 时必须已配置。
- **`lang`（`I18nLang`，可选）**：合法值为 `"zh_cn"`、`"en_us"`、`"zh_hk"`、`"en_uk"`（下划线键）；内部 `I18n.toLangKey` 可兼容连字符输入，但 `ServerConfig.lang` 的 TypeScript 类型要求下划线键。
- **`site` / `domain`（`string`，可选）**：登录站点和域配置。
- **`i18n` / `dicts`（可选）**：服务端公共资源声明。`dicts` 类型为 `string | string[]`（资源路径，非内联字典映射），`Walnut.init` 公共阶段只加载其中以 `load://` 开头的路径；资源 JSON5 格式、加载链与字典注册契约见 [Walnut 字典适配](../20.core/30-wn-dict.md)。

## 放置登录组件

注册名是 `WnSignin`（小写第二个 `i`），不是 `WnSignIn`：

```xml
<WnSignin :err-code="session.data.errCode" @submit="onSignIn" />
```

```ts
import { useSessionStore } from "@site0/ti-walnut";

const session = useSessionStore();

async function onSignIn(info: { username?: string; password?: string }) {
  await session.signIn(info, async () => {
    // 登录成功后加载应用自己的数据。
  });
}
```

组件只收集并提交表单；`useSessionStore` 才负责调用服务、保存会话和记录错误码。

## 放置对象浏览器

### 无后端本地 smoke

无后端环境下按下面 4 步本地初始化：

1. 安装核心与 Walnut 语言包（`lang = "zh_cn"`）；
2. 调用 `init_ti_std_fields()` 与 `init_ti_std_columns()`；
3. `createApp(App)` 后 `installTiComponents(app)` 与 `updateInstalledComponentsLangs(lang)`；
4. **直接 `app.mount("#app")`**。

**明确不写 `Walnut.init`**：无后端时不要调用 `Walnut.init`，因为它内部 `loadLoginSetup`（`src/core/wn-server.ts:274-288`）会 `fetch` `/a/login_mode` 登录配置且未对网络错误做 try/catch；服务不可达会 reject 并导致 `.then` 里的挂载不执行。只有 Walnut 服务可达并配好 `host`/`port`/`apiPrefix` 时，才使用上一节的完整联网引导。

离线 smoke 专用 `main.ts`（替换消费工程 `src` 目录下的入口 `main.ts`）：

```ts
import { createApp } from "vue";
import {
  init_ti_std_columns,
  init_ti_std_fields,
  installTiComponents,
  installTiCoreI18n,
  updateInstalledComponentsLangs,
} from "@site0/tijs";
import { installWalnutI18n } from "@site0/ti-walnut";
import App from "./App.vue";
import "./style.scss";
import "@site0/tijs/style.css";
import "@site0/ti-walnut/style.css";

const lang = "zh_cn";

installTiCoreI18n(lang);
installWalnutI18n(lang);
init_ti_std_fields();
init_ti_std_columns();

const app = createApp(App);
installTiComponents(app);
updateInstalledComponentsLangs(lang);

// 无后端本地 smoke：直接挂载，不调用 Walnut.init（其内部 loadLoginSetup 会 fetch 登录配置且未捕获网络错误）
app.mount("#app");
```

配套 `App.vue`（替换消费工程根组件）：

```xml
<template>
  <div>
    <WnObjMeta :value="sampleObj" />
    <WnObjTable :data="sampleList" />
    <WnObjBrowser
      load-mode="puppet"
      gallery-mode="table"
      home-path="~"
      :obj-list="sampleList"
      :obj-path="[]" />
    <WnLazyProxy com-type="TiRoadblock" :com-conf="{ text: 'lazy-ok' }" />
  </div>
</template>

<script setup lang="ts">
import type { WnObj } from "@site0/ti-walnut";
import { WnObjMeta, WnObjTable, WnObjBrowser, WnLazyProxy } from "@site0/ti-walnut";
import "@site0/tijs/style.css";
import "@site0/ti-walnut/style.css";

const sampleObj: WnObj = {
  id: "o1",
  nm: "readme.md",
  title: "readme.md",
  race: "FILE",
  len: 12,
  tp: "md",
  mime: "text/markdown",
};
const sampleList = [sampleObj];
</script>
```

预期判据与负向对照：

- 页面出现对象 meta 表单和默认对象表格（DOM 含 `.wn-obj-table`、文本含 `readme.md`）以及懒代理内层占位内容，浏览器控制台无 `Fail to found field`/`Fail to found column` 异常、无 `Failed to resolve component` 或 `missing template or render function` 警告。
- 若删掉 `init_ti_std_fields()`/`init_ti_std_columns()`，默认 meta 字段或表格列会触发上述字段/列缺失错误（初始化前直接 `getField('obj.nm')` 与 `getColumn('obj.nm')` 均抛错，初始化后可正常取得）。
- 该示例用 `puppet` 模式直接消费外部 `objList`/`homePath` 数据，不发远端目录查询；组件自身的 `Symbol(EVENT_BUS)` 等良性 injection 提示（若宿主未挂总线）不属于字段缺失错误。
- 懒代理示例只使用规范名 `<WnLazyProxy ...>`（`com-type` 也是 `WnLazyProxy`）；旧拼写 `WnLazzyProxy` 仅为已废弃兼容别名。本页不承诺 `WnObjViewer` 的 `meta-change` 事件外发或动态 `homePath` 切换行为。

### 生产环境 worker 模式

服务可达且已建立会话/配置时，生产环境可让 `WnObjBrowser` 主动向 Walnut 后端查询目录：

```xml
<WnObjBrowser load-mode="worker" home-path="~" />
```

`worker` 模式让组件根据 `homePath` 主动加载远端目录（需服务可达且已配置会话）；若上层已经准备好 `objList` 与路径数据，则使用 `puppet` 模式由外部数据驱动。首例全局标签 `WnObjBrowser` 对应 W-INSTALL 修复后真实注册的 SFC。

## 下一步

- 对象 CRUD 与查询：阅读 [useWnObj](../40.features/use-wn-obj.md)。
- SQLX 查询：阅读 [useSqlx](../40.features/use-sqlx.md)。
- 标准列表的查询、选择、编辑与保存：阅读 [标准对象列表 store](../50.stores/std-list.md)。

## 延伸阅读

- **源码入口**
  - `src/index.ts` —— 构建与声明生成共用的纯导出桶。
  - `src/lib/index.ts` —— 组件加入 TiJS 注册表。
  - `src/core/wn-server.ts` —— 服务初始化、配置和会话请求。
  - `src/i18n/index.ts` —— Ti Walnut 语言包安装。
  - `src/lib/view/obj/obj-meta/WnObjMeta.vue` —— 默认 meta 字段列表定义。
  - `src/lib/view/obj/obj-table/WnObjTable.vue` —— 默认对象表格列引用入口。
  - `src/lib/view/misc/signin/WnSignIn.vue` —— 登录表单事件。
  - `src/lib/_store/use-session.store.ts` —— 登录动作。
- **相关文档**
  - [服务与会话](../10.concepts/03-server-session.md) —— 理解票据和 store 的分工。
  - [组件注册](../10.concepts/02-component-registration.md) —— 理解导入副作用与注册名。
