---
title: WnObjBrowserSkyBar 对象浏览器顶部操作条
keywords: [WnObjBrowserSkyBar, 对象浏览器顶部操作条, 组件, VIEW]
status: draft
---

# `WnObjBrowserSkyBar` 对象浏览器顶部操作条

## 介绍

`WnObjBrowserSkyBar` 是 `WnObjBrowser` 顶部的组合操作条（职责）：左侧 `TiCrumb` 展示面包屑路径并高亮 `objId`，右侧 `TiActionBar` 提供详情显隐切换、`wall/table` 模式切换、刷新三个动作。它是纯受控展示/意图转发组件，不是目录路由器，自身不发请求也不跳转路由。注册 `race` 为 `VIEW`，源码目录 `src/lib/view/obj/obj-browser/skybar/`，安装后全局标签 `<WnObjBrowserSkyBar>` 可用。

本篇给出已按源码核对的最小使用契约；TiJS 继承细节与全量组合用法仍可继续参考对应组件文档，全量 API 验收前保持 `draft` 口径。

## 例子

最小可用配置只需要传必填的 `objPath`，并建议同时给出高亮目录 `objId`：

```xml
<WnObjBrowserSkyBar :obj-path="ancestors" obj-id="dir-1" gallery-mode="wall" :show-detail="false" />
```

```json
{
  "objPath": [
    { "id": "dir-1", "nm": "文档", "race": "DIR" }
  ],
  "objId": "dir-1",
  "galleryMode": "wall",
  "showDetail": false
}
```

宿主侧的受控回写监听示例（`@change:gallery-mode` 与 `@change:show-detail` 只发意图，组件自身不改受控 Prop）：

```xml
<WnObjBrowserSkyBar
  :obj-path="ancestors"
  :obj-id="currentDirId"
  :gallery-mode="galleryMode"
  :show-detail="showDetail"
  :menu-vars="menuVars"
  @change:gallery-mode="onChangeGalleryMode"
  @change:show-detail="onChangeShowDetail"
  @reload="onReload"
/>
```

## 控件参数

### 数据

- **`objPath`（`WnObj[]`，必填）**：面包屑数据数组（`wob-skybar-types.ts` 中未加 `?`，是类型上的必填项）。
- **`objId`（`string`，可选）**：当前高亮的目录 ID，传给内部 `TiCrumb` 的 `:value`。
- **`menuVars`（`Vars`，可选）**：传给右侧 `TiActionBar` 的 `:vars`；其中 `loading: true` 会让刷新按钮进入旋转加载态。

### 行为

- **`galleryMode`（`GalleryMode`，可选）**：模式切换器当前值，内部按 `props.galleryMode ?? "wall"` 显示。
- **`showDetail`（`boolean`，可选）**：控制详情按钮图标（按布尔真值在睁眼/闭眼图标间切换）以及点击时发出的事件载荷（`props.showDetail ? false : true`）。

### 外观

内部 Crumb 固定配置：`getValue: "id"`、`getIcon` 为 `(obj) => getWnObjIcon(obj, "fas-cube")`、`getText` 为 `(obj) => obj.title || obj.nm || obj.id`、`style: { padding: "4px 8px" }`。`withDefaults` 为空对象 `{}`，无额外外观默认值覆盖。

`CommonProps` 类型继承（`wob-skybar-types.ts`）成立，跨库说明见 `tijs/doc/reference/10.concepts/02-common-props.md`；但根 `<div class="wob-skybar">` 未合并 `props.className` 或 `props.style`。

### 回调

本组件无函数类型回调 Props（动作意图全部通过下述事件发出）。

### 嵌套

本组件不提供 Vue 插槽出口；内部由固定的 `TiCrumb` 与 `TiActionBar` 组合。

### 事件

- **`change:gallery-mode`（`GalleryMode`，即 `"wall" | "table"`）**：模式切换器选择新值时发出；组件自身不保存新 `mode`，宿主需回写或更新 store。
- **`change:show-detail`（`boolean`）**：点击详情显隐按钮时发出，载荷为 `props.showDetail ? false : true`。
- **`reload`（无载荷）**：点击刷新按钮时发出。
- **未接线边界**：`TiCrumb` 未向外接任何导航/点击事件（只绑 `:data` 与 `:value`），点击面包屑节点不会触发组件事件也不会跳转路由；路径导航必须由宿主在组件外自行处理。

## 宿主责任与组合关系

`WnObjBrowserSkyBar` 自身不发任何查询/保存请求。单独使用时，宿主监听 `reload` 刷新列表/祖先数据，监听两个 `change:*` 事件更新受控 Props 或 store，并在需要跳转面包屑时自行包装路径展示组件。在 `WnObjBrowser` 内部，这三个事件已由 `src/lib/view/obj/obj-browser/gui-wn-obj-browser-schema.ts` 接好（模式切换/详情开关存本地 keep，`reload` 调内部重载），无需外层重复接线。

## 总结

`WnObjBrowserSkyBar` 适合做目录浏览页顶部的“面包屑展示 + 三动作意图条”；它的强项是零查询副作用的受控转发，限制是面包屑本身不带点击导航事件、`objPath` 必填。需要完整目录联动时可直接参考 `WnObjBrowser` 的内部组合方式。

## 延伸阅读

- **源码入口**
  - `src/lib/view/obj/obj-browser/skybar/wn-obj-browser-sky-bar-index.ts` —— 组件注册与全局安装。
  - `src/lib/view/obj/obj-browser/skybar/wob-skybar-types.ts` —— Props 与 Emitter 声明（含必填 `objPath`）。
  - `src/lib/view/obj/obj-browser/skybar/WnObjBrowserSkyBar.vue` —— Crumb 固定配置与 ActionBar 绑定。
  - `src/lib/view/obj/obj-browser/skybar/use-wob-skybar-actions.ts` —— 三个动作按钮定义与事件载荷。
- **相关文档**
  - [WnObjBrowser](wn-obj-browser.md) —— 内部组合并消费 SkyBar 三事件的上层浏览器。
  - [WnObjGallery](wn-obj-gallery.md) —— 与模式切换器联动的列表容器。
  - [组件总目录](../../README.md) —— 全部组件分类索引。
  - TiJS 跨库纯文本参考：`tijs/doc/reference/30.components/tile/ti-crumb.md`、`tijs/doc/reference/30.components/action/ti-action-bar.md`。
