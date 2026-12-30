---
title: 新增一个组件
keywords: [新增组件, TiComInfo, 注册, 导出, 文档]
status: done
---

# 新增一个组件

## 1. 选择目录与注册名

按主要职责放入 `src/lib/action|edit|input|shelf|tile|view/` 六个默认组件分组目录之一。目录名、文件名使用现有 kebab-case 约定，Vue 组件与类型使用 `WnXxx` 命名；分类目录与 `TiComRace` 可以不同（如 `WnObjCrumb` 在 `action/` 而 race 为 `TILE`）。

注册名以 `TiComInfo.name` 为准，必须与模板和 schema 预期一致；不要沿用笔误或随意改名。

## 2. 定义类型与视图

在 `wn-xxx-types.ts` 定义 Props、Emitter 和必要的内部类型。Vue 文件中通过 `defineProps`、`withDefaults`、`defineEmits` 接线；共享能力优先复用 TiJS 与本库 features/stores。

## 3. 编写组件索引

在 `wn-xxx-index.ts` 创建 `WnXxxInfo: TiComInfo`：

- 指定 `name`、`race`、`com`、`text` 和必要的 `i18n`；
- 导出 Vue 实现、组件信息与公共类型；
- 按现有组件模式提供 `install`、`defaultProps`、`exampleProps`。

## 4. 加入分类组件集

在所属分类的 `index.ts` 中：

1. 导入 `WnXxxInfo`；
2. 在默认 `TiComSet` 中加入 `WnXxx: WnXxxInfo`；
3. 导出组件索引。

`src/lib/index.ts` 已通过 `tiPutComponents(_com_set_*)` 注册六个分类组件集（`action`、`edit`、`input`、`shelf`、`tile`、`view`），加入对应分组默认 `TiComSet` 即进入默认注册，通常不需要为新组件重复调用 `tiPutComponents`。不要把兼容别名对象当成新组件分组。

**同步登记 `./runtime` 分组（必须）**：`scripts/sync-wn-groups.mjs` 校验 `src/runtime/load-mode.ts` 的 `WN_GROUP_MEMBERS` 必须互斥、无遗漏地覆盖「六个默认 `TiComSet` 全部键 + 固定别名 `WnLazzyProxy`」。因此新增一个默认注册键后：

1. 在 `src/runtime/load-mode.ts` 选择最合适的 `WnGroup`（如浏览主链路归 `wn-browser`、表格列表归 `wn-table`），把新注册键字符串加入该组的成员数组；若是全新领域确需新 `WnGroup`，同时更新 `WN_GROUPS` 与 `wn_mode_map.full`（`full` 必须覆盖全部 `WN_GROUPS`）。
2. 执行 `node scripts/sync-wn-groups.mjs` 重新生成 `src/runtime/groups/<group>.ts` 与 `src/meta/com-metas.ts`（若新建分组目录文件，还需在 `src/runtime/group-loaders.ts` 的 `GROUP_LOADERS` 和 `vite.runtime.config.ts` 的 `build.lib.entry` 中补同名静态字面量 loader 与入口，`Record<WnGroup, ...>` 类型会检查 loader 键完整）。生成后 `node scripts/sync-wn-groups.mjs --check` 必须通过（已串入 `npm run build` 前置门禁）。

## 5. 补充文档

1. 在 `doc/reference/30.components/<分类>/` 按源码目录习惯新建 kebab-case 组件篇（如 `action/wn-obj-crumb.md`），先标 `status: draft`，按 `doc/skill/write-ti-walnut-doc.skill.md` 的草稿最小契约模板写清 Props/默认值、事件转发、插槽、comType/全局注册名与最小示例；`keywords` 给 5–12 个（API 名 + 任务同义词）。
2. 从索引、类型、Vue 和内部 hook 逐项核对 Props、Events、默认值与示例；示例先保证可编译可运行，发现 `*-index.ts` 的 `defaultProps`/`exampleProps` 本身有误时按主责流程改源例并同步文档，不照抄坏例。
3. 同步更新组件总目录 `30.components/README.md`（分组链接、唯一清单总数与「G 组默认 TiComSet」分组计数声明）、`INDEX.md`（组件行带与 front-matter 逐字一致的 `关键词：` 后缀）和 `SOURCEMAP.md`（组件源码目录映射行）。
4. 运行 `npm run docs:check`（含六个默认 `TiComSet` 反向扫描与跨库路径检查）；完成行为接线、示例 smoke 与危险/清理语义核对后才将状态改为 `done`，未核对完保留诚实 `draft`。

## 6. 验证

```bash
npm run build
npm run docs:check
```

若增加了可独立验证的数据逻辑，同时补充并运行 Vitest 测试。现有测试与源码同目录、命名为 `*.test.ts`（例如 `src/core/wn-util.test.ts`、`src/lib/_store/use-session.store.test.ts`），仓库没有独立的 src/test/ 测试目录，不要另建一套测试根目录。本地交互调试可用 `npm test`（Vitest 监听模式）；提交与自动化验收使用非监听命令 `npx vitest run`。

## 延伸阅读

- **源码入口**
  - `src/lib/index.ts`、`src/lib/view/index.ts` —— 分类注册方式。
  - `src/lib/view/obj/obj-viewer/wn-obj-viewer-index.ts` —— 组件索引示例。
- **相关文档**
  - [组件注册模型](../10.concepts/02-component-registration.md) —— 注册链路和命名规则。
  - [文档维护与验收](03-documentation.md) —— 文档同步与检查。
