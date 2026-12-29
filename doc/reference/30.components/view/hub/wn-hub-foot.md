---
title: WnHubFoot Hub 底部状态与提示区
keywords: [WnHubFoot, 底部状态栏, FootPart, tipMakers, 动态事件, Hub]
status: draft
---

# `WnHubFoot` Hub 底部状态与提示区

## 介绍

`WnHubFoot` 是配置面较宽的底部状态条，注册名与 schema `comType` 均为 `WnHubFoot`，`TiComRace` 为 `VIEW`，源码目录为 `src/lib/view/hub/hub-foot/`。它把一组组配置（`parts`）渲染成底部区块：既可以直接显示文本/图标/管道格式化后的值，也可以对特殊分组自动展示全局视图名与选中数量，并把点击转换成**动态事件、回调函数或剪贴板复制**。Hub 区域搭配见 [组件总目录](../../README.md)。

使用边界与前置条件（使用前必读）：

- **默认点击视图项不会自动切换视图**：默认 `view` 分组配置了字符串 `action: "show:hub:view"`，点击它只是向外发出名为 `show:hub:view` 的事件并带条目载荷，组件自己不切换 `viewName`、不发路由跳转；宿主必须监听处理。
- **提示功能依赖 `TI_TIP_API_KEY` 注入**：组件 `setup` 中 `inject(TI_TIP_API_KEY)`（`src/lib/view/hub/hub-foot/WnHubFoot.vue:17`）并以非空断言传给内部逻辑；默认分组自带多个 `tip`，渲染 `_parts` 时会调用 `_tip_api.addTip(...)`，卸载或重算清旧提示时调用 `_tip_api.removeTip(...)`。宿主必须提供有效的提示 API（参考宿主提供 `TI_APP_TIPS.api`，见下文例子），否则使用默认 `parts` 会报错。除了 `addTip/removeTip` 注入外，真实 DOM 上提示气泡显示由宿主开启 TiJS 文档提示监听（参考宿主使用 `TI_APP_TIPS.watchDocumentForTips`）。
- **事件名是动态的，不是固定 `click`/`change`**：`WnHubFootEmitter` 是 `(event: string, item: DisplayFootPartItem) => void`（`src/lib/view/hub/hub-foot/wn-hub-foot-types.ts:10-12`）。写字符串 `action` 就发同名事件；宿主模板可用 `@事件名` 或 `v-on` 监听，未监听则无人接收。
- **默认分组 `type` 含源码断言写法**：`FootPartType` 类型声明为 `'default' | 'selection' | 'view'`，但默认第一组对象在源码里写的是 `type: "info"` 并用 `as FootPart[]` 断言（`WnHubFoot.vue:33-34,87`），因此 DOM 上第一个 `<section data-type="info">` 的 `data-type` 是 `"info"` 而不是 `"default"`。
- **`part.suffix` 当前不在模板渲染**：`buildPart` 把 `part.suffix` 放进了 `DisplayFootPart`，但模板只渲染了 `part.icon`、`part.text` 与条目的图标/文字/`value`/`suffix`（`WnHubFoot.vue:136-155`），分组级 `suffix` 写了不会出现在 DOM 中。条目级 `item.suffix` 正常渲染。
- **无插槽、无 `CommonProps` Props**：模板无 `<slot>`；`WnHubFootProps` 不继承 `CommonProps`，根节点 `style` 只绑定 `align` 转换出的 `justify-content`（`WnHubFoot.vue:29-30,96-100,130`）。

## 例子

### 默认底部条：接 `show:hub:view` 与提供提示 API

默认 `parts` 包含三组内容（`WnHubFoot.vue:31-87`）：

1. `type: "info"`（图标 `"zmdi-cloud-outline"`）：7 个条目，分别绑定 `=G.currentObj.id`（带 `$ELLIPSIS` 管道与 `OBJ-INFO` 提示）、`c`（创建者）、`ct`（创建时间，`$TIME_TEXT` + `DT-UTC=Created On`）、`lm`（修改时间，`$TIME_TEXT` + `DT-UTC=Modified On`）、`tp`（类型，图标按对象动态计算 + `OBJ-TSMS`）、`md`（权限，`$MOD_STR` + `OBJ-MD`）、`len`（大小，`$SIZE_TEXT` + `OBJ-TSMS`）。这些条目均无 `action`，点击复制显示值、Ctrl 点击复制裸值。
2. `type: "view"`（`align: "flex-end"`、`flex: "1 1 auto"`、`action: "show:hub:view"`）：显示全局 `viewName`（空值回退 `"---"`），点击发出 `show:hub:view`。
3. `type: "selection"`（图标 `"zmdi-mouse"`、`flex: "0 0 auto"`）：显示 `selectedRows ?? 0` 计数与 `i18n:wn-hub-foot-selected` 文本，无默认 `action`（点击复制计数文本）。

