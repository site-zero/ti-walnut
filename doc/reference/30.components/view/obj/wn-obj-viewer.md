---
title: WnObjViewer 对象查看器
keywords: [WnObjViewer, 对象查看器, 元数据, 预览, 内容编辑, blocks]
status: done
---

# `WnObjViewer` 对象查看器

## 介绍

`WnObjViewer` 是视图类（`TiComRace.VIEW`）组合组件，把对象元数据表单、内容预览和文本内容编辑组织为标签布局。选型上：只需只读预览对象内容时用 [WnObjPreview](wn-obj-preview.md)；只要一个受控元数据表单时用 [WnObjMeta](wn-obj-meta.md)；需要把元数据、预览、可编辑文本内容组织成标签并接入宿主自己的内容加载与显式保存流程时，使用 `WnObjViewer`。

内置块有 `meta`（`WnObjMeta`）、`preview`（`WnObjPreview`）、`content`（MIME 可编辑时为 `TiCodeEditor`，否则为路障牌）。`blocks` 是 TiJS `BlockProps` 动态块配置，不是 Vue 插槽。组件源码目录为 `src/lib/view/obj/obj-viewer/`。

### 关键边界（使用前必读）

1. **Viewer 自身不查询元数据、不持久化保存**：`meta` 和 `content` 都是受控输入，组件只向外发事件；父层负责合并本地状态并显式调用保存接口。
2. **前置初始化**：内置默认 `meta` 表单引用 `obj.*` 标准字段，应用入口须先调用 TiJS `init_ti_std_fields()`（标准列/默认对象表格另需 `init_ti_std_columns()`），详见 [快速上手](../../../00.start-here/01-getting-started.md)。
3. **事件载荷口径**：默认 `meta` 表单 `changeMode` 为 `diff`，`meta-change` 载荷通常是**不含 `id` 的字段增量**，父层合并到本地草稿并在保存时补 `id`；`content-change` 载荷统一是字符串；`show-content` 在标签挂载与切换时都会发布尔值（`true` 表示进入 `contentTab`，`false` 表示离开，包括初始默认显示 `meta` 标签时的 `false`）。
4. **内置 `content` 编辑不经过 `blockEventRouter`**：内置 `TiCodeEditor` 的 `change` 事件配的是函数适配器，直接调用内部 `onContentChange` 向外发 `content-change`；若要自定义路由内容块事件，需用 `blocks.content` 覆盖该块并配置字符串 `events` 规则。
5. **未接线 Props 与空态区分**：`panels`、`panelProps`、`upload` 类型已声明但当前运行未接线，配置后不产生效果；`emptyRoadblock` 已接线，用于**没有 `meta` 时的根空态路障牌**（不是有 `meta` 但内容不可编辑时内容块内的路障牌）。
6. **标签顺序与不可编辑内容**：默认 `tabs` 固定为 `["meta", "preview", "content"]`（不随对象类型自动删减标签），但 `race === "DIR"` 或 MIME 不可编辑的对象，其 `content` 标签内渲染路障牌而不是编辑器。默认可编辑 MIME 为正则 `/^text\//` 或 `/^application\/(java|json5?|(x-)?javascript)/`（`src/core/wn-util.ts`）。

## 例子

### 主流程：父层提供数据 → 标签请求内容 → 事件改本地 → 显式保存

下面给出完整可抄的宿主侧流程（假设应用入口已完成 `init_ti_std_fields()` 且 Walnut 会话已初始化）：

1. 父层已经查询好对象元数据 `props.obj`，通过 `:meta` 传给 Viewer，本地持有 `meta` 与 `content` 草稿。
2. Viewer 挂载或切换到 `contentTab`（默认 `"content"`）时发出 `show-content(true)`，父层据此调用 `objApi.loadContent` 拉取文本并回写 `:content`。
3. 用户在表单或编辑器里修改时，Viewer 分别发出 `meta-change`（字段增量）和 `content-change`（字符串），父层只合并到本地草稿。
4. 用户点击保存按钮时，父层显式调用 `update`（补 `id`）与 `writeText` 写回服务端。

