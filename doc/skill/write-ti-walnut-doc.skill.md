# 编写 Ti Walnut 文档（write-ti-walnut-doc）

> 通用写作方法论（现行）：先读 `wn-cookbook/doc/20.computer-science/software-engineering/writing/how-to-write-document.md`（相对 site-zero 工作区根的纯文本逻辑路径，已核该文件存在且标注「状态：现行 · 复核 2026-12-24」；跨仓库引用不加 `./` 或 `../` 前缀，也不强做跨仓 Markdown 链接）。核心取舍：按读者理解顺序组织主干、覆盖数据/删除等危险后果放在操作说明**之前**、讲接口先给完整实例再逐字段解释、精简要整块删而非把句子压短。
>
> 任务：在 `doc/reference/` 下新增或修订文档。先判断内容归属，再从源码抽取事实，最后同步索引并执行检查。

## 第 0 步：判断文档归属

一篇文档只回答一类问题，不要混型：

| 内容 | 位置 |
| --- | --- |
| 安装、引导、第一个可运行场景 | `doc/reference/00.start-here/` |
| 跨模块机制与设计边界 | `doc/reference/10.concepts/` |
| `src/core/` 的服务与工具 | `doc/reference/20.core/` |
| 一个注册组件的 Props、Events、示例 | `doc/reference/30.components/<分类>/` |
| `src/lib/_features/` 的 composable | `doc/reference/40.features/` |
| `src/lib/_store/` 的响应式数据模型 | `doc/reference/50.stores/` |
| 仓库工程流程 | `doc/reference/101.dev/` |
| 面向 Agent 的可复用执行套路 | `doc/skill/` |
| 阶段性笔记、踩坑与待办 | `doc/note/`（不发布） |

新增主题优先归入已有分区。确需新增顶层分区时，先与维护者确认。

### 0.1 参考手册与概念篇口径

- **`doc/reference/` 是面向二次开发者与 AI Agent 的正式参考手册**：`README.md` 给分区导航，`INDEX.md` 是按篇名/关键词直达的总索引，`SOURCEMAP.md` 是源码反查文档的映射，`30.components/README.md` 是默认注册组件的**唯一全量清单**。除组件总目录外，其他页面只链相关组件，不复制全量清单。
- **概念篇（`10.concepts/`）只讲跨模块机制、共享模型与设计边界**：依次写「要解决的问题」「解决思路」「关键细节」「主要代码入口」「延伸阅读」，优先用 ASCII 图与数据流说明原理，只给少量主入口链接；**不在概念篇罗列全量组件清单、不堆 Props/Events 参数表**。具体参数契约归 `30.components/` 组件篇（以及对应的 feature/store 专篇）。
- **跨库共享内容只链接、不复制**：TiJS 通用机制引用工作区根相对的纯文本反引号路径（例如 `tijs/doc/reference/10.concepts/01-component-model.md`），目标必须真实存在；检查器会拒绝带 `./`、`../` 的写法或 Markdown 链接形式。

## 1. 通用事实规则

1. **以当前 `src/` 为准。** Props、Events、默认值、命令、返回结构与行为边界必须能从源码定位；禁止凭印象或从其他库复制。
2. **TiJS 的通用机制不重复写。** 组件注册、共享 Props、字典基础模型等只说明 Ti Walnut 的扩展点，并用反引号纯文本引用 TiJS 文档，形如 `tijs/doc/reference/10.concepts/01-component-model.md`（相对 site-zero 工作区根逻辑路径，无 `./`、`../` 前缀，不写 `[标题](tijs/...)` 或 `[标题](../tijs/...)`，目标文件须存在）。
3. **Walnut 后端语义不重复写。** 命令完整语法、对象存储和权限模型属于 Walnut 后端文档；本库只写前端如何调用、如何处理结果。
4. **清单唯一。** 组件全量清单只维护在 `30.components/README.md`；其他页面只列相关组件，不复制全量清单。
5. **草稿诚实，不无差别降级。** 页面已建最小使用契约但尚未做完源码逐项核对、示例 smoke 或真实交互核验时保持 `status: draft`，并在「介绍」如实写清已核什么、未核什么；完成 §3.3.1 全部适用项后才改 `done`。规范升级或批量治理时**保留诚实 `draft`**：不把未核页面批量升 `done`，也不把诚实保持 `draft` 的页面当作检查失败或无差别改成其他状态。
6. **示例可运行优先于与坏注册表示例逐字一致。** `*-index.ts` 的 `defaultProps`/`exampleProps` 可能过期或本身类型/取值错误（例如把字符串 `""` 当默认 Props）；文档示例以**当前 `src/` 实际接线 + 可编译可挂载**为准，绝不为了「与注册表源例逐字一致」照抄坏例。发现源例本身错误时：在本任务主责/授权范围内先修正源例并同步文档；超出主责则列出精确文件/行与修法移交规划者协调，同时在文档写明现状与正确用法。
7. **中文叙述。** 类型、Props、事件、命令、路径保持英文原样；代码注释使用中文。

