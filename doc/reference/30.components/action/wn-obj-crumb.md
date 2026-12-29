---
title: WnObjCrumb 对象面包屑
keywords: [WnObjCrumb, 对象面包屑, 路径导航, breadcrumb, crumb, WnObj, TiCrumb, 面包屑]
status: draft
---

# WnObjCrumb 对象面包屑

## 介绍

`WnObjCrumb` 把一组 `WnObj` 对象按数组顺序转换并渲染成面包屑导航条，点击某一级时把**原始 `WnObj` 对象**通过 `change` 事件交给宿主。它内部包装 TiJS 的 `TiCrumb`，自身不请求后端、不改路由、不维护选中态。

注册与发现元信息（已对照源码核对）：

- **源码目录**：`src/lib/action/obj-crumb/`，所属分组入口 `src/lib/action/index.ts` 默认 `TiComSet` 的 `WnObjCrumb` 键；经 `src/lib/index.ts` 的 `tiPutComponents(_com_set_action)` 默认注册。
- **schema `comType` / `COM_TYPE`**：`"WnObjCrumb"`（`wn-obj-crumb-index.ts:5,12`）。
- **全局 Vue 组件名**：`"WnObjCrumb"`（`install` 执行 `app.component("WnObjCrumb", WnObjCrumb)`，`wn-obj-crumb-index.ts:14-16`）；模板中写 `<WnObjCrumb>`。
- **TiComRace**：`TILE`（`wn-obj-crumb-index.ts:11`）。注意它位于源码分组目录 `action/`，但注册 `race` 是 `TILE`；目录按源码归属，不按 `race` 改名。
- **`Info` 其他字段与导入**：`WnObjCrumbInfo` 未设 `icon`、`text`、`i18n`、`defaultProps` 或 `exampleProps`；组件、`Info` 与 `WnObjCrumbProps` / `WnObjCrumbEmitter` 类型均可从 `@site0/ti-walnut` 包根导入。导入包根即触发默认 `tiPutComponents` 注册，再调 TiJS `installTiComponents(app)` 即可全局使用标签；若只做 Vue 局部/手动安装，可调用 `WnObjCrumbInfo.install(app)`，但 schema `comType` 动态渲染仍需组件已进入 TiJS 注册表。TiJS 注册模型见纯文本跨库路径 `tijs/doc/reference/10.concepts/01-component-model.md`。

本篇按最小使用契约逐项核对了 Props 默认值、转换与事件转发规则；尚未做真实浏览器视觉与长链交互回归，保持 `status: draft`。

## 例子

### JSON 配置

下面作为 schema `comConf` 传给 `comType: "WnObjCrumb"`；由于 `data` 是带对象 ID 的数组，纯静态配置通常只在固定层级演示时使用，真实项目更多在 Vue 组件中传响应式 `data`：

```json
{
  "data": [
    { "id": "dir-root", "nm": "root", "title": "全部文件", "race": "DIR" },
    { "id": "dir-docs", "nm": "docs", "title": "文档", "race": "DIR" },
    { "id": "file-readme", "nm": "README.md", "race": "FILE", "mime": "text/markdown" }
  ]
}
```

### Vue 最小可运行例子

完整 SFC（导入包根即已完成默认注册；若宿主尚未调用 `installTiComponents(app)`，这里的命名导入组件在 `<script setup>` 中局部可用，不依赖全局注册）：

```xml
<script setup lang="ts">
  import { ref } from "vue";
  import { WnObjCrumb } from "@site0/ti-walnut";
  import type { WnObj } from "@site0/ti-walnut";

  const pathItems = ref<WnObj[]>([
    { id: "dir-root", nm: "root", title: "全部文件", race: "DIR" },
    { id: "dir-docs", nm: "docs", title: "文档", race: "DIR" },
    { id: "file-readme", nm: "README.md", race: "FILE", mime: "text/markdown" },
  ]);

  const currentId = ref("dir-docs");

  function onCrumbChange(obj: WnObj) {
    // 组件只通知被点中的原始对象；切换路由或当前目录由宿主执行
    currentId.value = String(obj.id);
  }
</script>

<template>
  <div>
    <WnObjCrumb :data="pathItems" class="crumb-wrapper" @change="onCrumbChange" />
    <p>最近点击对象 ID：{{ currentId }}</p>
  </div>
</template>
```

## 控件参数

### 数据

- **`data`（`WnObj[]`，可选，默认 `[]`）**：`withDefaults` 以工厂函数 `() => []` 提供默认空数组（`WnObjCrumb.vue:7-9`），每个实例得到独立默认数组；未传或传 `null`/`undefined` 时内部按 `(props.data || [])` 处理，渲染空面包屑而不报错。
  - 响应式更新：`CrumbItems` 是 `computed`，`props.data` 替换或内部项变化会触发重算（`use-wn-obj-crumb-api.ts:38-40`）。
  - 每项映射为 `{ value: obj.id, icon: getWnObjIcon(obj, "fas-cube"), text: obj.title || obj.nm || obj.id }`（`use-wn-obj-crumb-api.ts:22-28`）：
    - 面包屑项标识取 `obj.id`，传给内部 `TiCrumb` 的 `data`；`TiCrumb` 默认 `getValue` 按 `it.id || it.value` 取值，因此拿到该 `value`。
    - 图标经 `getWnObjIcon(obj, "fas-cube")` 解析（按对象 `tp`/`mime`/`race`/`icon` 取图标，回退 `"fas-cube"`）。
    - 显示文本按 `obj.title → obj.nm → obj.id` 用逻辑或 `||` 回退，空字符串 `title: ""` 会继续回退到 `nm`。
  - `WnObj` 在本库类型中是 `Record<string, any>`（`src/_types/wn-types.ts`），但调用方应传带字符串 `id`、`nm` 及合法 `race`（`DIR`/`FILE`）的真实对象，否则点击回查可能匹配不到（见「事件」）。