```ts
import { ref } from "vue";
import { useWnObj, type WnObj } from "@site0/ti-walnut";

const props = defineProps<{ obj: WnObj }>(); // 父层已查询并提供对象元数据
const objApi = useWnObj(props.obj.ph || "~");

// 1. 父层持有本地草稿：meta 合并增量，content 由内容标签懒加载填充
const meta = ref({ ...props.obj });
const content = ref("");
const metaDelta = ref<Record<string, any>>({});
const contentLoaded = ref(false);
const contentDirty = ref(false);

// 2. 标签请求内容：切到 contentTab 时 Viewer 发 show-content(true)
async function onShowContent(show: boolean) {
  if (show && !contentLoaded.value && meta.value.id) {
    content.value = await objApi.loadContent(`id:${meta.value.id}`);
    contentLoaded.value = true;
  }
}

// 3. 本地接收修改：只改本地草稿，不自动写远端
function onMetaChange(delta: Record<string, any>) {
  Object.assign(meta.value, delta);
  metaDelta.value = { ...metaDelta.value, ...delta };
}
function onContentChange(next: string) {
  content.value = next;
  contentDirty.value = true;
}

// 4. 显式保存：由宿主按钮或 store 动作触发；update 必须带 id
async function saveAll() {
  if (meta.value.id && Object.keys(metaDelta.value).length > 0) {
    await objApi.update({ ...metaDelta.value, id: meta.value.id });
    metaDelta.value = {};
  }
  if (contentDirty.value) {
    await objApi.writeText(`id:${meta.value.id}`, content.value);
    contentDirty.value = false;
  }
}
```

```xml
<div>
  <WnObjViewer
    :meta="meta"
    :content="content"
    @show-content="onShowContent"
    @meta-change="onMetaChange"
    @content-change="onContentChange"
  />
  <button @click="saveAll">保存</button>
</div>
```

也可以把状态托管给标准 store：`useStdMetaStore({ objPath })` 提供 `MetaData`、`CurrentContent`、`init()`、`updateMeta`、`loadCurrentContent`、`setCurrentContent`、`saveMeta`、`saveCurrentContent`。对应关系为：`show-content` 接 `setAutoLoadContent` 或 `loadCurrentContent`，`meta-change` 接 `updateMeta`，`content-change` 接 `setCurrentContent`，显式保存接 `saveMeta` / `saveCurrentContent`（保存内容前须先 `loadCurrentContent` 建立内容指纹，否则底层会抛未加载指纹错误）。详见 [标准对象 Meta store](../../../50.stores/std-meta.md) 与 [标准对象列表 store](../../../50.stores/std-list.md)。注意 `std-meta` 的 `refreshWhenSave` / `patchRemote` 当前仅类型声明未读取，不要依赖。另外，若块事件把非字符串内容经 `content-change` 传出，Viewer 会按 `formatJsonIndent`（默认 `2`）转成 JSON 字符串，若随后用 `writeText` 保存 JSON 需自行确认文本格式。

### 自定义块与两段事件路由（`events` → `blockEventRouter`）

块事件从子组件走到 Viewer 外层监听要经过两段不同名字的路由：

```text
子组件 emit(原始事件名, data)
  → 第一段：blocks[x].events（TiJS useEmitAdaptor：改名 / 拦截 / 函数本地处理）
  → TiBlock happen(BlockEvent) → TiLayoutTabs block(BlockEvent)
  → 第二段：WnObjViewer blockEventRouter[event.eventName]（自定义优先，未命中走默认表）
  → 外层 emit('meta-change' | 'content-change' | 'show-content') 或局部改 content 或自定义函数
```

**默认 `@meta-change` 已可直接使用**：内置 `meta` 块默认配 `events: { change: "meta:change" }`，第一段把子表单 `change` 改名为块事件 `meta:change`；Viewer 默认回退表同时包含 `meta:change` 与 `meta-change`，两者都会路由成外层 `emit("meta-change", data)`，无需任何 `blockEventRouter` 配置（主流程示例即默认用法）。存量写法 `blockEventRouter: { "meta:change": "meta-change" }` 依然有效且优先命中。

下面演示新增一个自定义标签块，并把它的 `change` 事件路由到局部修改 `content`：