下面示例提供提示 API 并接管默认视图事件。示例只演示组件接线与本地状态，实际 `currentObj`/`selectedRows` 通常由列表查询与选择逻辑写入全局状态（可参考 [useGlobalStatus](../../../40.features/use-global-status.md)）。

配套 `<script setup lang="ts">` 逻辑：

```ts
import { provide } from "vue";
import { TI_APP_TIPS, TI_TIP_API_KEY } from "@site0/tijs";
import {
  WnHubFoot,
  getGlobalStatus,
  type DisplayFootPartItem,
} from "@site0/ti-walnut";

provide(TI_TIP_API_KEY, TI_APP_TIPS.api);

const g = getGlobalStatus();
g.setData({ viewName: "wall", selectedRows: 2, currentObj: { id: "obj-demo-1", tp: "txt" } });

function onShowView(raw: unknown) {
  const item = raw as DisplayFootPartItem;
  // 组件只发事件；视图切换与业务动作由宿主处理
  g.setData({ viewName: item.rawValue === "wall" ? "table" : "wall" });
}
```

对应模板（`xml` 片段，放入 `<template>`）：

```xml
<WnHubFoot align="flex-start" @show:hub:view="onShowView" />
```

### 自定义 parts：三种 action 与自定义提示 maker

- **同一配置条目的三种 `action` 对照**（互斥优先级：先看字符串、再看函数、最后才复制）：
  - `action: "inspectFoot"`（字符串）：点击执行 `emit("inspectFoot", displayItem)` 后立即 `return`，**不复制也不执行本地修改**。宿主监听该事件名接收 `DisplayFootPartItem`（冒号事件名如 `show:hub:view` 也同理）。
  - `action: (item) => { ... }`（函数）：点击直接同步调用 `it.action(it)`（不 `await`）后立即 `return`，不 emit、不复制；回调内抛错不由组件捕获。
  - 不写 `action`：左键普通点击复制 `it.value`（**管道后的显示值**）；按住 Ctrl 左键点击复制 `it.rawValue`（**管道前裸值**）——两者只差 `event.ctrlKey` 一个条件（`WnHubFoot.vue:113-120`）。
- 下面示例演示自定义 maker 与三种 `action` 条目并存。自定义 `parts` 完全替换默认三组（不合并默认项）。

配套 `<script setup lang="ts">` 逻辑：

```ts
import { provide } from "vue";
import { TI_APP_TIPS, TI_TIP_API_KEY } from "@site0/tijs";
import {
  WnHubFoot,
  getGlobalStatus,
  type DisplayFootPartItem,
  type FootPart,
  type WnHubFootProps,
} from "@site0/ti-walnut";

provide(TI_TIP_API_KEY, TI_APP_TIPS.api);

const g = getGlobalStatus();
type TipMakerMap = NonNullable<WnHubFootProps["tipMakers"]>;

const tipMakers: TipMakerMap = {
  "ENV-NOTE": (ctx, value, rawValue, title) => ({
    comType: "TiLabel",
    comConf: { text: `${title || "提示"}: ${String(value ?? rawValue ?? "")} @ ${String(ctx.G.viewName ?? "-")}` },
  }),
};

const parts: FootPart[] = [
  {
    type: "default",
    text: "自定义状态",
    align: "flex-start",
    items: [
      { text: "自定义提示", value: "v1", tip: "ENV-NOTE=当前值" },
      { text: "发事件项", value: "事件", action: "inspectFoot" },
      { text: "回调项", value: "回调", action: (it: DisplayFootPartItem) => g.setData({ viewName: String(it.rawValue || "回调") }) },
      { text: "复制项", value: "复制我" },
    ],
  },
];

function onInspectFoot(raw: unknown) {
  const item = raw as DisplayFootPartItem;
  g.setData({ viewName: String(item.value || "已查看") });
}
```

对应模板（`xml` 片段，放入 `<template>`）：

```xml
<WnHubFoot :parts="parts" :tip-makers="tipMakers" @inspectFoot="onInspectFoot" />
```

## 控件参数

### 数据

