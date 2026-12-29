---
title: WnHubSideNav Hub 侧边导航
keywords: [WnHubSideNav, useSidebar, 侧边导航, fire, appPath, TiSidebar]
status: draft
---

# `WnHubSideNav` Hub 侧边导航

## 介绍

`WnHubSideNav` 是把共享侧边栏数据接到 TiJS `TiSidebar` 的一层薄壳，注册名与 schema `comType` 均为 `WnHubSideNav`，`TiComRace` 为 `VIEW`，源码目录为 `src/lib/view/hub/hub-sidenav/`。

三条核心责任边界（记错这三条就会遇到“放上去空白、点了不跳转、高亮不更新”）：

1. **不自取数据**：组件只读共享 `useSidebar().sidebar`（`:items="_sidebar.sidebar.value ?? []"`），**从不调用 `reload()` 或 `Walnut.fetchSidebar()`**（`src/lib/view/hub/hub-sidenav/WnHubSideNav.vue:16,39`）。宿主必须在挂载前或合适时机自己调用 `await useSidebar().reload()`。
2. **不自行跳转路由**：点击导航项只向上 emit 一个 `fire` 事件，组件内没有任何 `router.push` 或 `window.location` 跳转代码。真正跳转必须由宿主在 `@fire` 中执行。
3. **高亮读全局 `appPath`，但组件自己不更新 `appPath`**：当前项判定基于全局状态 `_gl_sta.Data.value.appPath` 与 `item.href` 的前缀比较（`WnHubSideNav.vue:22-31`）；宿主跳转路由后若不同步 `appPath`，高亮仍停在旧路径。

其他边界：Props 只有 `CommonProps`（`className`、`style`），无默认配置对象、无 `defaultProps`/`exampleProps` 定义；不提供任何插槽；内部 `TiSidebar` 的通用配置机制见 TiJS 文档（纯文本路径）`tijs/doc/reference/30.components/action/ti-sidebar.md`，本篇不复制 TiJS 全量 Props。

## 例子

### 宿主接线：先 `sidebar.reload()`，监听 `fire` 跳路由并同步 `appPath`

下面示例用类型化最小路由接口演示宿主职责；真实 `vue-router` 项目把 `hostRouter` 换成 `useRouter()` 即可（`router.push(item.href)`），无需改动组件。会话与服务初始化仍由应用引导负责（[快速上手](../../../00.start-here/01-getting-started.md)）。

配套 `<script setup lang="ts">` 逻辑：

```ts
import { onMounted } from "vue";
import {
  WnHubSideNav,
  getGlobalStatus,
  useSidebar,
} from "@site0/ti-walnut";
import type { SideBarItem } from "@site0/tijs";

interface HubHostRouter {
  push(href: string): unknown;
}

// 宿主适配点：真实 vue-router 项目替换为 useRouter() 实例
const hostRouter: HubHostRouter = {
  push: (href) => g.setData({ appPath: href }),
};

const sidebar = useSidebar();
const g = getGlobalStatus();

onMounted(async () => {
  // SideNav 不会自己拉数据：宿主显式加载共享侧边栏（需已具备会话/服务配置）
  await sidebar.reload({ pageHref: g.Data.value.appPath, pageSuffix: g.Data.value.appTitle });
});

function onFire(item: SideBarItem) {
  if (!item.href) return; // 无 href 的分组项不跳转
  hostRouter.push(item.href);
  // 同步当前应用路径供 SideNav 前缀高亮与 Sky 路径显示
  g.setData({ appPath: item.href });
}
```

对应模板（`xml` 片段，放入 `<template>`）：

```xml
<WnHubSideNav class-name="cover-parent side-nav" @fire="onFire" />
```

说明：上面 `xml` 用了 `class-name` 把 `className` Prop 传给 SideNav（SideNav 显式合并给内部 `TiSidebar`）；也可直接用普通 `class` 属性叠加。`reload` 的 `pageSuffix` 类型为 `string | undefined`，`appTitle` 类型兼容。

## 控件参数

### 数据

