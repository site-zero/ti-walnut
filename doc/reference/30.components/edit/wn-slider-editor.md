---
title: WnSliderEditor 幻灯片编辑器
keywords: [WnSliderEditor, 幻灯片编辑器, slider, upload, valueType, TILE]
status: draft
---

# `WnSliderEditor` 幻灯片编辑器

## 介绍

`WnSliderEditor` 用一句话概括：编辑一个 `WnSlider` 轮播数据结构（媒体列表 `medias` 与 `interval`、`autoGroup` 等顶层字段），通过文件选择或拖拽上传新媒体并追加到列表，再把结果以对象或 JSON/JSON5 字符串通过 `change` 交给宿主。源码位于 `src/lib/edit/`，注册 `TiComRace` 为 `TILE`（目录与 race 不同，属预期现状；中文注册文案 `com-name` 为「轮播图编辑」，本篇沿用既有文档名「幻灯片编辑器」）。

本篇已核对最小使用契约与关键 `change` 规则；删除、移动等按钮存在已实测的源码边界，正文如实写明，故继续保持 `draft`。

## 例子

### 最小 JSON 配置

`upload` 在 TS 类型与运行使用中都是必填入口，其内层 `target: string` 也必填。`WnSlider` 在 TS 类型里要求 `interval: number`：

```json
{
  "upload": { "target": "~/slides-media" },
  "value": { "interval": 0, "medias": [] },
  "valueType": "json"
}
```

注意：`value` 的输入类型（JSON5 字符串或对象）与 `valueType` 决定的 `change` 输出格式相互独立。上面例子输入传对象、输出收 JSON 字符串；组件不会自行把 `change` 写回父层的 `value`。

### Vue 最小可运行例子

```xml
<script setup lang="ts">
  import { ref } from "vue";
  import { WnSliderEditor } from "@site0/ti-walnut";
  import type { WnSlider, WnSliderEditorProps } from "@site0/ti-walnut";

  const value = ref<string>('{"interval":0,"medias":[]}');
  const upload: WnSliderEditorProps["upload"] = { target: "~/slides-media" };

  function onChange(next: string | WnSlider) {
    if (typeof next === "string") value.value = next;
  }
</script>

<template>
  <WnSliderEditor :value="value" :upload="upload" value-type="json" @change="onChange" />
</template>
```

## 控件参数

### 数据

- **`upload`（`WnUploadFileOptions`）**：**必填**。其内层 `target: string` 必填（上传目标目录）。运行时若缺 `upload` 或缺 `upload.target`，上传队列启动时会 `console.error("No upload options")` 并直接返回；组件挂载和 `upload` 引用变化时还会以 `upload` 重建拖拽上传绑定。
- **`value`（`string | WnSlider`，可选）**：输入值，默认 `undefined`。空值（如 `undefined`、空串、空对象 `{}`）经 `_.isEmpty` 判空后得到空骨架 `{}`；非空字符串用 `JSON5.parse` 解析（支持 JSON5 单引号/非引号键，非法字符串会在计算属性中抛解析异常）；非字符串直接作为 `WnSlider` 使用。运行时组件直接把 `SliderData` 计算结果作为数据源，**不保存内部副本**，父层不更新 `value` 时视图不会推进到刚发出的新值。
- **`valueType`（`'obj' | 'json' | 'json5'`，可选）**：只控制 `notifyChange` 发出的载荷类型，运行时默认 `undefined`：
  - `'json'`：`JSON.stringify(data)`；`'json5'`：`JSON5.stringify(data)`。
  - `'obj'` 或 `undefined`（以及任何非 `'json'/'json5'` 值）：发出深拷贝合并后的普通对象。
- **`formatJsonIndent`（`number`，可选）**：运行时默认**不是**类型注释写的 `2`。源码判断为 `(props.formatJsonIndent ?? 0) > 0`：省略或传 `0`（含负数）时紧凑序列化不换行；只有大于 `0` 时才把该数字传给 `JSON.stringify` / `JSON5.stringify` 作为缩进。类型注释中的 `valueType=='str'` 也是旧注释，实际判断键是 `'json'/'json5'`。
- **`meta`（`Vars`，可选）**：仅读 `meta.id` 做两件事：决定媒体编辑表单里的 `oid`（媒体对象）字段是否禁用（`props.meta?.id ? false : true`，无 `meta.id` 时禁用），以及生成本地保持键名（见「副作用归属」）。组件**不会**读写或保存 `meta` 指向的主页 JSON 文件本身。
- 数据结构要点：`WnSlider` 要求 `interval: number`（秒，`0` 表示不自动轮播），可选 `medias`、`autoGroup`；`WnSliderMedia` 要求 `id: string`（媒体条目 ID），可选 `oid`（Walnut 对象 ID）、`title`、`mime`、`group`、`href`。

### 行为