## 2. front-matter 与正文

`doc/reference/` 下每篇都必须包含：

```yaml
---
title: WnObjBrowser 对象浏览器
keywords: [WnObjBrowser, 对象浏览器, WnObj, browser, view]
status: draft
---
```

- `title` 与正文 H1 呼应（标题含组件/API 名与中文主题词）。
- `keywords` 使用行内数组，**5–12 个**：同时覆盖 API/组件/Prop 名、用户任务同义词与中英文俗称/别名，不堆无关词。新建与本次修订 front-matter 的篇目满足 5–12；历史遗留少于 5 个但本次未改 front-matter 的页面不跨主责强改。
- `INDEX.md` 中组件篇行格式为 `- [<组件名>](30.components/<相对路径>)：<一句话说明>；关键词：kw1, kw2`（先去掉说明末尾句号再加分号后缀），`关键词` 后列表与 front-matter `keywords` **逐项、顺序完全一致**；其他篇目若在 `INDEX.md` 行带 `关键词：` 后缀也必须一致（`check-docs.mjs` 对组件行强制检查后缀存在并对所有带后缀行核对一致性）。
- `status` 只能是 `draft | done | deprecated`。
- 源码路径放正文末尾「延伸阅读」，不要扩展 front-matter 字段。

正文末尾固定设置：

```markdown
## 延伸阅读

- **源码入口**
  - `src/...` —— 一句话说明读取目的。
- **相关文档**
  - [相关篇目](relative.md) —— 一句话说明关联点。
```

## 3. 各类型模板

### 3.1 概念篇

依次写「要解决的问题」「解决思路」「关键细节」「主要代码入口」「延伸阅读」。优先用 ASCII 图说明分层与数据流，不堆完整 API 清单。

### 3.2 core 篇

依次写「职责」「主要 API」「典型用法」「注意事项」「延伸阅读」。命令示例必须能从实现中核对；不要把未实际执行的服务端输出写成真实结果。

### 3.3 组件篇

源码阅读顺序固定为：

1. `*-index.ts`：注册名、`race`、默认配置与示例；
2. `*-types.ts`：Props 与 Emitter；
3. `*.vue`：`withDefaults`、实际事件接线与插槽；
4. `use-*.ts` / `support/`：行为边界和异步流程。

正文使用「介绍」「例子」「控件参数」「总结」「延伸阅读」。参数按数据、行为、外观、回调、嵌套、事件分组，使用无序列表，不使用宽大的 Props/Events 表。Vue 标签代码块统一标为 `xml`。

注册目录与 `TiComRace` 不一致时，两者都要如实说明。例如 `WnObjTitle` 位于 `src/lib/input/` 但 `race` 是 `VIEW`；`WnObjCrumb` 位于 `src/lib/action/` 但 `race` 是 `TILE`。除 `race` 外，组件篇「介绍」还要写清：默认分组 `TiComSet` 键、schema `comType`（`COM_TYPE`）、全局 Vue 注册名（`install` 里的 `app.component(...)` 实参）以及单独 `Info.install` 与 `tiPutComponents` 默认注册的差异。

#### 3.3.1 `done` 行为接线检查表（升 `done` 前逐项核对；不适用项写 N/A 与理由）

只有下面各组全部核对且有证据（源码位置 + 测试/编译/挂载结果）时才标 `status: done`；任一项未做或存疑就保持 `draft` 并在正文写明缺口：

