---
title: WnObjPreview 对象内容预览
keywords: [WnObjPreview, 对象内容预览, 组件, VIEW]
status: draft
---

# `WnObjPreview` 对象内容预览

## 介绍

`WnObjPreview` 是只读对象内容预览器（职责，注册 `TiComRace.VIEW`）。与 `WnObjMeta`/`WnObjViewer` 的本质区别是：调用方只传对象元数据 `value`，Preview 自己判断预览类型、自行加载文本、拼接带票内容 URL 并提供下载链接，不提供任何编辑或保存能力。源码目录 `src/lib/view/obj/obj-preview/`，安装后全局标签 `<WnObjPreview>` 可用。

本篇给出已按源码核对的最小使用契约；全量分支样式细节可对照 `src/lib/view/obj/obj-preview/use-obj-preview.ts` 与 `WnObjPreview.vue`，全量核对前保持 `draft`。

## 例子

最小只传 `value`（文件文本预览示例）：

```xml
<WnObjPreview :value="obj" />
```

目录对象示例（不发内容请求，直接显示文件夹路障牌）：

```xml
<WnObjPreview :value="{ id: 'd1', nm: '文档目录', race: 'DIR' }" />
```

```json
{
  "value": { "id": "o1", "nm": "note.md", "race": "FILE", "mime": "text/markdown", "tp": "md", "len": 128 },
  "showTopMenu": true,
  "emptyRoadblock": { "icon": "fas-arrow-left", "text": "i18n:nil-detail" }
}
```

## 控件参数

### 数据

- **`value`（`WnObj`，可选）**：对象元数据，建议包含 `id`、`nm`、`title`、`race`、`mime`、`tp`、`len` 等字段（分支判断和下载文件名依赖这些字段）。无 `value`、或 `value` 缺 `id`/`race` 时走 `none` 分支显示 `emptyRoadblock` 路障牌。

### 行为

本组件无独立行为开关 Prop；预览行为完全由 `value` 的 `race`/`mime`/`len` 按固定优先级推导（见「外观」的预览分支规则）。

### 外观

- **`showTopMenu`（`boolean`，默认 `true`）**：顶部下载菜单开关之一，必须与内部推导的 `_info.showTopMenu` 同时成立才显示。
- **`emptyRoadblock`（`RoadblockProps`，默认 `{ icon: "fas-arrow-left", text: "i18n:nil-detail" }`）**：仅用于 `none` 分支（无 `value` 或缺 `id`/`race`）的路障牌配置。
- **预览分支、缩略/下载与加载规则**（`src/lib/view/obj/obj-preview/use-obj-preview.ts`，分支先后顺序决定结果）：
  1. 无 `race` 或无 `id` → `none`（`src: ""`、`downloadLink: "#"`，显示 `emptyRoadblock` 路障牌，`_info.showTopMenu` 为 `undefined`）。
  2. `race === "DIR"` → `folder`（显示对象图标与名称路障牌，不发内容请求，`_info.showTopMenu` 为 `undefined`）。
  3. 默认基底 `type: "binary"`，`downloadLink` 为带票强制下载 URL（`Walnut.getUrlForObjContent(id, { download: "force", downName, withTicket: true })`）。下载文件名规则：优先 `nm`；若有 `title`，则看 `title` 是否已以 `.${tp}` 结尾，是则直接用 `title`，否则拼成 `${title}.${tp}`。
  4. `!mime` → 保持 `binary`，且 `_info.showTopMenu = false`。
  5. `mime === "text/html"` → `html`（`<iframe>` 加载带票内容 URL，URL 参数 `download: "raw"`）。
  6. `mime === "application/pdf"` → `pdf`（`<iframe>`，`download: "raw"`，且 `_info.showTopMenu = false`）。
  7. JSON MIME（`text/json`、`application/json`、`text/json5`、`application/json5`）→ `json`；`mime === "text/markdown"` → `markdown`。这两类在长度判断**之前**，生成命令 `src = "cat id:${id}"`。
  8. 普通文本与脚本：`len < 100000` 且（`mime` 匹配 `/^text\//` 或 `/^application\/(x-)?javascript|sql/`）→ `text`，`src = "cat id:${id}"`。**长度边界精确为严格小于 `100000`**：`99999` 可读；`len >= 100000` 或未提供 `len`（`undefined < 100000` 为 `false`）时普通文本落入 `binary` 摘要/下载卡。`markdown` 与 `json/json5` 分支不受该长度限制（这是当前源码分支顺序事实）。
  9. `image/*` → `image`（`<img>`）、`audio/*` → `audio`（`<audio controls>`）、`video/*` → `video`（`<video controls>`），均使用带票内容 URL（`download: "raw"`）；其余未命中 `mime` → `binary`，显示名称/`title`/`tp`/`mime`/`len`/`sha1` 摘要表与底部下载链接。
