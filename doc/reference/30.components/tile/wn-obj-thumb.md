---
title: WnObjThumb 对象缩略卡片
keywords: [WnObjThumb, 对象缩略卡片, thumb, getStyle, prefixIcons, TILE]
status: draft
---

# `WnObjThumb` 对象缩略卡片

## 介绍

`WnObjThumb` 用一句话概括：用紧凑卡片展示一个对象的类型图标、按规则拼出的文本以及可选的前后附加图标。它注册 `TiComRace` 为 `TILE`，源码目录为 `src/lib/tile/obj-thumb/`，只做本地计算与渲染。

本篇已核对最小例子、默认外观值、文本与图标规则以及实际事件边界；`BoxAspectProps` 的其余外观组合尚未逐一全量验收，保持 `draft`。

## 例子

### 最小 JSON 配置

```json
{
  "value": {
    "title": "季度报告",
    "nm": "q4-report",
    "tp": "pdf",
    "mime": "application/pdf"
  }
}
```

### Vue 最小可运行例子

```xml
<script setup lang="ts">
  import { WnObjThumb } from "@site0/ti-walnut";
  import type { IconProps, Vars } from "@site0/tijs";

  const item: Vars = { title: "季度报告", nm: "q4-report", tp: "pdf", mime: "application/pdf" };
  const getStyle = (obj: Vars): Vars => ({ opacity: obj.tp === "pdf" ? 1 : 0.6 });
  const getPrefixIcons = (obj: Vars): IconProps[] =>
    obj.mime ? [{ value: "fas-file-lines" }] : [];
  const getSuffixIcons = (obj: Vars): IconProps[] =>
    obj.tp === "pdf" ? [{ value: "fas-star" }] : [];
</script>

<template>
  <WnObjThumb
    :value="item"
    :get-style="getStyle"
    :get-prefix-icons="getPrefixIcons"
    :get-suffix-icons="getSuffixIcons"
  />
</template>
```

## 控件参数

### 数据

- **`value`（`Vars`，可选）**：要展示的对象或对象摘要，默认 `undefined`。内部图标用 `getWnObjIcon(props.value)` 根据对象类型信息解析（`use-obj-thumb-api.ts:12-14`）。
- **文本 `ObjText` 真实规则**（`use-obj-thumb-api.ts:16-31`）：
  1. 先令 `obj = props.value ?? {}` 且初值为 `I18n.text("i18n:nil")`，但紧接着 `if (obj)` 对 `{}` 也成立，执行 `re = nm`——因此当 `value` 为 `undefined`/`null`，或 `value` 没有 `nm` 且不满足下一步条件时，`.part-text` 渲染为**空字符串**，不会显示 `nil` 占位文案（已用 SSR 实测锁定）。
  2. 仅当 `title` 和 `nm` 都真值且 `title != nm` 时，用 `title` 作为文本：若还给了 `tp` 且 `title` 尚未以 `"." + tp` 结尾，就追加 `"." + tp`（如 `title: "Report", nm: "r.pdf", tp: "pdf"` 显示 `Report.pdf`；已带 `.pdf` 后缀则不重复追加）。
  3. 其余情况（含 `title === nm` 或无 `title`）显示 `nm`。
- **`boxFontSize` / `boxPadding`（`AspectSize`，可选）**：来自 `BoxAspectProps`，SFC `withDefaults` 运行时默认分别为 `"s"` 和 `"t"`，经 `useBoxAspect` 生成根样式变量 `--box-fontsz: var(--ti-fontsz-s)` 与 `--box-padding: var(--ti-box-pad-t)`。

### 行为

- 纯同步计算：根据 `value` 和三个回调 Props 算出根样式与图标/文本序列，不自行保存或改写输入。
- **副作用归属**：组件自身不发后端命令或网络请求、不写本地存储；副作用仅限于调用宿主传入的 `getStyle`、`getPrefixIcons`、`getSuffixIcons` 函数（函数自身副作用由调用方负责）。

### 外观

- **`className` / `style` 已接线**（与其他几个只类型继承的组件不同）：`useBoxAspect` 把 `className` 合入 `TopClass`，`style` 与 `boxFontSize`/`boxPadding` 等合入基础 `TopStyle`，组件再把它与 `getStyle` 的返回值用 `CssUtils.mergeStyles` 合并（`WnObjThumb.vue:14-35,39`）。两者同名 CSS 属性冲突时后合并的 `getStyle` 值覆盖 `props.style`（测试 C03 已断言）。
- 根节点固定类 `wn-obj-thumb` 并合并 `TopClass`，普通 HTML `class`/`style` 与声明的 `className`/`style` 合并结果由 Vue 模板与 `useBoxAspect` 共同作用。

### 回调

- **`getStyle`（`(obj: Vars) => Vars`，可选）**：计算根样式时调用；入参为 `props.value || {}`（`value` 为 falsy 时收到 `{}`）。
- **`getPrefixIcons` / `getSuffixIcons`（`(obj: Vars) => IconProps[]`，可选）**：**仅当回调存在且 `props.value` 为 truthy 时**才调用，否则返回空数组 `[]`（不会在 `value` 为空时调用回调）。
- **图标渲染顺序提醒**：模板从上到下依次渲染 **对象图标 `ObjIcon` → `PrefixIcons` → 文本 `.part-text` → `SuffixIcons`**。虽然回调名是 `PrefixIcons`，它在本组件里位于对象图标**之后**、文本之前（与 `WnObjTitle` 把 `prefixIcons` 放在对象图标之前不同）；每个图标以 `<TiIcon v-bind="icon">` 渲染。

### 嵌套

本组件无插槽，图标、文本与附加图标全部由 Props 与回调生成。

### 事件

- `WnObjThumb.vue` **没有 `defineEmits`**，组件内部不主动发出任何组件事件（如 `change`、`click` 自定义载荷等）。
- 未声明的原生事件监听（例如模板上的 `@click` / `onClick`）不在 Props/Emits 声明内，按 Vue 默认 `inheritAttrs` 作为 attrs fallthrough 绑定到根 `<div>`，点击根区域会触发宿主原生监听，但载荷是浏览器 `MouseEvent`，并非组件自定义 emit。

## 总结

`WnObjThumb` 适合在列表、墙贴或表格单元格中做轻量对象标识：传 `value`，按需给 `getStyle` 和图标回调即可；记住文本高度依赖 `nm` 存在，缺 `nm` 且无回退时会显示空文本，且组件本身不发业务事件。

## 延伸阅读

- **源码入口**
  - `src/lib/tile/obj-thumb/wn-obj-thumb-index.ts` —— 注册名、`TILE` race 与 `install`。
  - `src/lib/tile/obj-thumb/wn-obj-thumb-types.ts` —— `WnObjThumbProps` 与函数回调签名。
  - `src/lib/tile/obj-thumb/WnObjThumb.vue` —— `withDefaults` 默认值、样式合并与图标/文本 DOM 顺序。
  - `src/lib/tile/obj-thumb/use-obj-thumb-api.ts` —— `ObjText` 与三组图标/样式计算规则。
  - `src/core/wn-util.ts` —— `getWnObjIcon` 图标回退规则。
- **相关文档**
  - [组件总目录](../README.md) —— 默认组件目录入口。
  - [WnObjTitle](../input/wn-obj-title.md) —— 对象标题展示与双击重命名，比较 prefixIcons 位置与编辑交互差异。
  - [WnObjWall](../view/obj/wn-obj-wall.md) —— 对象墙贴卡片布局的相邻展示组件。