- **类型导出边界**：`WnHubFootProps`、`FootPart`、`FootPartItem`、`DisplayFootPartItem` 均从包根导出；`HubFootTipsProps` 与 `FootTipMaker` 定义在 `use-hub-foot-tips.ts` 且未从包根导出（公共导出基线核对确认），自定义提示 map 的类型可用 `NonNullable<WnHubFootProps["tipMakers"]>` 推导。
- **`parts`（`FootPart[]`，可选，默认三组默认配置）**：传入后**整体替换**默认三组，不做数组合并。`FootPart` 字段（`src/lib/view/hub/hub-foot/wn-hub-foot-types.ts:23-37`）：
  - `type?: 'default' | 'selection' | 'view'`：决定特殊内建项生成；缺省按 `"default"` 处理（`use-hub-foot.ts:105`）。
  - `icon?: IconInput | (() => IconInput)`：分组图标；函数形式调用时**不传参数**（`use-hub-foot.ts:116-122`）。
  - `text?: string`：分组标题文本，模板经 `I18n.text(part.text)` 渲染。
  - `align?: FlexAlignment`、`flex?: string`、`style?: Vars`：分组 `<section>` 样式来源（`{ justifyContent: part.align, flex: part.flex }` 与 `part.style` 合并，`use-hub-foot.ts:108-111`）。
  - `suffix?: string`：当前模板未渲染（见开头边界）。
  - `items?: FootPartItem[]`：自定义条目列表；**任何 `type`** 的 part 都会在特殊内建项之后继续追加 `part.items`（`use-hub-foot.ts:150-156` 是独立 `if`，不是 `else if`）。
  - `action?: string | ((item: DisplayFootPartItem) => void)`：分组动作，**只被拷贝给 `selection`/`view` 自动生成的内建条目**（`use-hub-foot.ts:134,145`），**不会自动赋给 `part.items` 里的自定义条目**（实测自定义条目未写 `item.action` 时点击走复制而非 `part.action`）。
- **`FootPartItem`（`wn-hub-foot-types.ts:41-64`）**：在 TiJS `ValuePipeProps` 之上扩展，常用字段：
  - `value?: string`：值表达式或字符串。仅当 `re.value` 为真值时才经 `Util.explainObj(ctx, re.value)` 求值并同时写入 `rawValue`，随后若 `re.value` 为真值再过 `useValuePipe(item)` 管道得到显示值 `value`；`ctx` 为 `{ G: 全局状态 Data 快照, session: 当前会话数据 }`（`use-hub-foot.ts:45-48,80-89`）。因此 `rawValue` 是**管道前**的求值结果，`value` 是**管道后**显示结果；`value` 为空时 `rawValue` 未被显式赋值（保持 `undefined`）。
  - `icon?: IconInput | ((ctx) => IconInput)`：条目图标；函数形式接收上述 `ctx`（`use-hub-foot.ts:70-77`）。
  - `text?: string`、`suffix?: string`、`style?: Vars`：条目文本/后缀/内联样式（文本经 `I18n.text`）。
  - `tip?: Partial<TipBoxProps> | string`：提示配置，见「行为」提示规则。
  - `action`：条目级点击动作，优先级高于无动作复制分支。
- **渲染条件**：条目只有在 `it.text || !_.isNil(it.value) || it.suffix || (it.icon && !_.isNil(it.tipId))` 为真时才渲染 `<dl>`（`WnHubFoot.vue:141-148`）；完全空白的条目即使配置了也不会产生可点击 DOM。条目根 `<dl>` 的点击绑定是 `@click.left`（左键）。

### 行为

- **`align`（`FlexAlignment`，默认 `"flex-start"`）**：通过 `TopStyle` 写到根 `<div class="wn-foot">` 的 `justify-content`（`WnHubFoot.vue:96-100,130`）。
- **特殊分组 `selection`**：内建项 `value` 与 `rawValue` 均为 `[selectedRows ?? 0].join("")`，`text` 为 `"i18n:wn-hub-foot-selected"`（`use-hub-foot.ts:125-136`）。
- **特殊分组 `view`**：内建项 `value` 与 `rawValue` 均为 `viewName ?? "---"`（空串 `""` 不会被 `??` 替换），`action` 取 `part.action`（默认组即 `"show:hub:view"`）（`use-hub-foot.ts:138-148`）。
- **点击分发 `onClickItem(it, event)` 优先级**（`WnHubFoot.vue:102-125`，左键点击触发）：
  1. `_.isString(it.action)`：`emit(it.action, it)` 后 `return`。
  2. `_.isFunction(it.action)`：`it.action(it)` 后 `return`。
  3. 以上皆无：`event.ctrlKey` 为真复制 `it.rawValue`，否则复制 `it.value`；随后按 `data-item-key` 找元素并 `Be.BlinkIt`。复制使用 TiJS `Be.Clipboard.write`，其浏览器权限失败处理由 TiJS 负责（组件未 `await` 该写入调用）。
