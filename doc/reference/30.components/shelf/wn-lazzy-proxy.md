---
title: WnLazyProxy 懒加载代理容器
keywords: [WnLazyProxy, WnLazzyProxy, 懒加载代理容器, 组件, SHELF, 懒加载]
status: draft
---

# WnLazyProxy 懒加载代理容器

## 介绍

`WnLazyProxy` 是默认组件集 `SHELF` 类（`TiComRace.SHELF`，值为 `'SHELF'`）的动态代理容器：按内层 `comType` 从 TiJS 注册表查出目标组件实现（`tiCheckComponent(...).com`），按条件异步加载上下文后合并出内层 `comConf` 并渲染内层 SFC。源码位于 `src/lib/shelf/lazy-proxy/`。默认集合 `src/lib/shelf/index.ts` 以规范键 `WnLazyProxy` 注册进 TiJS 组件表（Map 键 `wn-lazy-proxy`）。`WnLazyProxyInfo` 未声明 `defaultProps`、`exampleProps` 或 `i18n`，`TiComImpl` 包装时对应默认分别为 `'_auto_'`、`[]` 与空语言包。

### 规范名与旧名契约

新代码请统一使用规范名 `WnLazyProxy`（schema `comType` 与推荐 Vue 全局标签一致）。旧拼写 `WnLazzyProxy` 作为过渡兼容别名保留（**deprecated，新代码不建议再写，但既有调用仍可解析**）：

| 使用链路 | 规范路径（推荐） | 旧兼容路径（过渡别名） |
| --- | --- | --- |
| schema / field `comType` | `'WnLazyProxy'`（kebab `'wn-lazy-proxy'` 亦可） | `'WnLazzyProxy'`（kebab `'wn-lazzy-proxy'` 亦可） |
| `tiGetComponent` / `tiCheckComponent` 查询 | `tiGetComponent('WnLazyProxy', '')`、`tiCheckComponent('WnLazyProxy')` | `tiGetComponent('WnLazzyProxy', '')`、`tiCheckComponent('WnLazzyProxy')` |
| Vue 全局模板标签（含 kebab） | `<WnLazyProxy>` / `<wn-lazy-proxy>` | `<WnLazzyProxy>` / `<wn-lazzy-proxy>` |
| 查询返回的 `.name` | `'WnLazyProxy'` | `'WnLazzyProxy'`（旧名反查元数据保留） |

两条链路的注册项都解析到同一个 SFC 引用 `WnLazyProxyInfo.com`（与命名导出 `WnLazyProxy` 全等），旧 `WnLazyProxyInfo.com` 动态 schema/field 路径不依赖 `install`，引用保持不变。

使用全局标签前，需先导入 `@site0/ti-walnut` 根入口（触发 `src/lib/index.ts` 中的 `tiPutComponents` 默认注册与旧键别名注册），再调用 `installTiComponents(app)`。也可以单独执行 `app.use(WnLazyProxyInfo.install)` 或直接 `WnLazyProxyInfo.install(app)`：直接安装会同时注册 `WnLazyProxy` 与 `WnLazzyProxy` 两个 Vue 全局名到同一 SFC。在 TiJS 注册表内部，查询键先经 `kebabCase` 规范化（如 `WnLazzyProxy` → `wn-lazzy-proxy`），再查 Map。本项在 `src/lib/index.ts` 额外向 TiJS Map 写入了一个旧键别名项（`wn-lazzy-proxy`），因此 `tiAllComponents()` / `tiFindComponents()` 枚举结果会比只有规范键时多出一个指向同一 `.com` 的别名项；六个分类默认 `TiComSet` 仍保持 6 组 28 个规范键（shelf 默认集合仍只有 `WnLazyProxy` 一个键），文档清单只对应规范组件 `WnLazyProxy`。TiJS 组件注册与查询机制的通用说明见 `tijs/doc/reference/10.concepts/01-component-model.md`（纯文本跨库路径），本文不重复其默认回退定义。

## 例子

最小 schema（`comType` 用外层规范名 `WnLazyProxy`，内层 `comType` 省略时默认 `TiRoadblock`；也可交给 TiJS 的 block / field 动态组件机制消费）：