- **无业务数据 Props**：`WnHubSideNavProps = CommonProps & {}`（`src/lib/view/hub/hub-sidenav/wn-hub-side-nav-types.ts:1-3`）。给 `<WnHubSideNav :items="..." />` 传 `items` 不是受支持的 Props 配置（数据只来自共享 `useSidebar` store）。
- **共享数据源**：`src/lib/_store/use-sidebar.store.ts` 顶部的 `const _sidebar = ref<UserSidebar>()` 是模块级共享引用；`useSidebar()` 返回的 `sidebar` 是计算属性 `_sidebar.value?.sidebar`，`keepAt` 来自 `statusStoreKey`（`use-sidebar.store.ts:7,66-69`）。SideNav 将其转成 `_sidebar.sidebar.value ?? []` 传给 `TiSidebar` 的 `items`。
- **宿主加载与标题联动**：`await useSidebar().reload(options?)` 内执行 `_sidebar.value = await Walnut.fetchSidebar()`；若提供 `options.pageHref`（字符串），接着调用 `updateDocumentTitleByHref(options.pageHref, options.pageSuffix)`（`use-sidebar.store.ts:15-20`）。注意 `updateDocumentTitleByHref` 内部用 `getItemBy({ href })` 做 **`href` 精确匹配**（`Match.parse({ href })` 精确值匹配，不是前缀匹配）：只有找到 `href` 恰好等于 `pageHref` 的条目才拼 `标题 - pageSuffix`，找不到时只把标题设为 `pageSuffix`（若 `pageSuffix` 也缺省则为空串）。`reload` 是 async 函数，正常返回 `Promise<void>`；`Walnut.fetchSidebar` reject 时不做本地捕获。store 动作更多说明见 [GUI 与辅助 stores](../../../50.stores/gui-and-utils.md#usesidebar)。

### 行为

- **不自取数据、不触发 `reload`**：挂载、更新 Props 都不会发侧边栏请求；多次挂载多个 SideNav 实例只会共享同一份 `_sidebar`（都显示同一份已加载数据）。
- **当前项高亮 `isCurrentItem(it)`**（`WnHubSideNav.vue:22-31`）：
  - 仅当 `it.href` 非空时参与判断；取 `path = _gl_sta.Data.value.appPath || ""`，若不以 `/` 开头先补 `/`；返回 `path.startsWith(it.href)`。无 `href` 一律返回 `false`（纯文本分组标题不高亮）。
  - 这是**纯字符串前缀匹配，没有路径段边界**：例如 `href: "/files"` 在 `appPath` 为 `"/files/a.txt"`、`"/files"` 甚至 `"/files2"` 时都判为当前项；`appPath` 为 `"files2/x"`（无前导 `/`）补成 `"/files2/x"` 同样命中 `/files`（均经挂载探针实测）。
  - `SideNav` 把 `isCurrentItem` 函数作为 `is-current` 传给 `TiSidebar`；TiJS `Match.parse` 支持函数输入（`tijs/src/core/match/ti-match.ts:86-88`），`buildBarItem` 用 `is_current.value.test(it)` 算出每项布尔 `current`，`TiSidebarItem` 据此给 `<dl>` 加 `is-current` class。若宿主用 `setAppPath` 写全局路径，它会剥离 `appBase`（规则见 [useGlobalStatus](../../../40.features/use-global-status.md)），因此想与以 `/` 开头的 `href` 做前缀匹配时，需自行保证写入的 `appPath` 形态一致。
- **点击与事件链路**（TiJS 侧源码与运行时探针核实）：
  1. TiJS `TiSidebarItem` 的 `<dt>` 绑定 `@click="emit('click-item', props)"`；若条目有 `href`，标题 `<a :href="href" :target="openNewTab ? '_blank' : undefined">` 上有 `@click.prevent`，阻止浏览器默认 href 跳转（`tijs/src/lib/action/sidebar/TiSidebarItem.vue:34-44`）。点击链接文字在真实浏览器中先执行 `preventDefault`，随后冒泡到 `<dt>` 发出 `click-item`。
  2. `TiSidebar` 的 `useSidebarApi.onClickItem` 收到 `click-item` 后 `emit("fire", it)`（`tijs/src/lib/action/sidebar/_support/use-sidebar-item.ts:81-83`）。
  3. `WnHubSideNav` 的 `OnFireItem` 原样 `emit("fire", it)` 转发给外层（`WnHubSideNav.vue:18-20`）。挂载探针实测：点击一个 `<dt>`，外层 `onFire` 恰好收到 1 次回调，组件自身 0 次路由跳转、0 次网络请求。
  - **运行时 `fire` 载荷的真实形状**：SideNav 的 TS 类型声明写的是 `item: SideBarItem`，但运行时传上来的是 TiJS `buildBarItem` 构造的 **`StrictSidebarItem`**（`tijs/src/lib/action/sidebar/_support/use-sidebar-item.ts:31-66`、`tijs/src/lib/action/sidebar/ti-sidebar-types.ts:50-60`）：必含 `id`（原 `id` 缺省时回退 `` `D${depth}-I${index}` ``）、`depth`、`current`、`hidden`、`disabled`，以及挑出的 `path`、`href`、`icon`、`title` 和可选递归 `items`。`buildBarItem` **不会拷贝原条目上的其他自定义额外字段**（探针预置 `customExtra` 字段验证未出现在 `fire` 载荷中）。因此宿主回调处理 `href`/`title`/`path` 等标准字段没问题，但不要指望 `fire` 载荷里能读回自定义扩展属性；确需扩展字段可按 `id` 去 `sidebar.getItemBy({ id })` 查原数据（注意它返回深拷贝，`use-sidebar.store.ts:42-49`）。
- **路由与 `appPath` 同步归属宿主**：参考宿主 `wn-hub` 在宿主根组件的 `onOpenItem` 中执行 `if (item.href) router.push(item.href)`，并在路由守卫放行后把目标路径写入全局 `appPath`。若宿主只在 `fire` 中跳转路由而不更新 `appPath`，组件高亮不会随浏览器地址栏自动变化（组件未订阅路由对象）。

### 外观

- **`className`（`any`，可选）与 `style`（`Vars`，可选）**：显式绑定到内部 `<TiSidebar :class="props.className" :style="props.style">`（`WnHubSideNav.vue:36-38`），同时模板还固定给 `TiSidebar` 传了 `class="cover-parent"`；由于 `TiSidebar` 单根节点为 `<nav class="ti-sidebar">`，这些 class/style 最终合并到内部 `<nav>` 上（实测 `<nav>` 同时含 `ti-sidebar cover-parent` 与传入 `className`）。`CommonProps` 的 TiJS 通用说明见纯文本路径 `tijs/doc/reference/10.concepts/02-common-props.md`。

### 回调

- 无函数类型回调 Props；导航回调通过 `fire` 事件传入宿主函数处理。

### 嵌套

- 无 Vue 插槽（SideNav 模板未向 `TiSidebar` 传任何插槽内容）。菜单项图标、标题、子级缩进由 `TiSidebar` 根据数据渲染。

### 事件

- **`fire`（`item: SideBarItem`）**：声明签名 `(eventName: "fire", item: SideBarItem) => void`（`WnHubSideNav.vue:9-11`）。实际每次点击可见非禁用项 `<dt>` 时触发一次并向上转发；无 `href` 的项点击 `<dt>` 同样会发 `fire`（因为 `isCurrentItem` 只影响高亮、不过滤点击），所以宿主回调里建议先 `if (!item.href) return`。payload 运行时结构见上文 `StrictSidebarItem` 边界。`disabled` 条目由 TiJS 标记 class，但当前 `TiSidebarItem` 的 `<dt>` 点击 handler 未按 `disabled` 跳过 emit——若后端返回 `disabled` 条目且业务不允许进入，宿主也应在 `onFire` 里自行判断 `item.disabled` 守卫（`buildBarItem` 把 `disabled` 写进了 `StrictSidebarItem` 载荷）。（已核对当前 TiJS `TiSidebarItem.vue:34`：`<dt>` 的 click handler 未按 `disabled` 做条件拦截，`is-disabled` 只是样式类。）

## 总结

把 `WnHubSideNav` 当成纯受控展示壳：宿主负责 `sidebar.reload()` 喂数据、`@fire` 里执行路由 `push`、路由变化后写 `appPath` 驱动高亮。记住高亮是 `startsWith` 前缀匹配（`/files` 会命中 `/files2`）、`fire` 运行时是 `StrictSidebarItem`（不保留自定义额外字段）、链接 `<a>` 原生跳转已被 `.prevent` 拦截。

## 延伸阅读

- **源码入口**
  - `src/lib/view/hub/hub-sidenav/wn-hub-side-nav-index.ts` —— 注册名、`race` 与真实 SFC `install`。
  - `src/lib/view/hub/hub-sidenav/wn-hub-side-nav-types.ts` —— 仅含 `CommonProps` 的 Props 类型。
  - `src/lib/view/hub/hub-sidenav/WnHubSideNav.vue` —— `fire` 转发、`appPath` 前缀高亮与 `TiSidebar` 绑定。
  - `src/lib/_store/use-sidebar.store.ts` —— 模块级共享 `_sidebar`、`reload`、`getItemBy` 与标题更新。
- **相关文档**
  - [组件总目录](../../README.md) —— Hub 四区域组合中 `chute` 侧边栏的位置与责任。
  - [WnHubSky](wn-hub-sky.md) —— 同样读取 `appPath` 显示的顶部区。
  - [GUI 与辅助 stores](../../../50.stores/gui-and-utils.md) —— `useSidebar` 的数据与标题工具方法。
  - [useGlobalStatus](../../../40.features/use-global-status.md) —— `appPath` 所在全局状态与 `setAppPath` 规则。
  - TiJS 侧参考（纯文本路径）：`tijs/doc/reference/30.components/action/ti-sidebar.md`、`tijs/doc/reference/10.concepts/02-common-props.md`。