- [ ] **Props 类型、默认值与真实消费**：`props` 声明（含继承/Omit/Pick）与 `withDefaults` 运行时默认值逐项核对（发现 JSDoc `@default` 与 `withDefaults` 不一致要写明以运行时为准）；确认模板/`computed`/`watch`/hook 是否**真的读取**该 Prop（类型继承但模板未绑定的要写明不生效）；初始值 Props 是只初始化一次还是响应式同步；默认值工厂是否每次新建实例；Props 是否已声明导致 `attrs` 剥离。
- [ ] **Events emit / 转发 / fallthrough**：`defineEmits` 声明的每个事件都找到实际 `emit(...)` 调用点（或明确写「声明了但当前未发」且标 `draft`/按缺陷移交）；核对触发条件、守卫、次数与先后顺序、载荷结构与单位（如宽松 `==` 回查、`null` 回退）；子组件事件是**向上转发**还是仅内部消费（不向外发要明确写）；是否发 `update:*` 支持 `v-model`；未声明的原生 DOM 监听器（如 `@click`）是否按 `inheritAttrs` 落到根节点。若文档承诺的事件源码根本不发，不能只改文档粉饰，须按公开契约缺陷流程处理。
- [ ] **插槽与渲染接线**：逐个核对具名插槽与默认插槽是否真实有 `<slot>` 出口、在 DOM 树什么位置；默认插槽不存在时写明传入默认内容不渲染；内部子组件插槽是否透传（未透传则 `TiCrumb` 的 `head`/`tail` 这类插槽外部传不进来）。
- [ ] **示例 smoke**：文档每个 Vue 示例（完整 `.vue` 提取）与 `ts` 代码块已做编译检查（临时 tsconfig 用相对 `include`，先 `tsc --listFilesOnly` 或 Compiler API 确认命中文件数符合预期且 `> 0`，再跑 `vue-tsc --noEmit`，0 诊断）；最小 JSON 示例可被 `JSON.parse` 解析且字段真实存在；能做挂载/SSR smoke 的已实际跑过（SSR 用纯 TS `h()` 渲染，不用字符串 `template`），写明 mock 了什么外部依赖；未跑真实浏览器交互时如实说明。
- [ ] **危险 / 异步 / 清理语义**：默认是否会删除/覆盖远端数据、写票据、跳路由或触发其他不可逆副作用（放在示例与操作说明之前讲）；网络请求 Promise 默认 resolve/reject 条件、错误是否被内部 catch + `Alert` 吞掉而不对外 reject、是否发成功/失败事件；定时器（`setInterval`/`setTimeout`）、`MutationObserver`/`ResizeObserver`、全局事件监听、第三方浮窗/SDK 实例是否有对应 `onBeforeUnmount`/`onUnmounted` 清理，卸载后异步回调是否会再写状态或重建 DOM。涉及 TiJS 或后端服务未核对的边界链接专页，不编造服务端行为。

#### 3.3.2 草稿最小契约模板

新建登记页即使标 `draft`，也必须先给读者可用的最小正确契约（不要只写「尚未逐项核对」就完事）。复制后替换尖括号占位并核对源码（示例中的尖括号占位仅在 skill 内使用）：

````markdown
---
title: <WnXxx> <中文名>
keywords: [<WnXxx>, <任务同义词1>, <任务同义词2>, <英文名>, <关键Prop或事件>, <中文俗称>]
status: draft
---

# <WnXxx> <中文名>

## 介绍

<一句话说明组件解决什么问题>。源码目录 `<src/lib/分组/组件目录/>`，默认分组 `<分组>`，schema comType 与全局注册名均为 `<WnXxx>`，`TiComRace` 为 `<RACE>`。本篇已核对最小 Props 与事件接线；未做真实浏览器视觉/服务联调的部分保持 `draft`。

## 例子

### JSON 配置

```json
{ "<最小必需或典型字段>": "<值>" }
```

### Vue 最小可运行例子

```xml
<script setup lang="ts">
  import { WnXxx } from "@site0/ti-walnut";

  function onAction(payload: unknown) {
    void payload;
  }
</script>

<template>
  <WnXxx @<事件>="onAction" />
</template>
```

