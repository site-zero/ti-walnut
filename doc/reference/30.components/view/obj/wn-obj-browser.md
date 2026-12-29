---
title: WnObjBrowser 对象浏览器
keywords: [WnObjBrowser, 对象浏览器, objList, homePath, worker, puppet]
status: done
---

# `WnObjBrowser` 对象浏览器

## 介绍

`WnObjBrowser` 是视图类（`TiComRace.VIEW`）组合组件，通过 TiJS 栅格布局组合 SkyBar（`WnObjBrowserSkyBar`）、列表/墙贴（`WnObjGallery`）、详情（`WnObjViewer`）与分页器（`TiPager`）。它支持自行查询（`worker`）与外部供数（`puppet`）两种模式。源码目录 `src/lib/view/obj/obj-browser/`。组件已按真实 SFC 注册，`install` 后全局标签 `<WnObjBrowser>` 可直接使用。

### 关键边界（使用前必读）

在写任何业务代码前，请先确认你能接受以下当前实现边界：

1. **固定第一页 100 条，底部 Pager 未接翻页事件**：`worker` 查询固定 `pageNumber: 1`、`pageSize: 100`、`sorter: { nm: 1 }`（`src/lib/view/obj/obj-browser/use-wn-obj-browser-api.ts`）。底部 `TiPager` 只配置了展示字段与 `mode: "jumper"`，未配置 `events`（`src/lib/view/obj/obj-browser/gui-wn-obj-browser-schema.ts`），点击翻页不会触发新查询。
2. **列表 `open` 未接线**：内部 `WnObjGallery` 只接了 `select` 事件，`open` 未接。双击条目不会自动下钻目录，也不会向外发出打开事件。
3. **上传完成后不自动刷新、不外发上传完成事件**：`worker` 下 `homePath` 非空时会生成 `{ target: homePath, mode: "a" }` 传给内部 Gallery 开启上传入口，但 Gallery 的 `upload:done` 未由 Browser 接线。上传完成后列表不自动重查，也不向外发上传完成通知。
4. **详情事件未外接、编辑不持久化**：内部 `WnObjViewer` 固定 `tabs: ["preview", "meta"]` 且只传入 `meta`；`show-content`、`meta-change`、`content-change` 均未由 Browser 接线或向外转发，详情表单里的修改不会由 Browser 保存。点选列表行只更新内部选中状态从而切换右侧详情对象。
5. **不向外发 `change` 事件**：`change` 在 Emitter 类型中声明但未实际 `emit`。
6. **本地选择与显示状态**：`galleryMode` Prop 当前不被读取，显示模式由本地 `keepAt` 恢复值或 `"wall"` 决定；`worker` 加载异常未用 `finally` 复位 `_loading`，请求失败时内部加载态可能停留在 `true`，宿主需要自行处理失败与重试。
7. **`currentDirId` 不是即时受控 Prop**：单独修改它不会自动触发 `reload`（同步规则见下文「数据」参数）。
8. **前置初始化（应用入口须完成）**：内置详情块是 `WnObjViewer` 且固定 `tabs: ["preview", "meta"]`，切到详情 `meta` 标签时会挂载 `WnObjMeta` 默认 `obj.*` 字段表单，应用入口须先调用 TiJS `init_ti_std_fields()`（未调用会在进入 `meta` 表单时抛 `Fail to found field [...]`，`tijs/src/lib/_features/field/use-obj-fields.ts`）；列表 `WnObjGallery` 可经 SkyBar 模式切换器切到 `table` 模式，渲染 `WnObjTable` 默认 17 个 `obj.*` 列，应用入口须先调用 `init_ti_std_columns()`（未调用会抛 `Fail to found column [...]`，`tijs/src/lib/_features/field/use-obj-columns.ts`）。**首屏默认 `preview` + `wall` 路径不因此立即抛错**，只有切到 `meta` 标签或 `table` 模式才消费对应标准字段/列。入门初始化教程见 [快速上手](../../../00.start-here/01-getting-started.md)。

## 例子

### 最小 JSON 配置

```json
{
  "loadMode": "worker",
  "homePath": "~"
}
```

### worker 模式最小标签

```xml
<WnObjBrowser load-mode="worker" home-path="~" />
```

### puppet 模式外部供数

```xml
<WnObjBrowser load-mode="puppet" :obj-list="objects" :obj-path="ancestors" :current-dir-id="currentDirId" />
```

