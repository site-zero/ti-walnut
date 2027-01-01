---
title: WnObjWall 对象墙贴布局
keywords: [WnObjWall, 对象墙贴布局, 组件, VIEW]
status: draft
---

# `WnObjWall` 对象墙贴布局

## 介绍

`WnObjWall` 是 TiJS `TiWall` 的 Walnut 对象墙贴适配（职责，注册 `TiComRace.VIEW`）：负责把 `WnObj[]` 渲染为带对象缩略图或图标回退的卡片，并把 TiJS 墙贴的选择/打开载荷转换成 Walnut 对象载荷。自身**不带上传逻辑**（上传属于 [WnObjGallery](wn-obj-gallery.md) / [WnObjTable](wn-obj-table.md) 层）。源码目录 `src/lib/view/obj/obj-wall/`，安装后全局标签 `<WnObjWall>` 可用。

`WnObjWallProps = CommonProps & Omit<WallProps, "data" | "wallItem"> & {...}`（`src/lib/view/obj/obj-wall/wn-obj-wall-types.ts`）。本篇给出已按源码核对的最小契约，全量继承 `WallProps` 未逐项验收前保持 `draft`。

## 例子

最小示例（无 `thumb` 字段的对象自动回退为对象字体图标）：

```xml
<WnObjWall :data="objs" :current-id="currentId" :checked-ids="checkedIds" @select="onSelect" @open="onOpen" />
```

```json
{
  "data": [
    { "id": "o1", "nm": "note.txt", "race": "FILE" },
    { "id": "o2", "nm": "pic.png", "title": "封面", "race": "FILE", "thumb": "thumb-o2" }
  ],
  "layoutHint": "<120>",
  "canSelect": true,
  "showChecker": true,
  "multi": true
}
```

## 控件参数

### 数据

- **`data`（`WnObj[]`，可选）**：墙贴数据源（`WnObjWallProps` 唯一新增的核心数据 Prop），由宿主传入，组件不查询。
- **`currentId`、`checkedIds` 等受控选择 Props**：继承自 `WallProps`（`data` 与 `wallItem` 被 Omit，`wallItem` 由组件内部强制指定）。CommonProps 的 `className`/`style` 会经 `WallConfig`（`_.omit(props, "data")`）展开传给 `TiWall`。

### 行为

`withDefaults` 默认值为（`WnObjWall.vue`）：`canSelect: true`、`showChecker: true`、`multi: true`、`layoutHint: "<120>"`、`thumbFontSize: "m"`。

- **默认交互为多选 + 显示勾选框 + 选择开启**，不需要多选/勾选框时请显式传 `:multi="false"` 或 `:show-checker="false"`。
- `wallItem` 被组件强制覆盖为内部 `api.getWallItem`（类型也已 Omit），外部传入 `wallItem` 不生效。

### 外观

继承 `WallProps` 的布局 Props（如 `layoutHint`）加上本组件声明的预览样式 Props（`src/lib/view/obj/obj-wall/wn-obj-wall-types.ts`）：`layoutHint`、`preview`、`previewFontSize`、`previewImageWrapperPadding`、`previewImageRadius`、`previewImageObjFit`、`previewFontStyle`、`previewImageWrapperStyle`、`previewImageEleStyle`、`thumbAspect`。

`getWallItem` 卡片生成规则（`src/lib/view/obj/obj-wall/use-obj-wall-api.ts`）：

- 返回 `comType: "TiThumb"`，`comConf.text` 为 `item.title || item.nm`；`preview` 基础默认为 `{ height: "120px", style: {} }` 再与 `props.preview` 合并。
- **有 `item.thumb` 且 `item.id`**：用带票内容 URL `Walnut.getUrlForObjContent(item.id, { withTicket: true, download: "auto" })` 作为缩略图 `src`（缩略图需要有效对象 `id` 与登录票据）。样式叠加分两条独立规则：
  1. **外层 wrapper 样式**：默认 `padding`（`toAspectGap(props.previewImageWrapperPadding ?? "m")`）只在 `!preview.style?.padding` 时写入，随后无条件执行 `_.assign(preview.style, props.previewImageWrapperStyle)`——所以 **`previewImageWrapperStyle` 会覆盖 `preview.style` 中的同名样式字段**（两者同时传时 `previewImageWrapperStyle` 优先）。
  2. **图片元素 `imgStyle` 样式**：默认圆角（`props.previewImageRadius ?? "m"`）与 `objectFit`（`props.previewImageObjFit ?? "cover"`）只在 `!preview.imgStyle`（调用方未传 `preview.imgStyle`）时才生成并与 `previewImageEleStyle` 合并；若调用方传了 `preview.imgStyle`，则直接沿用其 `imgStyle`，不再叠加默认圆角/`objectFit` 或 `previewImageEleStyle`。