- **条目展示结构**：`DisplayFootPartItem` 额外补入 `index`、`itemKey`（`` `${part.uniqKey}-item-${index}` ``，`part.uniqKey` 为 `` `part-${partIndex}` ``）与 `type`（来自配置，缺省回退见源码展开属性）、`rawValue`、可选 `tipId`（`wn-hub-foot-types.ts:75-82`、`use-hub-foot.ts:63-68`）。自定义 `value` 在事件回调里读到的是**管道后**字符串，`rawValue` 是管道前结果（未给 `value` 的 `selection`/`view` 内建项两者都是已生成文本）。
- **提示（`tip`）与 `tipMakers` 规则**（`src/lib/view/hub/hub-foot/use-hub-foot-tips.ts:37-85`）：
  - 内置 4 个 maker 键：`DT-UTC`、`OBJ-TSMS`、`OBJ-MD`、`OBJ-INFO`；`props.tipMakers` 经 `_.assign(_makers, props.tipMakers)` 合并，**同名自定义 maker 覆盖内置实现**。
  - `tip` 为空（falsy）或 `rawValue` 为 `null`/`undefined`（`_.isNil`）时不生成提示（`use-hub-foot-tips.ts:61-63`）。
  - 字符串 `tip`：按 `tip.split('=')` 取前两个元素 `[func_name, title]` 查找 maker；找不到打印 `console.warn('TipMaker ... not found!')` 并返回 `undefined`（不注册提示）。找到则调用 `make(ctx, value, rawValue, title)`——例如 `"DT-UTC=Created On"` 把 `"Created On"` 作为第 4 个 `title` 参数传入；`=` 多于一个时只取前两段，后续段被丢弃。maker 返回值若 truthy 才 `addTip` 并记录 `tipId`。
  - 对象 `tip`：视为 `Partial<TipBoxProps>` 模板，执行 `Util.explainObj({ ...ctx, value, rawValue }, tip)` 展开后返回 `TipBoxProps`。
  - 重算与卸载清理：每次 `_parts` 重算会先 `removeTip` 移除旧 `_tip_ids` 再生成新提示；组件卸载时若 `_tip_ids` 非空也会 `removeTip`（`use-hub-foot.ts:50-54`、`WnHubFoot.vue:20-24`）。
- **内置四个 tip maker 各自输出**（均返回 `comType: "TiHtmlSnippet"` 形式的 `TipBoxProps`，`rawValue` falsy 时均直接返回 `undefined`）：
  - `DT-UTC`（`tip-maker-DT-UTC.ts:13-102`）：`rawValue` 为数字时按毫秒 `new Date(rawValue)`，否则 `new Date(rawValue + 'Z')`（按无时区字符串当 UTC 处理）。表格行列出显示值、UTC、local、会话时区、数据库原值、浏览器 `Date`、绝对毫秒；仅当 `value` 非空且 `session.env.TIMEZONE` 匹配 `^(GMT|UTC)([+-]\d{1,2})$` 时才格式化 UTC 与会话本地时间，否则 `localTime` 为 `"---"`，时区显示 `TIMEZONE ?? "---"`。
  - `OBJ-TSMS`（`tip-maker-OBJ-TSMS.ts:11-72`）：从 `ctx.G.currentObj` 取 `mime/tp/sha1/len` 与 `Icons` 图标，输出对象类型、MIME、SHA1、大小（`len` 后拼 `Bytes`）四行 HTML 表格。
  - `OBJ-MD`（`tip-maker-OBJ-MD.ts:4-71`）：调用 `Alg.parseObjMode(value)`（传入的是管道后的 `value`）解析权限模式，输出十进制、八进制、码值、owner、group、other 六行表格。
  - `OBJ-INFO`（`tip-maker-OBJ-INFO.ts:15-182`）：遍历 `ctx.G.currentObj` 字段，标准字段键（`id/nm/title/icon/thumb/race/tp/mime/len/sha1/ct/lm/expi/c/g/m/md/d0/d1`）按固定顺序逐行列出，非标准字段收集为 JSON5 `<pre>` 文本（显示时把 `passwd`/`salt` 值显示成 `"******"`，长字符串截断显示），并在 `<pre>` 上挂一个复制按钮。**注意：该复制按钮的点击 handler 复制的是 `JSON.stringify(obj, null, 2)` 完整原对象 JSON，并未剔除 `passwd`/`salt`**（`tip-maker-OBJ-INFO.ts:168-177`）；介意敏感字段落剪贴板的宿主应避免在公共屏幕场景使用含此类字段的 `currentObj` 或自定义关闭该提示。

