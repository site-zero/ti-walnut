---
title: WnObjMeta 对象元数据表单
keywords: [WnObjMeta, 对象元数据表单, 组件, VIEW]
status: draft
---

# `WnObjMeta` 对象元数据表单

## 介绍

`WnObjMeta` 是受控对象元数据表单（职责），是 `TiForm` 的薄封装（注册 `race: VIEW`）：负责展示对象字段并发出字段变更事件，本身**不读取远端对象、不自动保存到 Walnut**。它是 [WnObjViewer](wn-obj-viewer.md) 内置 `meta` 块的实现，也可单独使用。源码目录 `src/lib/view/obj/obj-meta/`，安装后全局标签 `<WnObjMeta>` 可用。

本篇给出已按源码核对的最小使用契约；`TiForm` 表单全量配置不在此复制，全量核对前保持 `draft`。

## 例子

最小示例（**需应用入口先调用 `init_ti_std_fields()`**，见下文默认字段规则）：

```xml
<WnObjMeta :value="obj" @change="onChange" />
```

`ts` 本地草稿合并示例：

```ts
import { ref } from "vue";
import type { Vars } from "@site0/tijs";

const obj = ref<Vars>({ id: "o1", nm: "a.txt", race: "FILE", title: "标题", mime: "text/plain" });

function onChange(delta: Vars) {
  // 默认 diff 增量只含改动字段；合并到本地受控草稿供表单回显
  Object.assign(obj.value, delta);
}
```

纯 JSON 配置片段（用于 `comConf` 场景）：

```json
{
  "emptyRoadblock": { "icon": "fas-arrow-left", "text": "i18n:nil-detail" },
  "formConf": { "changeMode": "all", "maxFieldNameWidth": 80 }
}
```

## 控件参数

### 数据

- **`value`（`Vars`，可选）**：受控表单初始/当前数据对象。组件不内部克隆维护持久态，外层在 `@change` 中合并增量并回写可保证受控回显。
- **`fields`（`FieldRefer[]`，可选）**：整体替换默认字段数组（不是与默认数组合并）。
- **`emptyRoadblock`（`RoadblockProps`，默认 `{ icon: "fas-arrow-left", text: "i18n:nil-detail" }`）**：传给 `TiForm` 的空态路障牌配置。

### 行为

- **`formConf`（`Omit<FormProps, "fields">`，可选）**：传给 `TiForm` 的表单配置。`FormConfig` 默认项为 `className: "cover-parent"`、`emptyRoadblock`、`maxFieldNameWidth: 80`、`layoutHint: "<300>"`、`bodyPartGap: "m"`，然后用 `props.formConf` 经 `_.assign` **浅合并**覆盖同名字段。
- **默认 `changeMode: "diff"`**：来自 `TiForm` 默认（`TiForm.vue`）。`diff` 返回本次变更字段的增量对象；若设置 `formConf: { changeMode: "all" }`，`change` 载荷变为合并后的完整数据对象。
- 因为 `formConf` 类型是 `Omit<FormProps, "fields">`，不要在 `formConf` 里塞 `fields`（TS 不允许），字段列表请传顶层 `fields` Prop。

### 外观

默认 `fields` 数组按源码顺序为（`WnObjMeta.vue`）：

```text
"###=/#wn-obj-meta-fgt-general",
"obj.nm",
"obj.title",
"obj.race",
["###=/#wn-obj-meta-fgt-file", { "visible": { "race": "FILE" } }],
"obj.tp", "obj.mime", "obj.len", "obj.sha1",
"###=/#wn-obj-meta-fgt-timestamp",
"obj.ct", "obj.lm", "obj.expi",
"###=/#wn-obj-meta-fgt-permission",
"obj.id", "obj.d0", "obj.d1", "obj.c", "obj.m", "obj.g", "obj.md"
```

其中 `"###=/#..."` 是 TiJS 表单分组标题引用，文件分组项带 `visible: { race: "FILE" }` 显隐条件（仅文件对象显示文件分组）。这些 `obj.*` 字段引用依赖 TiJS 标准字段注册：若不传自定义 `fields` 且应用入口未调用 `init_ti_std_fields()`，`useObjFields` 会抛 `Fail to found field [...]`。`obj.*` 字段定义说明见 [对象模型](../../../10.concepts/04-obj-model.md)。

`WnObjMetaProps` 不继承 `CommonProps`（无 `className`/`style` 顶层 Props；根容器类名由 `formConf.className` 默认 `"cover-parent"` 提供）。

### 回调

本组件无顶层函数类型回调 Props（`formConf` 内的表单回调配置属于 TiJS `TiForm` 自身契约，见 `tijs/doc/reference/30.components/shelf/ti-form.md`）。

### 嵌套

模板未转发 Vue `<slot>` 出口；表单布局完全由 `fields` 与 `formConf` 驱动。

### 事件

- **`change`（`Vars`）**：唯一事件，`WnObjMeta.vue` 原样转发 `TiForm` 的 `change` 事件。默认 `diff` 模式下载荷只含改动字段、**通常不含 `id`**（除非用户改的就是 `id` 字段）。
- 无其他事件；不会自动发保存完成或校验通过事件。

## 请求与保存责任（宿主侧）

`WnObjMeta` 不发请求、不调用 `useWnObj.update`。宿主必须完成三步：

1. 传入 `value`，并在 `@change` 中把增量合并到本地草稿（如上例 `Object.assign`），让受控输入回显新值。
2. 显式保存时补 `id`：例如 `await useWnObj().update({ id: obj.value.id, ...delta })`（`src/lib/_features/use-wn-obj.ts` 要求 `meta.id`，缺失会抛字符串错误；`update` 内部剔除内置键后提交 JSON 增量）；或者使用 [标准对象 Meta store](../../../50.stores/std-meta.md) 的 `updateMeta(delta)` 加 `saveMeta()`（store 内部会自动把 `diff.id` 补为 `MetaId`）。
3. 保存完成后是否用返回的新对象刷新 `value` 由宿主决定（`useWnObj.update` 返回 `Promise<WnObj | undefined>`）。

## 总结

`WnObjMeta` 是“受控 value + 默认 `obj.*` 分组表单 + `diff` 增量 change”的纯表单。用它的关键三点：入口先 `init_ti_std_fields()`、本地及时合并 `change` 增量、保存时自己补 `id` 并调 `useWnObj.update` 或 `useStdMetaStore`。

## 延伸阅读

- **源码入口**
  - `src/lib/view/obj/obj-meta/wn-obj-meta-index.ts` —— 组件注册（`race: VIEW`）。
  - `src/lib/view/obj/obj-meta/wn-obj-meta-types.ts` —— 4 个可选 Props 类型定义。
  - `src/lib/view/obj/obj-meta/WnObjMeta.vue` —— 默认字段数组、`FormConfig` 浅合并与 `change` 转发。
- **相关文档**
  - [WnObjViewer](wn-obj-viewer.md) —— 把 `WnObjMeta` 作为内置 `meta` 块组合的查看器。
  - [useWnObj](../../../40.features/use-wn-obj.md) —— `update(meta)` 显式保存对象元数据。
  - [标准对象 Meta store](../../../50.stores/std-meta.md) —— 提供自动补 `id` 的 `updateMeta`/`saveMeta`。
  - [对象模型](../../../10.concepts/04-obj-model.md) —— `obj.*` 元数据字段含义。
  - TiJS 跨库纯文本参考：`tijs/doc/reference/30.components/shelf/ti-form.md`（`changeMode` 与 `FormProps`）。