## 控件参数

### 数据
- **`<prop>`（`<类型>`，可选/必填，默认 `<默认值>`）**：<来源与回退规则>。

### 行为
- <触发时机、副作用归属、异步或纯本地边界>。

### 外观
- **`className` / `style`**：<是否继承 CommonProps、是否真实绑定根节点>；说明 `class`/`id` 的 attrs fallthrough。

### 回调
- <无函数回调 Prop 则写无；有则列签名与触发语义>。

### 嵌套
- <具名插槽位置与默认插槽有无；无插槽明确写无>。

### 事件
- **`<event>`（payload：`<类型>`）**：<触发条件、次数、转发还是新发、未声明事件与 v-model 边界>。

## 总结

<何时选用、最容易踩的一个默认值/事件归属坑>。

## 延伸阅读

- **源码入口**
  - `<src/lib/分组/组件目录/xxx-index.ts>` —— 注册信息、`TiComInfo` 与导出。
  - `<src/lib/分组/组件目录/xxx-types.ts>` —— Props 与 Emitter 类型。
  - `<src/lib/分组/组件目录/WnXxx.vue>` —— 默认值与模板事件/插槽接线。
- **相关文档**
  - [组件总目录](../README.md) —— 默认注册组件唯一全量清单。
````

### 3.4 Feature 篇

依次写「解决什么问题」「输入」「返回值 API」「配合使用」「注意事项」「延伸阅读」。明确模块级缓存或单例状态；不要把每次调用都新建实例的 hook 写成共享 store。

### 3.5 Store 篇

依次写「职责」「配置」「状态与动作」「数据流」「注意事项」「延伸阅读」。区分：

- 模块级共享状态；
- 每次工厂调用新建的独立状态；
- 本地草稿与远端快照；
- 查询、选择、内容、全局状态之间的联动。

### 3.6 开发规范篇

只写本仓库已验证的目录、命令和流程。命令未运行时不得写「已验证通过」。

## 4. 格式与命名

- 文件名使用 kebab-case，如 `01-getting-started.md`。
- 每篇一个 H1；主节使用 `##`；「延伸阅读」与正文主节平级。
- 代码块必须标语言：`ts`、`xml`、`json`、`bash`、`text`。
- 文档链接使用相对路径；源码路径使用仓库根相对路径并放在反引号中。
- 不写空 TODO、HTML 注释占位或未核实的行为清单。

## 5. 写完必做

1. 更新 `doc/reference/INDEX.md`，保证每篇 reference 文档都能从总索引进入。
2. 更新 `doc/reference/SOURCEMAP.md`，登记主要源码入口与文档的对应关系。
3. 更新所属分区 `README.md` 的链接、数量或状态说明。
4. 执行 `npm run docs:check`，修复 front-matter、死链、INDEX 遗漏/组件行关键词不一致、组件总目录漏链或计数/分组声明不符、SOURCEMAP 映射遗漏/幽灵页、跨库纯文本路径格式或死目标与不存在的源码路径。跨库检查默认要求能找到 TiJS 文档根（必要时设 `TIJS_ROOT` 或传 `--tijs-root`），不要图省事用 `--skip-cross-lib-exists` 掩盖坏路径。
5. 如果修改了已有文档记录的源码行为，重新核对该篇示例、Props、Events 与状态说明。

## 6. 验收清单

- [ ] 内容归属唯一，没有复制 TiJS/Walnut 的完整通用文档；概念篇只讲机制不堆 API 清单。
- [ ] 每个行为事实都有明确源码入口。
- [ ] `status` 与真实核对程度一致。
- [ ] INDEX、SOURCEMAP、分区 README 已同步。
- [ ] `npm run docs:check` 通过。
- [ ] 若标 `done`，已逐项完成 §3.3.1 的 `done` 行为接线检查表；示例已实际编译/smoke；发现坏注册表源例已按主责修正或精确移交，文档未照抄坏例。
- [ ] 新组件已核对六个默认 `TiComSet` 反向扫描口径（当前 6 组 28 个），未被 `tiAllComponents()` 中的 `wn-lazzy-proxy` 兼容别名多算 1 项。
- [ ] 若声称站点构建成功，已实际运行 `npm run docs:build`。
