---
title: WnObjGallery 对象列表的可切换展示形态
keywords: [WnObjGallery, 对象列表的可切换展示形态, 组件, VIEW]
status: draft
---

# `WnObjGallery` 对象列表的可切换展示形态

## 介绍

`WnObjGallery` 是在 `wall`（墙贴）与 `table`（表格）两种形态间切换的受控展示容器（职责），并自带拖放上传、Bus 触发选文件上传与底部上传进度缩略图区。适合已有 `WnObj[]` 数据、希望切换展示形态或要一个带上传入口的对象面板的场景；只要纯墙贴/纯表格可直接用 `WnObjWall`/`WnObjTable`，需要完整分页/保存闭环则配标准 store 或自建容器。注册 `race` 为 `VIEW`，源码目录 `src/lib/view/obj/obj-gallery/`，安装后全局标签 `<WnObjGallery>` 可用。

本篇给出已按源码核对的最小使用契约；继承的 Wall/Table 全量 Props 未逐篇全量验收，保持 `draft`。

## 例子

`wall` 与 `table` 两种模式的最小数据示例：

```xml
<WnObjGallery :data="objs" mode="wall" :current-id="currentId" :checked-ids="checkedIds" @select="onSelect" @open="onOpen" />
<WnObjGallery :data="objs" mode="table" @select="onSelect" @open="onOpen" @upload:done="onUploaded" :upload="uploadConf" />
```

```json
{
  "data": [
    { "id": "o1", "nm": "note.txt", "race": "FILE", "mime": "text/plain", "tp": "txt", "len": 5 }
  ],
  "mode": "wall",
  "upload": { "target": "~/docs", "mode": "a" }
}
```

注意：`table` 模式使用默认列前，应用入口必须先调用 TiJS `init_ti_std_columns()`，否则会抛 `Fail to found column`。上传时 `upload.target` 必填，缺失时内部只 `console.error("No upload options")` 并返回。

## 控件参数

### 数据

- **`data`（`WnObj[]`，可选）**：要展示的对象数组，组件不查询、不维护数据副本。
- **`currentId`（`string`，可选）与 `checkedIds`（`string[]`，可选）**：受控选中状态，直接透传给内部 Table/Wall；`@select` 后宿主必须回写这两个 Prop，否则高亮/勾选状态不会按预期更新。

### 行为

- **`mode`（`GalleryMode`，默认 `"wall"`）**：`withDefaults` 只设置了 `mode: "wall"`。非 `"table"`/`"wall"` 时渲染 `TiRoadblock` 显示 `Unsupport gallery mode [...]`。
- **`upload`（`WnUploadFileOptions`，可选）**：上传配置（含 `target`、`mode` 等）；非空时挂到 Gallery 根元素的拖放目标，并通过 `uploadOptions: () => props.upload` 在上传执行时动态读取目标路径。
- **`busUploadKey`（`string`，可选）**：指定全局 Bus 消息键，经父级 `inject(BUS_KEY)` 监听消息触发内部 `chooseFiles()` 选文件上传；未注入 `BUS_KEY` 总线时静默不绑定。两个上传相关配置都不改变受控数据本身。

### 外观

- **`wall`（子配置对象，可选）、`table`（子配置对象，可选）**：分别 `v-bind` 给内部 `WnObjWall` 与 `WnObjTable`；但 `data`、`currentId`、`checkedIds`、`emptyRoadblock` 等公共受控 Props 在其后绑定，会覆盖子配置里的同名项。
- **`table` 声明类型与运行时偏差（W04-Q01）**：`src/lib/view/obj/obj-gallery/wn-obj-gallery-types.ts` 把 `table` 声明成了与 `wall` 相同的 `Omit<WnObjWallProps, _ignore_keys>`，但运行时 `WnObjGallery.vue` 在 `mode === "table"` 时把 `props.table` 实际绑给 **`WnObjTable`**。因此 `table` 运行时接收 Table 子组件参数（如 `keepColumns`），但 TS 直接对象字面量传 `keepColumns` 等 Table 专有键时可能报 excess property 类型不匹配，调用方暂时需用 `as WnObjGalleryProps` 或局部断言（外部 `wn-hub` 样本即如此处理）；本项未改动该公开类型，待维护者确认意图后另行修正。
- **`emptyRoadblock`（`RoadblockProps`，可选）**：类型注释里写的默认 `{ text: '暂无数据', icon: 'icon-empty' }` **不是运行实现**——组件没有为它设置默认对象，而是把 `props.emptyRoadblock`（可能为 `undefined`）透传给内部 Table/Wall，由子组件默认空态处理。
- **`keepName`（`string`，可选）**：已声明但当前不影响持久化。`getKeepInfo` helper 虽在 `use-wn-obj-gallery-api.ts` 中定义并返回，但 `WnObjGallery.vue` 从未调用它，`keepName` 不会传给内部 Table 的 `keepColumns` 或 Wall 的持久化。
- **`CommonProps` 生效情况**：`WnObjGalleryProps` 继承的 `className` 与 `style` 会在 Gallery 根 `div` 合并生效（跨库 CommonProps 参考 `tijs/doc/reference/10.concepts/02-common-props.md`）。