```json
{
  "comType": "WnLazyProxy",
  "comConf": {
    "comType": "TiRoadblock",
    "comConf": {
      "text": "延迟内容"
    }
  }
}
```

直接以组件引用方式使用（绕过全局标签，`info.com` 动态路径同样适用）：

```ts
import { WnLazyProxy, WnLazyProxyInfo } from '@site0/ti-walnut';

// 命名导出 SFC 与 info.com 是同一个引用
const innerSfc = WnLazyProxy;
const infoCom = WnLazyProxyInfo.com;

const minimalSchema = {
  comType: 'WnLazyProxy',
  comConf: {
    // 被代理的内层控件及其配置；内层 comType 省略时默认 TiRoadblock
    comType: 'TiRoadblock',
    comConf: { text: '延迟内容' },
  },
};
```

带条件函数加载的配置示例（`needLoadContext` 与当前 `buildComConf()` 结果匹配时才触发 `loadContext`）：

```ts
import type { WnLazyProxyProps } from '@site0/ti-walnut';

const lazyProps: WnLazyProxyProps = {
  comType: 'TiRoadblock',
  comConf: { text: '=label' },
  dynamic: true,
  vars: { label: '初始' },
  needLoadContext: { text: '初始' },
  loadContext: async (vars) => ({ label: '已加载：' + String(vars.label) }),
  // 需要把外层 value 写入内层某个 prop 时显式设 autoValue: 'value'
  autoValue: undefined,
};
```

Vue 全局标签写法（全局注册完成后，内层 `com-type` 可写任意已注册组件类型）：

```xml
<!-- 规范标签（推荐） -->
<WnLazyProxy com-type="TiRoadblock" :com-conf="{ text: '延迟内容' }" />

<!-- 旧拼写别名（兼容保留，新代码不建议再用） -->
<WnLazzyProxy com-type="TiRoadblock" :com-conf="{ text: '延迟内容' }" />
```

## 控件参数

类型定义为 `WnLazyProxyProps = CommonProps & ComRef & { ... }`（见 `src/lib/shelf/lazy-proxy/wn-lazy-proxy-types.ts`）。`CommonProps` 提供 `className?: any` 与 `style?: Vars`；`ComRef` 提供 `comType?: string` 与 `comConf?: Vars | Convertor<Vars, Vars>`。本组件在 Vue 中使用普通 `defineProps<WnLazyProxyProps>()`，没有 `withDefaults`；`WnLazyProxyInfo` 自身也没有 `defaultProps`。无业务必填 Props：最小可运行调用可以只传内层 `comType`（或完全省略）与对象字面量形式的 `comConf`。

### 最小 Props（按用途分组）

- **数据与嵌套**
  - `comType?: string`：被代理的内层组件在 TiJS 注册表中的类型名；省略或为 falsy 时回退为 `'TiRoadblock'`。支持 `Vars` 或函数转换器的 `comConf` 中，最小示例建议直接用对象字面量 `Vars`。
  - `comConf?: Vars | Convertor<Vars, Vars>`：传给内层组件的配置对象；未传时按 `{}` 处理。
  - `value?: any`：外层值；只有配合 `autoValue` 才会写入内层 `comConf`。
  - `vars?: Vars`：上下文变量；在 `dynamic: true` 时作为 `comConf` 表达式解释上下文，同时作为 `loadContext`（函数或命令模板）的入参来源（实际传入 `props.vars ?? {}`）。
- **行为**
  - `autoValue?: string | null`：指定用内层哪个 prop 接收外层 `value`；缺省、`null` 或空串时不注入。
  - `dynamic?: true`：字面量 `true` 的可选开关；为真时按动态表达式模式构建 `comConf`。
  - `needLoadContext?: any`：`AutoMatch` 条件表达式，交给 `Match.parse` 解析；判断目标是当前 `buildComConf()` 产出的内层配置。
  - `loadContext?: string | LoadLazyContext`：异步上下文加载方式。`LoadLazyContext` 类型为 `(ctx: Vars) => Promise<Vars>`；字符串则视为命令模板。
