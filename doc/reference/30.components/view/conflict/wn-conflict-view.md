---
title: WnConflictView 冲突对比视图
keywords: [WnConflictView, 冲突对比视图, conflict, myValue, taValue, VIEW]
status: draft
---

# `WnConflictView` 冲突对比视图

## 介绍

`WnConflictView` 用一句话概括：按「章节 → 冲突记录 → 字段行」展示**本地值（Local，`myValue`）与远端值（Remote，`taValue`）以及双方差异类型**的只读对比视图。它注册 `TiComRace` 为 `VIEW`，源码目录为 `src/lib/view/conflict/`。

组件**没有第三方「基线值」列**，也不处理冲突选择或保存。本篇已核对最小输入结构、标题与插槽规则和事件边界；更多数据规模/定制回调组合尚未全量验收，保持 `draft`。

## 例子

### 最小 JSON 配置（含两个冲突字段）

`ConflictItem` 在 TiJS TS 类型上要求 `id`、`text`、`myDiffType`、`taDiffType`、`myDelta`、`taDelta` 和 `fields`（`href` 可选）；其中 `id`、`myDelta`、`taDelta` 当前模板不展示，但按类型补齐才能保证 `vue-tsc` 通过：

```json
{
  "value": {
    "base_info": [
      {
        "id": "row-1",
        "text": "张三",
        "myDiffType": "CHANGE",
        "taDiffType": "CHANGE",
        "myDelta": { "age": 10 },
        "taDelta": { "age": 11 },
        "fields": {
          "age": { "myValue": 10, "taValue": 11 },
          "nickname": { "myValue": "小李", "taValue": "老李" }
        }
      }
    ]
  }
}
```

### Vue 最小可运行例子

```xml
<script setup lang="ts">
  import { WnConflictView } from "@site0/ti-walnut";
  import type { ConflictItem } from "@site0/tijs";

  const conflicts: Record<string, ConflictItem[]> = {
    base_info: [
      {
        id: "row-1",
        text: "张三",
        myDiffType: "CHANGE",
        taDiffType: "CHANGE",
        myDelta: { age: 10 },
        taDelta: { age: 11 },
        fields: {
          age: { myValue: 10, taValue: 11 },
          nickname: { myValue: "小李", taValue: "老李" },
        },
      },
    ],
  };
</script>

<template>
  <WnConflictView :value="conflicts">
    <template #footer>
      <div>由宿主在这里放处理冲突的按钮（组件本身不发事件）</div>
    </template>
  </WnConflictView>
</template>
```

## 控件参数

### 数据

- **`value`（`Record<string, ConflictItem[]>`，可选）**：冲突表，外层键为章节 key、值为该章节冲突项数组，默认 `undefined`。内部用 `_.forEach` 按对象键遍历生成章节，用 `_.map(item.fields, ...)` 把每个冲突项的 `fields` 对象展开为字段行数组。
- **每个冲突项与字段行实际消费的数据**：
  - 项级：`text`（有 `href` 时包在 `<a :href target="_blank">` 里，否则包在 `<span>` 里）、`myDiffType`、`taDiffType`（差异类型取自 TiJS `DiffItemType = "INSERT" | "DELETE" | "CHANGE"`）、`href`、`fields`；`id` 映射进内部模型但模板未显示，也未作 `:key`。
  - 字段级（`ConflictItemValue`）：只读取 `myValue` 与 `taValue`，类型为 `any`，由 Vue 插值 `{{ }}` 直接输出。
- **没有「基线值」来源**：输入类型只有 `myValue` / `taValue`（TiJS 外部类型 `tijs/src/_type/core-types.ts` 的 `ConflictItemValue` 同样只有这两个字段），源码没有第三方的 `baseValue` / 基线字段读取路径。三列表头固定为 `Conflict`（字段标题列）、`Local`（本地值列）和 `Remote`（远端值列）；字段行前另有 `Type` 行分别展示 `myDiffType` 与 `taDiffType`。
- **空态判断**：`isEmpty` 判断的是展开后的章节数组长度是否为 `0`（即 `value` 未传或 `{}`）。显示空态文本 `--No Items--`；若传 `{ empty_sec: [] }`，章节数非 0，会渲染标题 `EMPTY SEC x0` 的空章节而不是 `--No Items--`。