### 动态切换 `homePath`

修复后，同一实例修改 `homePath`（作为受监听 Prop）会自动触发一次 `reload`，子对象查询、祖先路径与上传目标均按当前 `homePath` 执行，不再需要靠 `:key` 才能让查询路径跟上上传路径。

如果 legacy 宿主希望在切换目录的同时重置内部选择状态、重新恢复本地设置并彻底重建组件内部状态，仍可显式使用 `:key`（可选的强制重建手段，不再是动态切换目录的必要条件）：

```xml
<WnObjBrowser :key="currentHomePath" load-mode="worker" :home-path="currentHomePath" />
```

## 控件参数

### 数据

- **`homePath`（`string`，可选）**：主目录路径。非空路径下，每次 `reload` 的子对象查询、祖先路径基准与上传目标 `UploadConfig.target` 均使用当前 `homePath`（查询与祖先内部会由 `useWnObj` 剔除路径中的单引号 `'` 而上传 `target` 使用原字符串，因此路径本身不要包含 `'`）。自动模式下只要 `homePath` 是字符串（`_.isString(props.homePath)`）就判为 `worker`，**包括空字符串 `''`**；强制 `worker` 且 `homePath` 为 `undefined` 或空串时，查询与祖先基准回退为 `"~"`，而 `UploadConfig` 因 `!props.homePath` 为 `undefined`（不生成上传配置），建议传非空路径。
- **`objList`（`WnObj[]`，可选）**：`puppet` 模式下显示的对象列表；`reload` 时复制到内部列表（`props.objList ?? []`）。
- **`objPath`（`WnObj[]`，可选）**：`puppet` 模式下显示的面包屑路径；`reload` 时复制到内部路径（`props.objPath ?? []`）。
- **`currentDirId`（`string`，可选）**：当前目录高亮 ID，主要用于 `puppet` 模式。`worker` 模式下每次 `reload` 后由祖先查询末项的 `id` 覆盖（祖先为空则置为 `undefined`）。在 `puppet` 模式下，**单独修改 `currentDirId` 不会触发自动 `reload`**，面包屑高亮暂保持旧值；它会在以下既有条件下同步：① 任一受监听 Prop（`loadMode`、`homePath`、`objList` 引用、`objPath` 引用）变化触发 `reload`（`src/lib/view/obj/obj-browser/WnObjBrowser.vue`）；② 点击顶栏刷新按钮发出内部 `reload` 块事件，由 `head.events.reload` 调用 `api.reload()`（此路径在 `puppet` 下只同步本地 Props，不发服务请求）；③ 宿主显式改变外层 `:key` 强制重建组件。若需切换 `currentDirId` 立即驱动整套数据与面包屑，推荐由宿主标准列表 store/路由同步驱动 `objList`、`objPath`，或使用 `:key`。

### 行为

- **`loadMode`（`"worker" | "puppet" | "auto"`，默认自动判定）**：显式 `"worker"` 或 `"puppet"` 优先；未指定或为 `"auto"` 时，按 `_.isString(props.homePath)` 判定——是字符串（含 `''`）为 `"worker"`，否则为 `"puppet"`。
- **`keepAt`（`KeepInfo`，可选）**：本地持久化配置位置，保存 `galleryMode` 与 `showDetail` 两项。每次受监听 Prop 触发 `reload` 的 watch 回调都会先执行 `restoreLocalSetting()` 恢复本地设置，再执行 `reload()`。

### 外观

- **`galleryMode`（`GalleryMode`，类型可选）**：类型已声明但当前运行未读取，初始/恢复显示模式以 `keepAt` 本地保存值或 `"wall"` 为准；切换模式请通过顶栏切换器（内部调用 `setGalleryMode` 并持久化）。
- **`CommonProps` 继承与边界**：Props 类型继承了 TiJS `CommonProps`（`className`、`style`），跨库共享 Props 说明见纯文本路径 `tijs/doc/reference/10.concepts/02-common-props.md`（CommonProps 在 TiJS 中定义）。**边界**：当前 Browser 根 `TiLayoutGrid` 使用内部固定布局（`gui-wn-obj-browser-layout.ts`）的 `className` 加模板静态 `class="wn-obj-browser fit-parent"`，未合并 `props.className` 或 `props.style`，传入这两个字段不会改变根节点样式类。内部栅格布局由组件固定，未开放 `layout`/`grid` 覆盖 Prop。

