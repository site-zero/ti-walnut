---
title: WnObjTable Walnut 对象表格
keywords: [WnObjTable, Walnut 对象表格, 组件, VIEW]
status: draft
---

# `WnObjTable` Walnut 对象表格

## 介绍

`WnObjTable` 是 TiJS `TiTable` 的 Walnut 对象薄适配（职责，注册 `TiComRace.VIEW`）：默认注入 `obj.*` 标准对象列、透传常用选择/外观 Props、实际转发表格交互事件，并内置拖放上传、Bus 选文件上传与剪贴板截图上传。它是展示与上传入口组件，不是自查询/自保存的列表 store。源码目录 `src/lib/view/obj/obj-table/`，安装后全局标签 `<WnObjTable>` 可用。

`WnObjTableProps` 是纯对象类型（`src/lib/view/obj/obj-table/wn-obj-table-types.ts`），**不继承 `CommonProps`**。本篇给出已按源码核对的最小使用契约；继承自 `TiTable` 的内部行为细节可参看 TiJS 文档，全量核对前保持 `draft`。

## 例子

最小只传 `data`（使用默认列前须先初始化标准列）：

```xml
<WnObjTable :data="objs" :current-id="currentId" :checked-ids="checkedIds" @select="onSelect" @open="onOpen" @cell-change="onCellChange" />
```

开启拖放上传与截图上传示例（`screenshotName` 必须设置才会启用剪贴板截图读取）：

```xml
<WnObjTable :data="objs" :upload="{ target: '~/inbox', mode: 'a' }" screenshot-name="screenshot-${now}" @upload:done="onUploaded" />
```

```json
{
  "data": [
    { "id": "o1", "nm": "a.txt", "race": "FILE", "tp": "txt", "mime": "text/plain", "len": 3 }
  ],
  "multi": true
}
```

## 控件参数

全部 14 个 Props 均可选（`src/lib/view/obj/obj-table/wn-obj-table-types.ts`）。

### 数据

- **`data`（`WnObj[]`，默认 `[]`）**：表格数据源，由宿主提供；对象元素建议带 `id`、`nm`、`race`、`tp`、`mime`、`len` 等字段。
- **`currentId`（`string`，可选）、`checkedIds`（`string[]`，可选）**：受控选中 ID 与勾选 ID 列表，透传给 `TiTable`；宿主需在 `select` 中回写。
- **`keepColumns`（`KeepInfo`，可选）**：透传给 `TiTable` 的列配置持久化对象。

### 行为

- **`columns`（`ColumnRefer[]`，默认 `() => getObjTableColumns()`）**：可整体覆盖默认列。默认返回 **17 个**列引用（`src/lib/view/obj/obj-table/use-obj-table-columns.ts` 顺序）：
  - `'obj.nm-title-icon::320'`、`'~obj.nm::320'`、`'~obj.title::320'`、`'~obj.d0::50'`、`'~obj.d1::50'`、`'~obj.id::80'`、`'~obj.race::50'`、`'obj.tp::50'`、`'~obj.mime::80'`、`'obj.len::80'`、`'~obj.sha1::150'`、`'~obj.c::50'`、`'~obj.m::50'`、`'~obj.g::50'`、`'~obj.md::50'`、`'obj.ct::120'`、`'~obj.lm::120'`（源码中注释掉的 `'obj.pid'` 未启用，不计入；`~` 前缀显隐语义以 TiJS `TiTable` 文档为准）。
  - 使用默认列前应用入口必须调用 TiJS `init_ti_std_columns()`，否则报 `Fail to found column`。
- **`multi`（`boolean`，可选）、`fuse`（`string | boolean`，可选）**：透传给 `TiTable` 的多选/模糊匹配相关配置。
- **`upload`（`WnUploadFileOptions`，可选）**：存在时把组件根元素作为拖放上传目标；上传需要 `upload.target`。
- **`screenshotName`（`string | WnUploadFileNameRender`，可选）**：设置后才启用剪贴板图片读取（`if (!screenshotName) return`），格式示例为 `screenshot-${now}`，命名规则可参考 [use-upload-name](../../../40.features/use-upload-name.md)。注意它在 `WnObjTable.vue` 中以**初始值**（非 getter）传给 `useObjDropToUpload`，运行中动态修改该 Prop 不会更新内部闭包，建议初始化后保持稳定。
- **`busUploadKey`（`string`，可选）、`busScreenshotKey`（`string`，可选）**：分别指定触发文件上传与触发截图上传的全局 Bus 消息键，依赖父级 `BUS_KEY` 总线注入（未注入时 Bus 监听不生效）。两个 key 建议在挂载后保持稳定。