```ts
import { tiPutComponents, TiComRace, type BlockProps } from "@site0/tijs";
import { defineComponent, h } from "vue";

// 子组件：emit('change', data)
const ExtraPanel = defineComponent({
  name: "ExtraPanel",
  props: { text: { type: String, default: "" } },
  emits: ["change"],
  setup(props, { emit }) {
    return () =>
      h("button", { onClick: () => emit("change", { tag: props.text }) }, "提交标签");
  },
});

// 注册到 TiJS 动态组件表（comType 解析依赖它）
tiPutComponents({
  WnDemoExtraPanel: {
    name: "WnDemoExtraPanel",
    race: TiComRace.VIEW,
    com: ExtraPanel,
    install: (app) => app.component("WnDemoExtraPanel", ExtraPanel),
  },
});

// 父层响应式配置片段（传给 WnObjViewer 的 props）
const tabs = ["meta", "extra"]; // 自定义块 key 必须出现在 tabs 中才会显示
const blocks: Record<string, BlockProps> = {
  extra: {
    title: "扩展",
    comType: "WnDemoExtraPanel",
    comConf: { text: "important" },
    // 第一段适配：把子组件 change 改名为块事件 extra:change
    events: { change: "extra:change" },
  },
};
// 第二段路由：键是第一段适配后的 BlockEvent.eventName
// 注意：使用 setPath 局部修改时，传给 Viewer 的初始 content 必须是非空 JSON 对象文本，
// 例如 content='{"extraInfo":{}}'（不能是 "" 或非法 JSON，否则 ContentData 为 null，局部修改后输出 ""）
const blockEventRouter = {
  "extra:change": { setPath: "extraInfo.tag" }, // content 初始 '{"extraInfo":{}}' 时写入 extraInfo.tag
  // 也可写标准事件名字符串："content-change"
};
```

注意：动态块的 `comType` 由 TiJS 组件注册表（`tiCheckComponent`）解析，**只在 `app.component(...)` 注册 Vue 全局组件不够，必须调用 `tiPutComponents`**。配置组件模型可参看 `tijs/doc/reference/10.concepts/01-component-model.md` 与 `tijs/doc/reference/30.components/shelf/ti-block.md`。

`blockEventRouter` 的值还可以直接是一个处理函数方法。函数第一个参数是 `WnObjViewerHandlerPayload`（结构为 `{ event, meta, content, ContentData }`，其中 `event.eventName` 是第二段键、`event.orginName` 是原始子组件事件名、`event.data` 是原始载荷，`ContentData` 是 `content` 的 JSON5 解析结果），第二个参数是 `emit`（可发 `"content-change"`、`"meta-change"`、`"show-content"`）：

```ts
import type { WnObjViewerProps } from "@site0/ti-walnut";

// 示例：初始 content 为 '{"extraInfo":{}}'，把自定义块上报的 tag 写进 extraInfo.lastTag 并向外发 content-change
const blockEventRouterFn: NonNullable<WnObjViewerProps["blockEventRouter"]> = {
  "extra:change": (payload, emit) => {
    const tag = payload.event.data?.tag;
    const base = payload.ContentData && typeof payload.ContentData === "object" ? payload.ContentData : {};
    emit("content-change", JSON.stringify({ ...base, extraInfo: { ...(base.extraInfo || {}), lastTag: tag } }));
  },
};
```

对应的模板调用（若用上面的函数 router 则把 `:block-event-router` 换成 `blockEventRouterFn`）。在 `<script setup>` 中建议把 `content` 写成 `ref('{"extraInfo":{}}')` 并在 `onContentChange` 中回写 `content.value`（局部修改后 Viewer 通过 `content-change` 发出新 JSON 文本，宿主需像主流程一样更新受控 `content` 草稿）：

```xml
<WnObjViewer :meta="meta" content='{"extraInfo":{}}' :tabs="tabs" :blocks="blocks" :block-event-router="blockEventRouter" @content-change="onContentChange" />
```

两段路由的三条补充规则：