- **文本内容加载方式**：组件 `watch(_info, { immediate: true })` 在 `type` 为 `text|json|markdown` 时执行 `Walnut.exec("cat id:" + id)` 并填充内部 `_text`（`json` 直接显示返回文本不做格式化，`markdown` 经 `renderMarkdown` 渲染 HTML 并用 highlight.js 高亮代码块）；非文本类型清空 `_text`。没有 `content` Prop，内容不能由父层直接注入。
- **顶部菜单精确显示条件**：模板 `v-if="props.showTopMenu && _info.showTopMenu"`，必须**两者同时成立**。`none`、`folder` 的 `_info.showTopMenu` 为 `undefined`，`pdf`、无 `mime`、普通 `binary` 显式为 `false`，因此即使 `showTopMenu` Prop 为 `true` 也不显示顶部下载图标（`binary` 卡片底部仍有下载链接）。内容 URL 带 `withTicket: true`，要求应用已完成 Walnut 会话初始化。

### 回调

本组件无函数类型回调 Props。

### 嵌套

本组件无 Vue `<slot>` 出口，也不接收父层直接传入的 HTML/Vue 内容插槽；所有内容由 `value` 推导加载。

### 事件

**无公开事件**：`WnObjPreview.vue` 没有 `defineEmits`，`src/lib/view/obj/obj-preview/wn-obj-preview-types.ts` 也没有 Emitter 类型。不要给它监听 `@change`、`@show-content` 等事件。

## 请求与保存责任（宿主侧）

宿主只负责传入包含 `id`、`race`、`mime`、`len`、`nm`、`tp` 等元数据的 `value` 对象。文本拉取（`Walnut.exec`）与媒体/iframe URL 拼接（`Walnut.getUrlForObjContent`）都由 Preview 自行发起，宿主无需也不能向它喂文本内容。Preview **永不保存修改**；需要编辑文本时请改用 [WnObjViewer](wn-obj-viewer.md) 的 `content` 块或自建编辑器。

## 总结

`WnObjPreview` 是零事件、零内容入参的只读预览器，只要给足元数据就能按 `race`/`mime`/`len` 自动选路。最容易踩的三个点：`len` 必须存在且 `< 100000` 才走普通 `text`（markdown/json 除外）、顶部菜单要 `showTopMenu` 与分支 `_info.showTopMenu` 双真、`none` 才用 `emptyRoadblock`。

## 延伸阅读

- **源码入口**
  - `src/lib/view/obj/obj-preview/wn-obj-preview-index.ts` —— 组件注册及 `getObjPreviewInfo` 等纯函数再导出。
  - `src/lib/view/obj/obj-preview/wn-obj-preview-types.ts` —— 3 个 Props 与预览分支信息类型。
  - `src/lib/view/obj/obj-preview/WnObjPreview.vue` —— 各预览分支模板、顶部菜单条件与文本 watch 加载。
  - `src/lib/view/obj/obj-preview/use-obj-preview.ts` —— `getObjPreviewInfo` 分支矩阵、下载文件名与 `loadTextPreviewContent`。
- **相关文档**
  - [WnObjViewer](wn-obj-viewer.md) —— 需要编辑内容或自定义块时使用的组合查看器。
  - [WnObjMeta](wn-obj-meta.md) —— 元数据表单组件（Preview 不负责编辑元数据）。
  - [useWnObj](../../../40.features/use-wn-obj.md) —— 宿主侧查询对象元数据与文本内容接口。
  - TiJS 跨库纯文本参考：`tijs/doc/reference/30.components/view/ti-roadblock.md`（空态与目录/不可编辑路障牌组件）。