### 外观

- **`head`（`TextFragment`，可选）、`tail`（`TextFragment`，可选）**：传给 `TiTable` 的首尾内容 Props（**不是本组件的插槽**）。
- **`emptyRoadblock`（`RoadblockProps`，可选）**：透传给 `TiTable` 的空态路障牌配置。
- **根样式**：不继承 `CommonProps`，根元素 class 固定为 `wn-obj-table fit-parent` 加内部上传状态类（如拖入态），不合并外部 `className`/`style` Props。

### 回调

本组件无顶层函数类型回调 Props（上传文件名渲染函数类型 `WnUploadFileNameRender` 通过 `screenshotName` 字符串或函数配置项传入）。

### 嵌套

本组件未提供 Vue `<slot>` 插槽转发；首尾内容请用 `head`/`tail` Props，更复杂的单元格渲染请用 `WnObjGallery` 或 TiJS `TiTable` 自行封装。

### 事件

模板实际只转发 **5 个**事件：

- **`select`（TiJS `TableSelectEmitInfo`）**：行选择事件，宿主据此回写 `currentId`/`checkedIds`。
- **`open`（TiJS `TableRowData`）**：行打开事件，原始对象在 `payload.rawData`。
- **`cell-change`（TiJS `TableCellChanged`）**：单元格编辑变更事件；组件**不修改 `props.data` 也不调保存接口**。
- **`cell-open`（TiJS `TableEventPayload`）**：单元格打开事件（`src/lib/view/obj/obj-table/WnObjTable.vue` 已监听转发）。
- **`upload:done`（`WnObj[]`）**：上传队列结束汇总的新上传对象数组（`useObjDropToUpload` 回调发出）。

**声明但未转发清单**：`WnObjTableEmitter = TableEmitter & { upload:done }` 继承自 `TableEmitter` 的 **`row-change`**（`TableRowChanagePayload`）虽在 TS 类型联合中，但模板没有 `@row-change` 监听转发，外层监听 `@row-change` 不会触发，请勿依赖。

## 请求与保存责任（宿主侧）

- `data` 完全由宿主查询/提供，组件自身不发列表查询。
- `cell-change` 仅向外发事件，单元格编辑后的本地数据更新与服务端保存由宿主负责；推荐用 [标准对象列表 store](../../../50.stores/std-list.md) 管 `data` 与 `saveChange`/`saveMeta`（见 [标准对象列表 store](../../../50.stores/std-list.md)），或用 [useWnObj](../../../40.features/use-wn-obj.md) 显式更新。
- 上传文件本身由组件内 `useObjDropToUpload` 调 `Walnut.uploadFile` 完成，上传后发 `upload:done` 但**不自动刷新 `data`**，宿主必须在 `upload:done` 中重新查询列表。

## 总结

`WnObjTable` 是带 17 个默认 `obj.*` 列与三种上传入口（拖放、Bus、剪贴板截图）的受控 `TiTable` 适配。记住：默认列需 `init_ti_std_columns()`、`row-change` 未转发、`cell-change` 与 `upload:done` 后的数据更新和持久化全归宿主。

## 延伸阅读

- **源码入口**
  - `src/lib/view/obj/obj-table/wn-obj-table-index.ts` —— 组件注册与全局安装。
  - `src/lib/view/obj/obj-table/wn-obj-table-types.ts` —— 14 个 Props 与 `WnObjTableEmitter` 类型。
  - `src/lib/view/obj/obj-table/WnObjTable.vue` —— `TiTable` 透传绑定、5 个实际转发事件与上传接线。
  - `src/lib/view/obj/obj-table/use-obj-table-columns.ts` —— 17 个默认 `obj.*` 列引用定义。
  - `src/lib/view/obj/obj-table/use-obj-drop-to-upload.ts` —— 拖放、Bus 与剪贴板截图上传及 `upload:done` 汇总实现。
- **相关文档**
  - [WnObjGallery](wn-obj-gallery.md) —— 在 wall/table 间切换并消费 Table `open`/`select` 的容器。
  - [标准对象列表 store](../../../50.stores/std-list.md) —— 推荐承载 `data`、单元格变更与保存动作的 store。
  - [useWnObj](../../../40.features/use-wn-obj.md) —— 宿主侧对象查询与元数据更新。
  - [use-upload-name](../../../40.features/use-upload-name.md) —— 上传文件名/模板相关工具说明。
  - TiJS 跨库纯文本参考：`tijs/doc/reference/30.components/view/ti-table.md`（`TableEmitter`、`ColumnRefer` 与 `~` 列前缀规则）。