1. **`events` 三种规则的分流**（第一段）：值为**字符串**（如 `change: "extra:change"`）时，键是子组件原始 emit 名，值是模板化后的目标事件名，生成的 `BlockEvent` 里 `eventName` 变为 `"extra:change"`、`orginName` 保留 `"change"`、`data` 为原始载荷；若希望 `blockEventRouter` 直接处理原始 `change`，也可写 `events: { change: true }`（布尔规则对非原生 `Event` 载荷以原事件名转发，原生 DOM `Event` 则被 `stopPropagation()` 拦截）。若 `events` 写**函数**，函数被直接调用做本地处理，**不会**产生 `BlockEvent` 进入 `blockEventRouter`（内置 `content` 编辑器正是这种模式）。**函数 `events` 的回调入参是单个包装对象 `{ eventName, orginName, data }`**（`tijs/src/lib/_features/use-emit-adaptor.ts`），原始业务载荷在 `data` 字段里——务必写 `change: ({ data }) => ...`，不要写 `(raw) => ...` 把包装对象误当原始载荷。
2. **自定义块显示与覆盖内置块的双重替换规则**：自定义块 key 必须出现在 `tabs` 中才会渲染（新增自定义块时若 `tabs` 为默认三个内置键，`blocks` 里的新 key 不会自动成为标签）。覆盖内置 `meta`/`preview`/`content` 时必须同时注意两层：① 块实现层（`src/lib/view/obj/obj-viewer/use-obj-viewer-schema.ts`）只取 `{ comType, comConf, events }` 整体赋值 `_blocks[key]`（不深合并默认 `comConf`），所以 `blocks.meta` 若不写 `events` 会丢掉默认 `{ change: "meta:change" }` 而断开表单事件转发；② 标签布局层（`src/lib/view/obj/obj-viewer/use-obj-viewer-layout.ts`）先算 `_.omit(props.blocks[tabName], "comType", "comConf", "dynamic")`，只要结果非空（哪怕只剩 `events` 或 `title`）就不再回退内置 tab 默认项，导致内置 tab 的 `title`/`icon` 丢失（只自动补 `name`）。因此覆盖内置块时除给全 `comType`、`comConf`、`events`，**还须在 `blocks[tabName]` 中一并给全 `title`（及需要时的 `icon`）**。
3. **`dynamicBlocks` 上下文**：`dynamicBlocks` 列出需要解释的块 key，解释上下文为 `{ meta, content, ContentData }`（`ContentData` 为 `content` 的 JSON5 解析结果，空串或解析失败为 `null`），由 `Util.explainObj` 按 TiJS 表达式规则解释块配置字符串。`setPath`/`setMode` 前提见下文「内容块与路由细节」。

事件绑定与适配器机制的 TiJS 说明（跨库纯文本路径）：`tijs/doc/reference/10.concepts/03-event-binding.md` 与 `tijs/doc/reference/40.features/shared/use-emit-adaptor.md`。

纯 JSON 可序列化配置示例（`json`）：

```json
{
  "tabs": ["meta", "preview", "content"],
  "contentTab": "content",
  "formatJsonIndent": 2,
  "previewShowTopMenu": true
}
```

## 控件参数

### 数据

- **`meta`（`Vars`，可选）**：对象元数据，传给 `WnObjMeta` 的 `value` 与 `WnObjPreview` 的 `value`；未提供时根模板直接渲染 `emptyRoadblock` 路障牌。
- **`content`（`string`，可选）**：文件文本内容，传给 `TiCodeEditor` 的 `value`；目录或不可编辑 MIME 不显示编辑器。
- **`fields`（`FieldRefer[]`，可选）**：传给内置 `meta` 块 `WnObjMeta` 的字段列表。
- **`metaFormConf`（`Omit<FormProps, "fields">`，可选）**：传给内置 `meta` 块 `WnObjMeta` 的表单配置；字段列表只能通过 `fields` Prop 传入。

### 行为

- **`tabs`（`string[]`，默认 `["meta", "preview", "content"]`）**：标签名称与顺序；自定义块 key 必须出现在此数组中才显示。
- **`contentTab`（`string | string[]`，默认 `"content"`）**：哪些标签值代表“需要显示内容”；`onTabChange` 判断切换目标标签 `to.value` 是否在其中并发出 `show-content` 布尔值（挂载与切换标签都会触发）。
- **`formatJsonIndent`（`number`，默认 `2`）**：`content-change` 把非字符串数据序列化为 JSON 时的缩进空格数（`0` 表示不缩进）；字符串原样发出，`undefined`/`null` 转为 `""`。
- **`dynamicBlocks`（`string[]`，可选）**：声明哪些块 key 需要用 `{ meta, content, ContentData }` 上下文经 `Util.explainObj` 解释。
- **`blockEventRouter`（`Record<string, WnObjViewerBlockRouter>`，未传时走默认回退表）**：第二段块事件路由。键为 `BlockEvent.eventName`，查找顺序为先查自定义 key（真值优先），未命中再查默认表（含 `show-content`、`meta-change`、`meta:change`、`content-change`）。

### 外观