### 回调

本组件无函数类型回调 Props（上传与交互结果均经事件通知宿主；`wall`/`table` 内部子配置的回调遵循各子组件契约）。

### 嵌套

本组件不提供 Vue 插槽出口；也没有对外 `defineExpose` 的命令式上传方法（外部触发上传靠拖放或 `busUploadKey`）。

### 事件

- **`select`（`GallerySelectEmitInfo`，即 TiJS `SelectEmitInfo<string>`）**：原样转发内部 Table/Wall 的 `select`，含 `currentId`、`checkedIds`、`current`、`checked`、`index` 等。
- **`open`（`GalleryItem`，结构 `{ id: string, index: number, obj: WnObj }`）**：统一三种来源——Wall 的 `open`（取 `item.obj`）、Table 的行 `open`（取 `TableRowData.rawData`）、**Table 的 `cell-open`**（也映射成同一个 `open`，取 `payload.row.rawData`）。即表格单元格打开也会触发 Gallery 的 `open`。
- **`upload:done`（`WnObj[]`）**：上传队列结束后由 `useObjDropToUpload` 汇总带 `newObj` 的项发出（全部失败时也可能是空数组）。Gallery **不会在发出后自动刷新 `data`**。
- **声明但未发/未转发清单**：`change` 在 `WnObjGalleryEmitter` 中声明但全组件无 `emit("change")`，**不会触发**；内部 Table 的 `cell-change` **未由 Gallery 转发**（模板只接了 `select`、`open`、`cell-open`）。

## 请求与保存责任（宿主侧）

Gallery **不查询 `data`**（由宿主传入），但上传文件动作本身由 Gallery 内部经 `useObjDropToUpload` → `Walnut.uploadFile` 执行（参数取 `props.upload`）。上传完成后 Gallery **不自动重查 `data`**，宿主必须在 `@upload:done` 中自行重新查询或刷新 store。典型宿主做法（与外部 `wn-hub` 文件视图样本一致）是在 `upload:done` 回调里 `await api.refresh()` 并更新选择状态；单元格/元数据修改的保存同样归宿主。自建闭环可配合 [标准对象列表 store](../../../50.stores/std-list.md)。

## 总结

`WnObjGallery` 是“受控数据 + 双形态展示 + 上传入口”的容器：选择状态与数据完全靠宿主回写，事件上优先使用 `select`、`open`、`upload:done`，不要监听未实现或未转发的 `change`、`cell-change`。传 `table` 子配置时注意当前类型声明偏差，上传后务必自行刷新数据。

## 延伸阅读

- **源码入口**
  - `src/lib/view/obj/obj-gallery/wn-obj-gallery-index.ts` —— 组件注册与全局安装。
  - `src/lib/view/obj/obj-gallery/wn-obj-gallery-types.ts` —— Props/Emitter 声明（含 `table` 类型偏差）。
  - `src/lib/view/obj/obj-gallery/WnObjGallery.vue` —— `wall`/`table` 绑定、事件转发与上传接线。
  - `src/lib/view/obj/obj-gallery/use-wn-obj-gallery-api.ts` —— `select`/`open` 载荷转换与未使用的 `getKeepInfo`。
  - `src/lib/view/obj/obj-table/use-obj-drop-to-upload.ts` —— Gallery 与 Table 共用的拖放/Bus 上传与 `upload:done` 汇总逻辑。
- **相关文档**
  - [WnObjWall](wn-obj-wall.md) —— `wall` 子配置对应的内部组件。
  - [WnObjTable](wn-obj-table.md) —— `table` 子配置对应的内部组件。
  - [标准对象列表 store](../../../50.stores/std-list.md) —— 宿主查询、选择与保存数据层。
  - [useWnObj](../../../40.features/use-wn-obj.md) —— 对象查询与刷新接口。
  - TiJS 跨库纯文本参考：`tijs/doc/reference/30.components/view/ti-wall.md`、`tijs/doc/reference/30.components/view/ti-table.md`。