- **表单改动**：底部表单改 `autoGroup` / `interval` 调 `updateSliderData`，媒体表单改字段调 `updateCurrentMedia`，两者都克隆当前 `SliderData` 后合并 delta 并调用 `notifyChange`。
- **改媒体 `oid` 的额外远端读取**：`updateCurrentMedia` 中若 `delta.oid` 为真，会先 `await Walnut.exec("o 'id:" + delta.oid + "' @name @json -cqn", { as: "json" })` 查询对象信息，把返回的 `title`（回退 `name`/`nm`/`id`）和 `mime`（无则 `null`）写入 delta，再发出一次合并后的 `change`。只有已存在 `CurrentMedia`（按 `item.id == selection.currentId` 找到当前条目）时才执行更新与 `change`。
- **上传后追加媒体**：拖拽或点上传按钮选中的文件通过 `useObjDropToUpload` 调 `Walnut.uploadFile` 上传（`uploadName` 被文件名覆盖，`progress` 回调被内部进度跟踪改写，故自定义 `upload.progress` 不会按原样保留）。一批上传全部结束后，把成功项的 `newObj` 交给 `appendMedia`：为空则不动作；非空则给每个对象生成随机短 `id`、写入 `oid: obj.id`、`title: obj.title || obj.name || obj.nm || obj.id`、`mime: obj.mime` 追加到 `medias`，随后发一次 `change`。
- **副作用归属**：
  - 上传走 `Walnut.uploadFile` 并弹 TiJS 上传失败提示（`AlertError("Fail To Upload", ...)`，由上传 helper 捕获），改 `oid` 时额外发一次只读 `o` 命令；组件本身不写 `meta` 主页 JSON、不发保存命令。
  - 根元素上绑定拖拽投放监听（`useDropping`），挂载时与 `props.upload` 引用变化时调用 `reset()`。
  - 本地存储保持：当 `meta.id` 存在时，选择态通过 `useKeep({ keepMode: "local" })` 以键 `WnSliderEditor-<meta.id>-Selection` 读写 `localStorage`，布局尺寸键为 `WnSliderEditor-<meta.id>-MainLayouSizes`（源码拼写 `MainLayouSizes`）；无 `meta.id` 时这些键为空，`useKeep` 不读写存储。
  - hook 初始化、字段 `change` 与当前媒体更新处存在源码自带的 `console.log` 调试输出。

### 外观

- 根节点固定类 `wn-slider-editor fit-parent`，拖拽进入或存在上传中文件时追加 `drag-enter`；上传中缩略图浮层在 `.uploading-box` 下展示 `TiThumb` 进度。
- `className` / `style` 类型继承自 `CommonProps`，但根节点只绑 `:class="TopClass"`（`drag-enter`），未绑定 `className`/`style`，因此这两个类型继承字段当前未接线。

### 回调

无独立函数回调 Props（`upload` 内的 `progress` 会被上传 helper 覆盖，不能作为宿主进度回调依赖）。

### 嵌套

本组件无插槽；内部布局固定为 `actions`（操作条）、`list`（媒体列表 `TiList`）、`media`（当前媒体表单 `TiForm`）和 `form`（全局 `interval`/`autoGroup` 表单）四个区域。媒体表单内的 `oid` 字段内部使用 `comType: "WnObjUploadTile"` 上传贴片（`valueType: "id"`），其自身契约只链接到 [WnObjUploadTile](../input/wn-obj-upload-tile.md) 专页，不在此复制。

### 事件

- **`change`（`string | WnSlider`）**：唯一由本组件发出的公开事件。载荷按 `valueType` 转换；每次 `notifyChange` 前都与当前 `SliderData` 做 `_.isEqual` 深比较，**完全相等时不发出**。一次批量上传追加成功后发 1 次 `change`。
- **已知 legacy 缺口（不要当成已支持能力）**：
  - 内置「删除勾选」按钮调用的 `removeCheckedMedias()` 只过滤了局部克隆 `data.medias`，**末尾没有调用 `notifyChange`**，因此点击删除当前既不发出 `change`，也不把新列表交给父层（测试 C09 已锁定现状）。
  - `moveCheckedTo` 虽会调 `notifyChange`，但内部勾选 ID 与列表项 `id`/`oid` 的取值口径在源码中并不一致（选择器 `getId` 用 `item.oid`，列表 `getId` 用 `item.id`，移动匹配又写 `checkedIds.has(it.id)`），依赖上下移动前请自行按实际数据实测验证。
  - 本组件不发 `update:modelValue`、`update:value`、`upload`、`select` 等其他事件。

## 总结

最小安全用法是：必传带 `target` 的 `upload`，给可控 `value` 和 `valueType`，在 `@change` 中把新值写回自己的状态，再由宿主决定是否保存到 Walnut 对象内容。不要把删除按钮当作已可靠触发 `change` 的功能（当前未接 `notifyChange`）。

## 延伸阅读

- **源码入口**
  - `src/lib/edit/slider-editor/wn-slider-editor-index.ts` —— 注册名、`TILE` race 与导出。
  - `src/lib/edit/slider-editor/wn-slider-editor-types.ts` —— `WnSlider`、`WnSliderMedia`、Props 与 Emitter 类型。
  - `src/lib/edit/slider-editor/WnSliderEditor.vue` —— 拖拽上传回调、布局与表单装配。
  - `src/lib/edit/slider-editor/use-wn-slider-editor-api.ts` —— 输入解析、`notifyChange` 序列化、追加与未发事件的删除逻辑。
  - `src/lib/view/obj/obj-table/use-obj-drop-to-upload.ts` —— 拖拽/选文件上传与批次完成回调实现。
- **相关文档**
  - [组件总目录](../README.md) —— 默认组件目录入口。
  - [WnObjUploadTile](../input/wn-obj-upload-tile.md) —— 媒体编辑表单内嵌的上传单贴片组件专页（本页只链接不改写其契约）。
  - [useWnObjUploader](../../40.features/use-wn-obj-uploader.md) —— 单对象上传/删除机制主定义页；上传三组件与 hook 规则以该体系专页为准。
  - [WnLazyProxy](../shelf/wn-lazzy-proxy.md) —— 相邻 shelf 容器专页：需要按条件延迟挂载编辑器时可查阅（正文归其专页主责）。