- **无 `thumb` 或无 `id` 时回退图标**：取 `getWnObjIcon(item)` 经 `Icons.toIconObj` 转为具体 `IconObj` 写入 `preview.src`（由 `TiImage` 兼容渲染字体/emoji/内联 SVG/图片四类图标），`style.fontSize` 取 `toAspectIconSize(props.previewFontSize ?? "m")` 并叠加 `previewFontStyle`。
- **注意 `thumbFontSize` 名不副实**：`withDefaults` 中虽有 `thumbFontSize: "m"`，但 `getWallItem` 并未读取它；控制无缩略图时图标回退字号的真实 Prop 是 **`previewFontSize`**（默认回退 `"m"`）。

### 回调

本组件无新增函数类型回调 Props（`WallProps` 中的 `wallItem` 已被 Omit 并由内部接管；其余继承函数配置以 TiJS Wall 文档为准，但宿主不通过它替换对象卡片生成器）。跨库 `CommonProps` 参考 `tijs/doc/reference/10.concepts/02-common-props.md`。

### 嵌套

本组件不提供直接 Vue `<slot>` 出口；卡片内部结构由 `TiThumb` 与内部 `getWallItem` 决定。

### 事件

- **`select`（`WnObjWallSelectEmitInfo`）**：字段含 `currentId?: string | null`、`checkedIds: string[]`、`current?: WnObj`、`checked: WnObj[]`、`index: number`、`oldCurrentId?: string | null`、`oldCheckedIds?: Map<string, boolean>`。其中 `current`/`checked` 已由内部 `toWnObj`/`toWnObjs` 转成 `WnObj`；宿主在回调里更新受控 `currentId`/`checkedIds` 即可维持选中态。
- **`open`（`{ id: string, index: number, obj: WnObj }`）**：双击/打开墙贴项时发出，`obj` 为该项原始数据（`rawData`）。
- 无其他 Walnut 自定义事件（**没有 `change`、没有 `upload:done`**）。

## 请求与保存责任（宿主侧）

`WnObjWall` 自身**不查询、不上传、不保存**：`data` 由宿主提供，选中状态在 `select` 回调里由宿主回写，`open` 后的预览或下钻也由宿主处理。若需要上传、批量操作工具栏或表格/墙贴切换，请使用 [WnObjGallery](wn-obj-gallery.md) 或外层自建工具栏配合 `useWnObj`。

## 总结

`WnObjWall` 适合快速把 `WnObj[]` 画成带缩略图/图标的墙贴，并把选择/打开载荷直接转成 `WnObj`。关键默认值是“多选 + 勾选框开启”，缩略图样式优先级记住“`previewImageWrapperStyle` 覆盖 `preview.style`、`preview.imgStyle` 存在时不叠加 `previewImageEleStyle`”，图标字号用 `previewFontSize` 而非 `thumbFontSize`。

## 延伸阅读

- **源码入口**
  - `src/lib/view/obj/obj-wall/wn-obj-wall-index.ts` —— 组件注册与全局安装。
  - `src/lib/view/obj/obj-wall/wn-obj-wall-types.ts` —— `WnObjWallProps`、`WnObjWallSelectEmitInfo` 等类型定义。
  - `src/lib/view/obj/obj-wall/WnObjWall.vue` —— 默认 Props、`WallConfig` 与 `getWallItem` 覆盖。
  - `src/lib/view/obj/obj-wall/use-obj-wall-api.ts` —— 缩略图/图标卡片生成规则与 `select`/`open` 载荷转换。
- **相关文档**
  - [WnObjGallery](wn-obj-gallery.md) —— 需要 `wall`/`table` 切换与上传入口时使用的上层容器。
  - [WnObjTable](wn-obj-table.md) —— 表格形态与上传入口组件。
  - TiJS 跨库纯文本参考：`tijs/doc/reference/30.components/view/ti-wall.md`（继承的 `WallProps` 与内部 `TiThumb` 卡片配置）。