### 行为

- 纯同步派生展示模型（`DisplayItems` computed）：不修改输入 `value`，不自动合并或挑选冲突方。
- **副作用归属**：组件本身不发命令/网络请求、不写本地存储。唯一可能的外部跳转行为是用户点击带 `href` 的冲突项标题链接触发浏览器打开新标签页（`target="_blank"`）。

### 外观

- **`sectionTitle`（`Record<string, string> | ((key: string) => string)`，可选）**：定制章节标题（显示为 `<h3>{sec.title} x{sec.items.length}</h3>`）：
  - 未传：`_.upperCase(key)`（lodash `upperCase`，会把下划线/驼峰拆成空格分隔的大写词，例如 `base_info` → `BASE INFO`；不是直接原样显示 key，类型注释「采用 key 本身」与实现细节有出入）。
  - 函数：直接调用 `props.sectionTitle(key)`。
  - 对象映射：取 `sectionTitle[key] || _.upperCase(key)`，映射缺失或值为空串等 falsy 时回退到 `_.upperCase(key)`。
- **`getItemFieldTitle`（`(key: string, fieldKey: string, item: ConflictItemValue) => string`，可选）**：字段标题计算函数；默认直接返回 `fieldKey`。第三个参数运行时传的是该字段的 `ConflictItemValue`（`{ myValue, taValue }`），不是整条 `ConflictItem`。字段名原键 `field.name` 同时写在该单元格 `<span>` 的 `data-tip` 属性上。
- **`CommonProps` 与 attrs**：`WnConflictView.vue` 显式 `defineOptions({ inheritAttrs: false })`，且根 `<div class="wn-conflict-view">` 不绑定任何动态 class/style；因此 `className`、`style`（仅类型继承未消费）和普通 fallthrough `class`、`onClick` 等都不会透传到根节点。

### 回调

- 可选回调只有上述 `sectionTitle`（函数形式）与 `getItemFieldTitle`；没有处理冲突解决的回调 Props。

### 嵌套

仅提供一个具名插槽 **`footer`**：固定渲染在根节点最底部（`</main>` 或 `.as-empty` 之后），**空态和非空态都会渲染**，适合放宿主自己的「全部用本地 / 全部用远端」等处理按钮。

### 事件

- **无公开组件事件**：`WnConflictView.vue` 没有 `defineEmits`（源码中注释掉的 `WnConflictViewEmitter` 也不生效），不发出 `change`、`select`、`resolve` 等任何事件。
- 同时因 `inheritAttrs: false` 且未 `v-bind="$attrs"`，传入 `onClick` 等监听也不会 fallthrough 转发到根元素。宿主需要在 `footer` 插槽内的自定义按钮上直接绑定自己的 `@click`，并读取外层自己持有的 `value` 数据自行处理。

## 总结

`WnConflictView` 是纯粹的本地/远端双值与差异类型展示器：提供结构完整的 `value` 和可选 `footer` 插槽即可嵌入冲突处理界面；不要期待基线列、内置解决逻辑或组件事件。

## 延伸阅读

- **源码入口**
  - `src/lib/view/conflict/wn-conflict-view-index.ts` —— 注册名、`VIEW` race 与 `install`。
  - `src/lib/view/conflict/wn-conflict-view-types.ts` —— `WnConflictViewProps`（Emitter 类型已注释）。
  - `src/lib/view/conflict/WnConflictView.vue` —— `inheritAttrs: false`、三列展示、`Type` 行与 `footer` 插槽。
  - `src/lib/view/conflict/use-wn-conflict-view-api.ts` —— 章节/字段标题回退与 `DisplayItems`/`isEmpty` 计算。
  - `src/lib/view/conflict/_conflict_view_inner_types.ts` —— 内部章节、冲突项与字段行模型。
- **相关文档**
  - [组件总目录](../../README.md) —— 返回默认组件目录（与本页冲突定义来源一致）。
  - [数据 store 模型](../../../10.concepts/05-data-stores.md) —— 远端快照、本地草稿与冲突产生的上层背景。