- **`tabsAlign`（默认 `"left"`）、`tabsAt`（默认 `"bottom"`）、`tabItemSpace`（默认 `"m"`）**：Viewer 覆盖的三个标签外观默认值（TiJS `TiLayoutTabs` 自身的 `tabsAt`/`tabsAlign` 默认是 `top`/`center`，Viewer 覆盖为 `bottom`/`left`）。
- **其余 `TabsAspect` 字段**：`WnObjViewerProps` 交叉继承 `TabsAspect`（`wn-obj-viewer-types.ts` 与 `tijs/src/lib/shelf/layout/layout-types.ts`），该类型恰好只有 7 个字段（`tabsAt`、`tabsAlign`、`wrapTabs`、`tabMaxWidth`、`tabItemSpace`、`defaultTab`、`keepTab`），`useObjViewerLayout` 已全部 7 个转发给 `TiLayoutTabs`。除上述 3 个有 Viewer 默认值的字段外，其余 4 个 `wrapTabs`、`tabMaxWidth`、`defaultTab`、`keepTab` 未传时按 `TiLayoutTabs` 自身默认处理。注意 `mainStyle`、`mainClass`、`beforeTabChange` 属于 `TabsLayoutProps` 而非 `TabsAspect`，不在 `WnObjViewerProps` 类型中，`useObjViewerLayout` 返回对象也只有上述 7 个字段加 `blocks` 共 8 个键，不要作为 Viewer Props 传入。
- **`previewShowTopMenu`（`boolean`，默认 `true`）**：传给内置 `preview` 块 `WnObjPreview` 的 `showTopMenu`（是否实际显示仍受 Preview 内部类型条件约束，见 [WnObjPreview](wn-obj-preview.md)）。
- **`emptyRoadblock`（`RoadblockProps`，默认 `{ icon: "fas-arrow-left", text: "i18n:nil-detail" }`）**：无 `meta` 时的根空态路障牌配置，组件已读取该 Prop。
- **`panels`（`string[]`，可选）、`panelProps`（`LayoutPanelProps`，可选）**：**类型已声明但当前运行未接线，配置后不产生面板拆分或弹出面板参数效果**。

### 回调

- **`blockEventRouter` 的函数值**：形如 `(payload: WnObjViewerHandlerPayload, emit: WnObjViewerEmitter) => void`。`payload` 为 `{ event, meta, content, ContentData }`（不是裸 `BlockEvent`），`emit` 可发出 `"show-content"`、`"meta-change"`、`"content-change"` 三个标准事件。
- **`upload`（`WnUploadFileOptions`，可选）**：**类型已声明但当前运行未接线**，动态块上下文也不含 `upload`，不作为有效上传配置使用。

### 嵌套

- **`blocks`（`Record<string, BlockProps>`，可选）**：新增或覆盖动态块的配置（`comType`、`comConf`、`events`、`title`、`icon` 等），不是 Vue 插槽。新增块 key 需同时放入 `tabs`；覆盖内置块需按双重替换规则给全 `title`/`events` 等字段。动态块的 `comType` 通过 TiJS 组件注册表解析（需 `tiPutComponents` 注册）。
- 本组件不提供 Vue `<slot>` 出口。

### 事件

- **`show-content`（`boolean`）**：进入 `contentTab` 指定的标签或块事件触发 `show-content` 时发出；`true` 表示需要内容，`false` 表示当前标签不需要内容（挂载时也会发一次）。
- **`meta-change`（`Vars`）**：元数据增量事件。默认 `meta` 表单经 `events: { change: "meta:change" }` 发出块事件，默认回退表把 `meta:change` 与 `meta-change` 都映射到 `meta-change` 后向外发出。载荷为 `TiForm` 默认 `diff` 模式的字段增量（通常不含 `id`，父层保存时需补 `id`）；`useWnObjViewer` 原样转发载荷。
- **`content-change`（`string`）**：内容变化事件。内置编辑器直接调用 `onContentChange` 发出；经 `blockEventRouter` 路由或局部修改时，字符串原样发出，非字符串用 `JSON.stringify`（按 `formatJsonIndent` 缩进）序列化，`undefined`/`null` 转为 `""`。

## 内容块与路由细节