### 外观

- 无 `CommonProps` Props；样式来自 `src/lib/view/hub/hub-foot/wn-hub-foot.scss`（scoped 引入），根 `justify-content` 由 `align` 决定。分组与条目的细粒度外观由 `part.style`/`part.align`/`part.flex` 与 `item.style` 提供。

### 回调

- `FootPart.action` 与 `FootPartItem.action` 可传回调函数 `(item: DisplayFootPartItem) => void`（同步调用、未 `await`，不是标准组件 Props 顶层回调列表之外的隐藏 emit）。

### 嵌套

- 无 Vue 插槽；提示框内部通过 `comType: "TiHtmlSnippet"` 等 `TipBoxProps` 渲染由 TiJS 提示机制负责。

### 事件

- **动态事件 `(event: string, item: DisplayFootPartItem)`**：仅当点击条目 `it.action` 为字符串时触发，`emit(it.action, it)` 恰好一次，payload 为该条目的 `DisplayFootPartItem`（含 `value`、`rawValue`、`itemKey` 等）；其余分支均不 emit。没有固定名字的 `change`、`click` 或 `select` 事件。
- **模板监听函数的参数类型写法**：由于 Emitter 是宽字符串事件 `(event: string, item: DisplayFootPartItem) => void`，`vue-tsc` 为模板监听函数推导的期望类型是 `(...args: unknown[]) => any`；直接写 `(item: DisplayFootPartItem)` 会报 `TS2322`（`unknown` 不能逆变为 `DisplayFootPartItem`）。因此模板监听函数第一个参数写 `unknown`（如上面例子的 `function onShowView(raw: unknown)`），在函数体内再断言或收窄为 `DisplayFootPartItem`（上方示例均已通过 strict `vue-tsc` 验证）。

## 总结

`WnHubFoot` 的核心模型是“共享全局状态/会话 → `Util.explainObj` 与管道求值 → 按 `action` 类型分流成动态事件、函数回调或剪贴板复制”。使用前确认宿主已注入 `TI_TIP_API_KEY` 并监听你配置的字符串事件（尤其是默认的 `show:hub:view`）；需要修改分组后缀或覆盖内置提示时，注意 `part.suffix` 未渲染、`part.action` 只传给内建特殊项、`part.items` 会追加到特殊组后面这几处源码现状。

## 延伸阅读

- **源码入口**
  - `src/lib/view/hub/hub-foot/wn-hub-foot-index.ts` —— 注册名、`race`、`install` 与 i18n 文案键。
  - `src/lib/view/hub/hub-foot/wn-hub-foot-types.ts` —— `WnHubFootProps`、`FootPart`、`FootPartItem`、`DisplayFootPartItem` 与动态 Emitter。
  - `src/lib/view/hub/hub-foot/WnHubFoot.vue` —— 默认三组配置、`align`、点击三分支与 `<dl>` 模板。
  - `src/lib/view/hub/hub-foot/use-hub-foot.ts` —— 求值上下文、管道、`rawValue`/`value` 与特殊分组构建。
  - `src/lib/view/hub/hub-foot/use-hub-foot-tips.ts` —— 内置 maker 合并、字符串/对象 `tip` 解析与 `tipMakers` 覆盖。
  - `src/lib/view/hub/hub-foot/tip-maker/tip-maker-DT-UTC.ts`、`tip-maker-OBJ-TSMS.ts`、`tip-maker-OBJ-MD.ts`、`tip-maker-OBJ-INFO.ts` —— 四个内置提示框生成器实现。
  - `src/lib/_features/use-global-status.ts`、`src/lib/_store/use-session.store.ts` —— Foot 读取的全局对象/视图/选择计数与会话来源。
- **相关文档**
  - [组件总目录](../../README.md) —— Hub 组合区域导航与共享状态责任。
  - [WnHubSky](wn-hub-sky.md)、[WnHubSideNav](wn-hub-side-nav.md)、[WnHubSession](wn-hub-session.md) —— Hub 其他区域组件。
  - [useGlobalStatus](../../../40.features/use-global-status.md) —— `currentObj`/`selectedRows`/`viewName` 所在全局状态及 `autoReset` 范围。
  - [会话与认证 stores](../../../50.stores/session-auth.md) —— Foot 提示上下文中的 `session` 数据结构来源。