- **外观**
  - `className?: any` / `style?: Vars`：来自 `CommonProps` 的通用类型字段；因已在外层 `defineProps` 中声明，作为 `WnLazyProxy` 顶层 Props 传入时不会进入透传 `attrs`、也不会自动落到内层根元素（如需传给内层样式类名，请放入 `comConf` 并按内层组件对 `className`/`style` 的支持情况使用）。

### 关键默认

- **内层默认组件**：`comType` 未传或为 falsy 时取 `'TiRoadblock'`，并显式经 `tiCheckComponent` 解析（见 `WnLazyProxy.vue` 的 `ProxiedCom` 计算属性）。
- **默认不自动加载**：`needLoadContext` 经 `Match.parse(props.needLoadContext, false)` 解析，未传或 `null` 时匹配器恒为 `false`，即默认不触发上下文加载。
- **默认加载函数不发请求**：未提供有效 `loadContext`（非字符串且 falsy）时，默认函数只把内部 `_com_conf_update` 重置为 `undefined`，不发起网络或 Walnut 请求。
- **配置构建默认非动态**：`dynamic` 未传或为 falsy 时用 `Util.jsonClone`（深拷贝）复制 `props.comConf ?? {}`，不解释 `=...` 表达式；`dynamic: true` 时先用 `_.assign({}, props.vars, _com_conf_update.value)` 浅合并上下文（后加载的 update 同键覆盖 `vars`），再调 `Util.explainObj(ctx, props.comConf ?? {})` 解释 `comConf` 中的表达式。
- **`value` 默认不透传**：`autoValue` 默认 `undefined`，只有 `autoValue` 为真值且 `value !== undefined` 时才写入 `re[props.autoValue] = value`。这与 TiJS `useFieldCom` 默认 `'value'` 的做法不同，不要混淆（详见 `tijs/doc/reference/40.features/field/use-field-com.md`）。

### 真实事件

- **事件声明形态**：`WnLazyProxy.vue` 写的是泛化签名 `defineEmits<{ (event: string, payload: any): void }>()`，编译后的运行时 `emits` 选项为 `undefined`。组件自身没有独立命名的 `load` / `loaded` / `change` 生命周期事件，模板中也没有 `<slot>`；懒加载上下文完成本身不会额外 emit 业务完成事件。
- **转发范围**：监听器表由 `tiCheckComponent(props.comType || 'TiRoadblock').events` 生成（`TiComImpl` 从内层 SFC 的运行时 `.emits` 字段收集）。内层触发这些已声明事件时，回调先打印日志，再以同名、同载荷调用外层 `emit(eventName, payload)` 转发；不在 `TiCom.events` 列表里的事件不会进入这组 `onEvents` 转发器。
- **legacy 双次回调边界（保持现状，未改行为）**：由于外层运行时 `emits` 未声明且 Vue `inheritAttrs` 默认开启，父级传给 `<WnLazyProxy>` 的 `onChange` 等监听函数既作为 attrs 透传到内层 `<component>`，又出现在 `onEvents` 转发中（外层 `emit('change', ...)` 在运行时也会回调该属性监听）。实测内层声明 `emits: ['change']` 且只触发一次 `change`（载荷 `{ v: 7 }`）时，外层父级的 `onChange` 回调会被调用 **2 次**（两次载荷均深等于 `{ v: 7 }`），而组件内部的 `console.log` 只执行 **1 次**。为满足公开行为兼容约束，本仓库未修改该 SFC 行为；直接监听懒代理外层事件时请注意这一现状。

### 宿主副作用