- **内容可编辑判定**：`isObjContentEditable`（`src/core/wn-util.ts`）要求非 `DIR` 且 `mime` 匹配 `/^text\//` 或 `/^application\/(java|json5?|(x-)?javascript)/`；不可编辑时 `content` 块为带对象图标与 i18n 文案的 `TiRoadblock`。
- **`ContentData` 解析**：`getContentData()` 用 JSON5 解析 `props.content`；`content` 为空串或解析失败时返回 `null`。局部修改在内部先 `Util.jsonClone(ContentData)` 再修改，若原始 `ContentData` 为 `null`，修改后发出的 `content-change` 仍是 `""`。因此局部修改路由要求初始 `content` 是非空 JSON 对象文本（如 `'{"extraInfo":{}}'`）。
- **`setMode` 三种方式与前提**（`src/lib/view/obj/obj-viewer/use-wn-obj-viewer.ts`）：
  - 不传 `setMode`（默认）：走 `_.set(newData, handler.setPath, data)`，适合新增或覆盖任意 `setPath` 键路径（推荐新增路径用此方式）。
  - `setMode: "merge"`：执行 `_.merge(_.get(newData, handler.setPath), data)`，原地深合并目标对象且未把返回值写回。
  - `setMode: "assign"`：执行 `_.assign(_.get(newData, handler.setPath), data)`，原地浅合并目标对象且未把返回值写回。
  因此 `merge`/`assign` 只能作用于 `setPath` 指向的**已存在对象**上，若目标路径不存在或为原始值则不会按预期生效。
- **默认路由表与自定义优先级**：`blockEventRouter` 中自定义 key 若提供真值 handler 一律优先；未命中时才查默认表 `{ "show-content": "show-content", "meta-change": "meta-change", "meta:change": "meta-change", "content-change": "content-change" }`。自定义块如果把 `events` 配成 `change: "content-change"` 或 `"show-content"`，也可直接走默认标准事件向外发出。自定义函数 handler 或 `{ setPath }` 分支均只执行各自分支，`handleBlockEvent` 同步返回 `void`。

## 总结

`WnObjViewer` 是“组合标签 + 受控事件转发 + 可扩展块路由”的查看器，而不是自带数据访问的详情页容器。只读内容用 `WnObjPreview`，单表单用 `WnObjMeta`；使用 `WnObjViewer` 时由宿主提供 `meta`/`content`、响应 `show-content` 加载内容、合并 `meta-change`/`content-change` 到本地草稿并显式保存。默认 `@meta-change` 已兼容内置 `meta:change` 事件名，自定义扩展按 `blocks[x].events`（第一段）与 `blockEventRouter`（第二段）分层配置。

## 延伸阅读

- **源码入口**
  - `src/lib/view/obj/obj-viewer/wn-obj-viewer-types.ts` —— Props、Emitter 与 `WnObjViewerBlockRouter` 类型定义。
  - `src/lib/view/obj/obj-viewer/WnObjViewer.vue` —— `withDefaults`、根空态路障牌与 `TiLayoutTabs` 事件绑定。
  - `src/lib/view/obj/obj-viewer/use-obj-viewer-schema.ts` —— 内置块默认配置、自定义块与动态块解释。
  - `src/lib/view/obj/obj-viewer/use-obj-viewer-layout.ts` —— 标签布局、内置 tab 元数据与 `TabsAspect` 转发。
  - `src/lib/view/obj/obj-viewer/use-wn-obj-viewer.ts` —— 内容可编辑判定、`ContentData`、事件转换与 `blockEventRouter` 路由。
- **相关文档**
  - [WnObjPreview](wn-obj-preview.md) —— 只读内容预览分支与加载规则。
  - [WnObjMeta](wn-obj-meta.md) —— 内置元数据表单的默认字段与 `diff` 事件。
  - [WnObjBrowser](wn-obj-browser.md) —— 目录浏览组合（注意其内部未外接 Viewer 事件）。
  - [标准对象 Meta store](../../../50.stores/std-meta.md) —— 元数据与内容草稿及保存动作。
  - [标准对象列表 store](../../../50.stores/std-list.md) —— 列表选择与当前对象内容 store。
  - [useWnObj](../../../40.features/use-wn-obj.md) —— `loadContent`、`update`、`writeText` 等底层对象接口。
  - [对象模型](../../../10.concepts/04-obj-model.md) —— 元数据、内容与路径分离模型。
  - TiJS 跨库纯文本参考：`tijs/doc/reference/10.concepts/03-event-binding.md`、`tijs/doc/reference/40.features/shared/use-emit-adaptor.md`、`tijs/doc/reference/10.concepts/01-component-model.md`、`tijs/doc/reference/30.components/shelf/ti-block.md`、`tijs/doc/reference/30.components/shelf/ti-layout-tabs.md`。
