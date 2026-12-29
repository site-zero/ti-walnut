---
title: WnObjTitle 对象标题
keywords: [WnObjTitle, 对象标题, 重命名, 双击编辑, prefixIcons, CommonProps]
status: done
---

# `WnObjTitle` 对象标题

## 介绍

`WnObjTitle` 用于显示对象图标、标题和悬浮元数据提示，并支持双击标题进行快捷编辑。它只发出标题变化，不自行调用后端保存；组件位于 `src/lib/input/`，但注册的 `TiComRace` 是 `VIEW`。本篇已逐项核对源码与下列示例，维持 `done`。

## 例子

### JSON 配置

```json
{
  "meta": {
    "id": "demo-id",
    "nm": "readme.md",
    "race": "FILE",
    "mime": "text/markdown",
    "title": "项目说明"
  }
}
```

### Vue 标签调用

```xml
<script setup lang="ts">
  import { ref } from "vue";
  import { WnObjTitle } from "@site0/ti-walnut";
  import type { WnObj } from "@site0/ti-walnut";

  const obj = ref<WnObj>({
    id: "demo-id",
    nm: "readme.md",
    race: "FILE",
    mime: "text/markdown",
    title: "项目说明",
  } as WnObj);

  function onTitleChange(next: string | null) {
    // 宿主收到变更后再自行持久化；null 表示用户提交了空标题
    void next;
  }
</script>

<template>
  <WnObjTitle :meta="obj" @change="onTitleChange" />
</template>
```

也可以显式传 `:value` 覆盖显示文本；注意实现使用逻辑或 `||`，空字符串 `value=""` 会继续回退到 `meta.title` 或 `meta.nm`，不会把标题显示为空串（见「数据」）。

## 控件参数

### 数据

- **`value`（`string`，可选）**：优先显示的标题文本，无默认值。实际计算表达式为 `props.value || props.meta?.title || props.meta?.nm || ""`（`use-wn-obj-title-api.ts:27-29`），因此空串 `""` 属于 falsy，会落到下一级。
- **`meta`（`WnObj`，可选）**：对象元数据。图标取 `getWnObjIcon(props.meta, "fas-file")`（缺省回退图标 `fas-file`）；有 `meta` 时用于生成悬浮提示内容，字段回退顺序为 `meta.title → meta.nm`。

标题显示回退顺序为：`value`（非空字符串）→ `meta.title`（非空）→ `meta.nm`（非空）→ `""`。

### 行为

- **双击编辑**：`.as-text` 绑定 `@dblclick.left`（仅鼠标左键双击），调用 `useWnObjTitleApi.onEdit`：设置内部 `_editing=true`（根类 `is-editing`）并 `await Be.EditIt($el)`；`EditIt` 返回后复位 `_editing=false`。返回值为 `null`/`undefined`（取消）时**不发事件**；返回空字符串 `""` 时转换为 `null` 发出 `change`；非空字符串原样发出。
- **`actionBar`（`ActionBarProps`，可选）**：右侧菜单始终渲染，默认配置为 `{ barPad: "none", barItemSet: { EDIT: { icon: "fas-pen-to-square", tip: "Edit Title", action: () => api.onEdit() } }, items: ["EDIT"] }`，再用 `_.assign(re, props.actionBar)` 浅合并用户配置（用户传同名顶层键会整体替换对应键）。
- **副作用归属**：
  - 组件不发任何后端保存请求；持久化由父层监听 `change` 后调用 store / `useWnObj.update` 等接口完成。
  - 悬浮提示有全局注册副作用：`watch(() => props.meta, ..., { immediate: true })` 在 `TI_APP_TIPS.api` 可用且 `meta` 非空时，先移除旧提示 ID 再 `addTip` 注册一个 `TiHtmlSnippet` 提示（内容为由 `meta` 的 title/nm/local/lbls/tp/mime/len/sha1 拼成的 HTML 表格，随机 scope）；组件卸载 `onUnmounted` 时调用 `removeTip` 清理当前提示 ID。

### 外观

- **`prefixIcons`（`IconProps[]`，可选）**：提供时在对象图标**之前**按数组顺序渲染一组 `.info-icon` 提示图标；未传时不渲染该组（模板判断 `v-if="props.prefixIcons"`）。
- **`CommonProps`（`className` / `style`，仅类型继承、当前未接线）**：共享类型规则文档见纯文本路径 `tijs/doc/reference/10.concepts/02-common-props.md`（相对 site-zero 工作区根的逻辑路径）。本组件 `WnObjTitleProps` 虽交叉继承了 `CommonProps`，但 `WnObjTitle.vue` 根节点只绑定固定类 `wn-obj-title` 与 `TopClass`（仅含编辑态 `is-editing`），全文件未读取或绑定 `props.className`、`props.style`；且这两个名字已声明为组件 Props，不会作为未声明 attrs 落到根 DOM。因此传 `className` / `style` 当前**不会**改变根节点类名或内联样式。普通 HTML `class` 属性（不是 `className`）未声明为 Prop，仍按 Vue attrs fallthrough 合并到根 `<div>`（实测 `class="wn-obj-title html-cls"`）。

### 回调

本组件没有独立函数类型 Props；动作行为由 `actionBar` 配置与内部编辑 API 组合。

### 嵌套

本组件未提供插槽，图标、文本与动作菜单由 Props 和内部模板决定。

### 事件

- **`change`（`string | null`）**：快捷编辑（双击或 `actionBar` 的 `EDIT` 动作触发 `api.onEdit`）返回非 `null`/`undefined` 结果时触发 **1 次**；返回 `""` 时载荷为 `null`。`EditIt` resolve 为 `null`/`undefined` 时不触发。组件不会额外发出 `update:value` 等模型事件。

## 总结

`WnObjTitle` 适合对象详情标题栏和列表卡片标题：用 `meta`/`value` 驱动显示，监听 `change` 后由上层保存。不要依赖 `className`/`style` 改变外观（类型继承但未接线）；需要加外层类名时用普通 HTML `class`。

## 延伸阅读

- **源码入口**
  - `src/lib/input/obj-title/wn-obj-title-index.ts` —— 注册信息、`VIEW` race 与 `install`。
  - `src/lib/input/obj-title/wn-obj-title-types.ts` —— Props 与 Emitter 类型。
  - `src/lib/input/obj-title/WnObjTitle.vue` —— 根类绑定、图标/前缀图标顺序、双击与菜单接线。
  - `src/lib/input/obj-title/use-wn-obj-title-api.ts` —— `||` 标题回退、提示注册与 `onEdit` 事件规则。
  - `src/lib/input/obj-title/use-wn-obj-title-actons.ts` —— 默认 `EDIT` 动作与 `_.assign` 合并（文件名 `actons` 为源码原名）。
- **相关文档**
  - [对象模型](../../10.concepts/04-obj-model.md) —— `title`、`nm` 与对象元数据字段说明。
  - [useWnObj](../../40.features/use-wn-obj.md) —— 宿主监听 change 后持久化元数据的接口入口。
  - [组件总目录](../README.md) —— 返回默认组件目录。
