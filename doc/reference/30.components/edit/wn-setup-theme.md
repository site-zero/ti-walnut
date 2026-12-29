---
title: WnSetupTheme 主题设置编辑器
keywords: [WnSetupTheme, 主题设置编辑器, theme, autoPreview, EDIT]
status: draft
---

# `WnSetupTheme` 主题设置编辑器

## 介绍

`WnSetupTheme` 用一句话概括：列出内置的三种界面主题选项，点击时发出所选主题名，并可选立即把根元素类名切到该主题。它是默认组件集中的编辑器，注册 `TiComRace` 为 `EDIT`，源码目录为 `src/lib/edit/setup-theme/`。

组件内置的候选固定来自 `getAvailableThemes()`：`auto-color-mode`（自动/跟随系统）、`dark`（深色）、`light`（浅色）；列表项与当前 `value` 用 `==` 比较，相等项附加 `is-current` 类，各候选项 `<dl>` 输出 `data-theme` 属性。

本篇已核对下列最小使用契约（关键 Props、运行时默认值、`change` 触发与主题副作用）；其余组合场景尚未做全量回归，按规范保持 `status: draft`。

## 例子

### 最小 JSON 配置

`value` 在 TS 类型 `WnSetupThemeProps` 中声明为必填 `string`，但 SFC `withDefaults` 给了运行时默认值 `"auto-color-mode"`。为同时满足类型检查与运行时一致性，最小配置显式写出 `value`（运行时省略它也会回退到 `"auto-color-mode"`）：

```json
{
  "value": "dark"
}
```

### Vue 最小可运行例子

组件没有 `modelValue` / `update:modelValue`，不要直接对它使用 `v-model`；用 `:value` 配合 `@change`：

```xml
<script setup lang="ts">
  import { ref } from "vue";
  import { WnSetupTheme } from "@site0/ti-walnut";

  const theme = ref("dark");
  // 默认 autoPreview 为 false：只收 change，由宿主决定是否调用 setTheme / 保存
  function onThemeChange(next: string) {
    theme.value = next;
  }
</script>

<template>
  <WnSetupTheme :value="theme" :auto-preview="false" @change="onThemeChange" />
</template>
```

若希望点击后立即改变 `document.documentElement.className` 预览，把 `autoPreview` 设为 `true`（见下方副作用边界）。

## 控件参数

### 数据

- **`value`（`string`）**：决定哪一项带 `is-current` 类。TS 类型必填；SFC `withDefaults` 运行时默认 `"auto-color-mode"`。组件只拿它做选中高亮，不会把它自动同步成当前页面主题。
- 内置选项固定 3 项（`src/core/wn-gui-theme.ts`）：`auto-color-mode`、`dark`、`light`，本组件不提供自定义候选列表 Props。

### 行为

- **点击处理**：点击某个 `<dl data-theme="...">` 项时，先执行 `emit("change", it.value)`，随后仅在 `autoPreview` 为真时执行 `_theme.value.setTheme(it.value)`。
- **重复点击也发事件**：处理器没有“新旧值相等则忽略”的判断，点击已经高亮的当前项同样会发出一次 `change`。
- **副作用归属**：
  - 组件本身不持久化主题：`autoPreview` 调用的 `setTheme` 只做 `document.documentElement.className = themeName`（**整体替换** `<html>` 的 `className`，不是追加类名），不调用同文件的 `saveTheme()`，不写 `localStorage`。
  - 主题持久化与取消弹窗后的回滚由宿主负责；`useWnGUITheme.saveTheme` / `restoreTheme` 属于另一层主动调用入口。
  - 组件不发任何后端命令或网络请求。
  - `themeKey` 仅传给内部 `useWnGUITheme({ themeKey })`，而组件内只调用其 `setTheme`（不使用 `themeKey`），因此当前组件点击路径下 `themeKey` 无可观察持久化效果。

### 外观

- 根节点固定类名 `wn-gui-theme-setup`，内部含固定 `<h4>` 标题与三列候选卡片；`autoPreview` 未声明在 `withDefaults` 中，作为 Boolean Prop 省略时运行时值为 `false`。
- **`className` / `style`（来自 `CommonProps` 类型继承）未接线**：模板根只绑定静态类 `wn-gui-theme-setup`，没有读取或绑定 `props.className`、`props.style`；普通 HTML `class` 未在 Props 声明，仍按 Vue attrs 透传合并到根节点。

### 回调

本组件没有函数类型的回调 Props（`StrOptionItem` 来自固定列表，不需要调用方传入回调）。

### 嵌套

本组件未提供插槽，标题、图标和文案由内置列表与 `I18n.text` 决定。

### 事件

- **`change`**：每次点击候选项触发 **1 次**，实际载荷为被点击项的 `it.value` 字符串（内置三项之一：`"auto-color-mode"` / `"dark"` / `"light"`）；`WnSetupThemeEmitter` 类型标注为 `payload: any`，运行时载荷是上述字符串。事件先于可选的 `autoPreview` 换肤执行。

## 总结

`WnSetupTheme` 是轻量主题选择器：选什么发什么，默认只通知不改页面主题；需要即点即看时显式开 `autoPreview`，需要记住选择时由宿主在 `change` 或弹窗确认后调用 `useWnGUITheme().saveTheme()` 等接口保存。

## 延伸阅读

- **源码入口**
  - `src/lib/edit/setup-theme/wn-setup-theme-index.ts` —— 注册名、`EDIT` race、`install` 与 `defaultProps`/`exampleProps` 元数据。
  - `src/lib/edit/setup-theme/wn-setup-theme-types.ts` —— Props 与 `WnSetupThemeEmitter` 类型。
  - `src/lib/edit/setup-theme/WnSetupTheme.vue` —— `withDefaults`、点击处理与模板绑定。
  - `src/core/wn-gui-theme.ts` —— `getAvailableThemes`、`setTheme`、`saveTheme` 的实际实现。
- **相关文档**
  - [组件总目录](../README.md) —— 默认组件目录与相邻分类入口。
  - [WnSliderEditor](wn-slider-editor.md) —— 同一 `edit/` 目录下的另一个编辑器（`TILE` race）。