### 回调

本组件无函数类型回调 Props。

### 嵌套

本组件未提供 Vue 插槽出口；内部区块由固定的 schema 与 layout 组合（`head`、`list`、`detail`、`foot` 是内部实现配置，不是公开 Props）。

### 事件

- **`change`（`any`）**：Emitter 类型已声明，但当前实现从未触发，请勿依赖它接收选择或数据变化。
- 内部列表的 `select`、SkyBar 的 `change:gallery-mode` / `change:show-detail` / `reload` 均由 Browser 内部消费处理，不作为 Browser 的 Vue emit 向外暴露。

## 数据加载边界

- `worker` 模式每次 `reload()` 并行执行且只执行两个请求（`Promise.all`）：
  1. `queryChildren` 查询子对象，参数为 `filter: {}`、`sorter: { nm: 1 }`、`pager: { pageNumber: 1, pageSize: 100 }`，选项为 `mine: true, hidden: true, loadPath: false`；
  2. `getAncestors` 加载祖先路径，参数为 `{ includeSelft: true, until: "~" }`（内部以当前 `homePath || "~"` 为基准，并包含当前目录）。
- 查询与祖先共用当次 `reload` 创建的 `useWnObj(props.homePath || "~")` 实例；上传目标 `UploadConfig` 实时读取当前 `props.homePath`，并作为 `upload` 传给内部 `WnObjGallery` 的 `comConf.upload`。
- 内部状态写入时机保持原实现：`_obj_list`/`_obj_pager` 在子对象请求完成时写入，`_obj_path` 在祖先请求完成时写入，`_current_dir_id` 在 `Promise.all` 完成后由祖先末项计算，`_loading` 在 `Promise.all` 完成后复位。若宿主需要快速连续切换目录时的彻底状态隔离，可显式使用外层 `:key`。
- `reload` 触发源：`[props.loadMode, props.homePath, props.objList, props.objPath]` 的 `watch`（`immediate: true`，不含 `currentDirId`），以及 SkyBar 刷新按钮发出的内部 `reload` 块事件，或宿主显式重建组件。
- `puppet` 模式 `reload` 只把 `objList`、`objPath`、`currentDirId` 复制到内部状态，不发出任何服务请求。

## 总结

- 只要一个能看目录首屏、切换墙贴/表格与点选预览的轻量视图，并接受固定 100 条与有限交互边界，可用 `worker`。
- 要由宿主自行控制列表与面包屑数据，可用 `puppet` 喂入 `objList`/`objPath`/`currentDirId`（注意同步触发条件）。
- 要“完整分页 + 双击下钻 + 上传后刷新 + 元数据/内容保存闭环 + 事件外发”，不建议继续依赖 Browser 内部拼装，请用 [标准对象列表 store](../../../50.stores/std-list.md)、[标准对象 Meta store](../../../50.stores/std-meta.md) 组合 [WnObjGallery](wn-obj-gallery.md) 与 [WnObjViewer](wn-obj-viewer.md) 自建容器。

## 延伸阅读

- **源码入口**
  - `src/lib/view/obj/obj-browser/wn-obj-browser-index.ts` —— 组件注册与 `install`。
  - `src/lib/view/obj/obj-browser/wn-obj-browser-types.ts` —— Props 与 Emitter 声明。
  - `src/lib/view/obj/obj-browser/WnObjBrowser.vue` —— watch 源与栅格根模板。
  - `src/lib/view/obj/obj-browser/use-wn-obj-browser-api.ts` —— 加载模式、动态 `homePath` 查询、选择与本地设置。
  - `src/lib/view/obj/obj-browser/gui-wn-obj-browser-schema.ts` —— `head/list/detail/foot` 内部事件接线。
  - `src/lib/view/obj/obj-browser/gui-wn-obj-browser-layout.ts` —— 内部固定栅格布局。
- **相关文档**
  - [useWnObj](../../../40.features/use-wn-obj.md) —— `worker` 模式底层的对象查询与内容读写。
  - [WnObjViewer](wn-obj-viewer.md) —— 内部详情区使用的查看器及其受控事件。
  - [标准对象列表 store](../../../50.stores/std-list.md) —— 自建完整分页/选择/保存闭环的数据层。
  - [标准对象 Meta store](../../../50.stores/std-meta.md) —— 自建元数据与内容持久化闭环的数据层。