### 行为

- **纯渲染与转发**：内部只把 `CrumbItems` 传给 `<TiCrumb :data="...">` 并监听其 `change`（`WnObjCrumb.vue:15-17`），没有 `watch`、没有 `onMounted` 请求、没有对外 `defineExpose`。
- **不接管导航**：点击项只发出 `change` 通知，不调用 `router.push`、不改对象 store、不发 `Walnut.exec`；是否跳转、是否更新上层列表完全归宿主。
- **当前高亮不对外暴露 Prop**：`WnObjCrumb` 未接收也未向 `TiCrumb` 传 `value`，因此不会通过组件 Prop 控制 `TiCrumb` 的 `is-current` 当前级高亮；内部 `TiCrumb` 的 `separator`、`emitValueType`（默认 `"id"`）、`getValue` 等配置也未开放同名 Prop 透传。

### 外观

- **`className`（继承自 `CommonProps`，可选，默认 `undefined`）**：绑定到根 `<div class="wn-obj-crumb" :class="props.className">`（`WnObjCrumb.vue:15`），与固定类 `wn-obj-crumb` 合并。共享 Props 规则见纯文本跨库路径 `tijs/doc/reference/10.concepts/02-common-props.md`。
- **`style`（继承自 `CommonProps`，可选，默认 `undefined`）**：通过 `:style="props.style"` 绑定到根 `<div>`。
- **attrs fallthrough**：组件是单根 `<div>` 且未设 `inheritAttrs: false`，未声明为 Props 的 `class`、`id` 等 attrs 按 Vue 默认 fallthrough 合并到根节点。注意 `style` 已声明为 Prop（进入 `props.style` 再绑定到根，最终同样作用于根节点样式），而 `className` 是已声明 Prop，不会作为普通 HTML attribute 输出。

### 回调

本组件没有函数类型回调 Props（`WnObjCrumbProps` 仅 `CommonProps & { data?: WnObj[] }`）；交互通过 `change` 事件交给上层。

### 嵌套

本组件**无插槽**。内部 `<TiCrumb>` 是自闭合标签（`WnObjCrumb.vue:16`），没有把插槽转发给 `TiCrumb`，因此 `TiCrumb` 自身的 `head`/`tail` 插槽也无法经 `WnObjCrumb` 传入。

### 事件

- **`change`（payload：`WnObj`）**：点击任一级面包屑项时，`TiCrumb` 以该项 `value`（即 `obj.id`）发出 `change`；`onCrumbChange(id)` 用 `_.find(props.data || [], it => it.id == id)` 查找对象（注意是宽松相等 `==`），找到后才 `emit("change", obj)`（`use-wn-obj-crumb-api.ts:44-49`）。
  - 载荷是 `props.data` 里匹配到的**原始 `WnObj` 对象引用**，不是内部转换后的 `{ value, icon, text }` 面包屑项。
  - 若传入 ID 匹配不到 `props.data` 中的对象（例如数据已异步替换），本次点击**不发出** `change`；若 `TiCrumb` 因项值为 nullish 发出 `null`，`_.find` 找不到 `it.id == null` 项时同样不发。
  - 源码没有去重判断：重复点击同一级也会再次发出 `change`（每次点击最多 1 次）。
  - 不发 `update:value`、`input` 或其他事件，不支持 `v-model`。
- **其他 Vue 监听器 fallthrough**：只声明了 `change` emit；向组件传的普通原生 DOM 监听器（如 `@click`）按 Vue attrs fallthrough 绑到根 `<div>`，与 `change` 互不影响。

## 总结

`WnObjCrumb` 适合把上层已计算好的祖先/路径 `WnObj[]` 渲染成对象面包屑，并在用户点击某级时回传原始 `WnObj`。宿主负责提供 `data` 和监听 `change` 做跳转或目录切换；需要头尾自定义内容、手动指定当前高亮项或细调 `TiCrumb` 分隔符/外观参数时，直接使用 TiJS `TiCrumb` 更灵活（其通用说明见纯文本跨库路径 `tijs/doc/reference/30.components/tile/ti-crumb.md`）。

## 延伸阅读

- **源码入口**
  - `src/lib/action/index.ts` —— `action` 分组默认 `TiComSet`（含 `WnObjCrumb` 键）。
  - `src/lib/action/obj-crumb/wn-obj-crumb-index.ts` —— `COM_TYPE`、`TILE` race、`install` 与导出。
  - `src/lib/action/obj-crumb/wn-obj-crumb-types.ts` —— `WnObjCrumbProps`、`WnObjCrumbEmitter` 与 `WnObjCrumbItem` 类型。
  - `src/lib/action/obj-crumb/WnObjCrumb.vue` —— `data` 默认值、根 class/style 绑定与 `TiCrumb` 接线。
  - `src/lib/action/obj-crumb/use-wn-obj-crumb-api.ts` —— 面包屑项映射与 `change` 回查转发逻辑。
  - `src/core/wn-util.ts` —— `getWnObjIcon` 图标解析与回退入口。
- **相关文档**
  - [组件总目录](../README.md) —— 默认注册组件唯一全量清单与分组导航。
  - [组件注册模型](../../10.concepts/02-component-registration.md) —— 目录、`race`、`comType` 与导入副作用。
  - [Walnut 对象模型](../../10.concepts/04-obj-model.md) —— `WnObj` 的 `id`/`nm`/`title`/`race`/`tp` 字段含义。
  - [WnObjBrowser](../view/obj/wn-obj-browser.md) —— 对象浏览组合视图（自带路径栏场景的另一种选型）。