- **控制台日志**：每次经 `onEvents` 转发的子组件事件，都会先向宿主控制台执行 `console.log('WnLazyProxy [' + eventName + ']', payload)`（模板字符串 `` `WnLazyProxy [${eventName}]` ``），再触发外层转发。
- **立即 watch 与错误链路**：setup 阶段立即执行 `{ immediate: true }` 的 watch：用 `needLoadContext(ProxiedCom.value.comConf)` 判断——判断目标是当前 `buildComConf()` 产出的内层 `comConf`（已包含 `autoValue` 注入结果）。匹配时才 `await loadContext()`。watch 回调内的 `await loadContext()` 没有 `try/catch` 包裹，加载 reject 会直接进入 Vue 异步错误处理链路。
- **字符串 `loadContext` 走宿主 Walnut 请求**：当 `loadContext` 是字符串时，用 `Tmpl.parse(props.loadContext)` 编译模板，以 `props.vars ?? {}` 为上下文渲染出命令文本，再调用 `Walnut.exec(cmdText, { as: 'json' })`——即会通过宿主 Walnut 客户端向服务端发送命令请求，依赖宿主的网络、登录会话与服务端权限。仅当返回值 truthy 时才写入 `_com_conf_update.value`，falsy 返回保留旧 update 值。
- **函数 `loadContext` 入参**：当 `loadContext` 为函数时，调用并 `await` `loadContext(props.vars ?? {})` 把返回值写入 `_com_conf_update.value`。注意字符串模板与函数两种自定义 `loadContext` 收到的入参都是 `props.vars ?? {}`（不是合并了上一次 update 的上下文）。
- **状态归属与重跑**：`_com_conf_update` 在每次调用 `useLazyProxy(props)` 时新建独立 `ref`，不是模块级共享单例；但 `WnLazyProxy.vue` 中 `_lazy = computed(() => useLazyProxy(props))` 会在其读取的响应式依赖变化时重跑工厂，产生新的 `loadContext` 函数引用并再次触发上述 watch 判断。
- **内层渲染方式**：模板只通过 `<component :is="ProxiedCom.comType.com">` 渲染注册表中的 `info.com` SFC 引用，不要求内层组件另外做过 Vue 全局注册。内层 `TiRoadblock` 的行为见 `tijs/doc/reference/30.components/view/ti-roadblock.md`。

## 总结

- 规范名统一为 `WnLazyProxy`：`comType: 'WnLazyProxy'`、`<WnLazyProxy>`（含 `<wn-lazy-proxy>`）与 TiJS 查询三处一致；旧拼写 `WnLazzyProxy`（含 `wn-lazzy-proxy`）在 Vue 全局标签、`tiGetComponent`/`tiCheckComponent` 查询和存量 schema `comType` 中继续可解析，两者共享同一 `WnLazyProxyInfo.com`。
- `WnLazyProxyInfo.name` 规范化为 `'WnLazyProxy'`，旧名查询项 `.name` 保留 `'WnLazzyProxy'`；六个默认 `TiComSet` 仍为 6 组 28 键，TiJS 全局 Map 中多出的 `wn-lazzy-proxy` 别名项是有意保留的兼容注册表别名。
- 本篇六要素（职责、最小 Props、关键默认、真实事件、宿主副作用、源码与相邻链接）已对照当前源码核对，但异步错误矩阵与完整业务联调未穷举，按全量核验程度保持 `status: draft`。

## 延伸阅读

- **源码入口**
  - `src/lib/shelf/lazy-proxy/wn-lazy-proxy-index.ts` —— `COM_TYPE`/`LEGACY_COM_TYPE` 常量、双标签 `install` 与 `WnLazyProxy`/`WnLazyProxyInfo` 导出。
  - `src/lib/shelf/lazy-proxy/wn-lazy-proxy-types.ts` —— `WnLazyProxyProps` 字段定义与 `LoadLazyContext` 类型签名。
  - `src/lib/shelf/lazy-proxy/WnLazyProxy.vue` —— 动态组件 `:is` 渲染、`onEvents` 事件转发、`console.log` 与立即条件加载 watch。
  - `src/lib/shelf/lazy-proxy/use-lazy-proxy.ts` —— `Match` 判断、默认/命令模板/函数三种 `loadContext` 与 `buildComConf` 合并规则。
  - `src/lib/shelf/index.ts` —— shelf 默认 `TiComSet` 的规范键 `WnLazyProxy` 与模块导出。
  - `src/lib/index.ts` —— 根入口的 `tiPutComponents` 默认集合注册及旧键 `WnLazzyProxy` 注册表别名。
- **相关文档**
  - [组件总目录](../../README.md) —— 查看同分类其他容器与组件清单。
  - [组件注册模型](../../10.concepts/02-component-registration.md) —— `TiComInfo` 注册、schema 动态组件与 Vue 全局标签两条安装链。
