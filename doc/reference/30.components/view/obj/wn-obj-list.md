---
title: WnObjList Walnut 对象列表
keywords: [WnObjList, Walnut 对象列表, 组件, VIEW]
status: draft
---

# `WnObjList` Walnut 对象列表

## 介绍

`WnObjList` 是 TiJS `TiList` 的 Walnut 默认字段映射薄封装（职责）：`WnObjListProps = ListProps`（`src/lib/view/obj/obj-list/wn-obj-list-types.ts`），只注入对象图标/标题/摘要等默认显示映射，不是独立查询组件，也不是独立的 Walnut 事件体系。注册 `race` 为 `VIEW`，源码目录 `src/lib/view/obj/obj-list/`，安装后全局标签 `<WnObjList>` 可用。

本篇给出已按源码核对的最小契约；`ListProps` 继承字段全量清单详见 TiJS `TiList` 文档（纯文本路径见延伸阅读），全量核对前保持 `draft`。

## 例子

最小只传 `data` 并监听 `select` 与 `open`：

```xml
<WnObjList :data="objs" :current-id="currentId" @select="onSelect" @open="onOpen" />
```

```json
{
  "data": [
    { "id": "o1", "nm": "a.txt", "title": "笔记", "race": "FILE" }
  ],
  "size": "m",
  "borderStyle": "dotted",
  "textAsHtml": true
}
```

## 控件参数

### 数据

- **`data`（`Vars[]`，可选）**：继承自 `ListProps` 的列表数据，最小只传该 Prop 即可渲染。
- 受控选中相关 `currentId`、`checkedIds` 等继承 `ListProps`；宿主在 `select` 事件后自行回写。

### 行为

`WnObjList.vue` 的 `withDefaults` 覆盖值如下（未列出的 Props 直接 `v-bind="props"` 透传给 `TiList`）：

- `canSelect`、`canHover`、`allowUserSelect`、`autoI18n` 在 `withDefaults` 中显式设为 `undefined`，让 `v-bind="props"` 下 TiJS `TiList` 自身的默认值生效，不强行覆盖布尔值。
- 其余行为配置（如 `multi`、选中模式等）遵循 `ListProps` 与 `TiList` 默认规则。

### 外观

`withDefaults` 中的默认字段映射（均可被显式传入的同名 Prop 覆盖）：

- **`getIcon`**：默认函数 `(it) => getWnObjIcon(it)`，显示 Walnut 对象类型图标。
- **`getValue`**：默认 `"id"`；**`getId`**：默认 `"id"`。
- **`getText`**：默认函数 `(it) => it.title || it.nm || it.id`。
- **`getTip`**：默认函数 `(it) => it.tip || it.brief`（`tip` 为空时取 `brief`）。
- **`size`（默认 `"m"`）、`borderStyle`（默认 `"dotted"`）**。
- **`textAsHtml`（默认 `true`）**：**安全提醒**——默认以 HTML 方式渲染列表文本，宿主若把不可信外部字符串放入 `title`/`nm`/`tip` 需自行转义，或显式传 `:text-as-html="false"`。

`CommonProps` 经 `ListProps` 继承（`tijs/doc/reference/10.concepts/02-common-props.md`）。

### 回调

本组件无 Walnut 自定义函数回调 Props（继承的 `ListProps` 函数配置如 `getText`/`getIcon`/`getTip` 可按 TiList 契约覆盖）。

### 嵌套

模板未转发 Vue `<slot>` 内容插槽，无直接插槽出口；需要复杂自定义卡片或列布局时请直接用 `WnObjTable`、`WnObjWall` 或 TiJS `TiList`。

### 事件

`WnObjList.vue` 声明了 `defineEmits<ListEmitter>()`，但模板**只转发两个事件**：

- **`select`（`ListSelectEmitInfo`）**：原样透传 TiList `$event`，含 `currentId`、`checkedIds`、`current`、`checked`、`index` 等。
- **`open`（`ListItem`）**：原样透传 TiJS `ListItem`，原始数据对象在 `payload.rawData`（另有 `index`、`displayText`、`id`/`value` 等字段），**不是** `WnObjWall` 那种 `{ id, index, obj }` 结构——取原始对象请用 `payload.rawData`。
- **声明但未转发**：`ListEmitter` 交叉继承的 `toggle:status`（载荷 `{ id, currentStatus? }`）在本组件模板未监听，父组件监听 `@toggle:status` 收不到。

## 请求与保存责任（宿主侧）

`WnObjList` 自身不查询、不保存：`data` 与受控选中状态都由宿主提供，并在 `select` 回调里回写 `currentId`/`checkedIds`。若需要对象查询，可用 `useWnObj` 或标准列表 store 查询后喂给 `data`；选择/行内修改的持久化也由宿主负责。需要更多定制交互时考虑 [WnObjTable](wn-obj-table.md) 或 [WnObjWall](wn-obj-wall.md)。

## 总结

`WnObjList` 的价值在于一行 Props 不用写就获得对象图标、`title || nm || id` 标题与 `tip || brief` 摘要。记住三点边界即可安全使用：`open` 载荷取 `rawData`、`toggle:status` 不转发、默认 `textAsHtml: true` 需防不可信 HTML。

## 延伸阅读

- **源码入口**
  - `src/lib/view/obj/obj-list/wn-obj-list-index.ts` —— 组件注册与全局安装。
  - `src/lib/view/obj/obj-list/wn-obj-list-types.ts` —— `WnObjListProps`/`ListEmitter` 类型别名。
  - `src/lib/view/obj/obj-list/WnObjList.vue` —— 默认 `withDefaults` 映射与两个转发事件。
- **相关文档**
  - [WnObjTable](wn-obj-table.md) —— 支持对象列与单元格编辑事件的表格方案。
  - [WnObjWall](wn-obj-wall.md) —— 卡片/缩略图形态的墙贴方案。
  - [useWnObj](../../../40.features/use-wn-obj.md) —— 宿主侧对象查询 composable。
  - TiJS 跨库纯文本参考：`tijs/doc/reference/30.components/view/ti-list.md`（继承 `ListProps`、`ListItem` 与默认事件定义）。
