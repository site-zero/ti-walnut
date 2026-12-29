---
title: useWnObj 对象数据访问
keywords: [useWnObj, WnObj, CRUD, query, loadContent, writeText]
status: done
---

# `useWnObj` 对象数据访问

## 解决什么问题

`useWnObj` 把 Walnut 对象命令与内容端点封装成一组 TypeScript 异步函数。调用方不需要在每个组件里重复拼接 `o @fetch`、`o @query` 等命令。

```ts
import { useWnObj } from "@site0/ti-walnut";

const objs = useWnObj("~/documents");
```

包公共导出的是工厂函数 `useWnObj`，`get`、`query`、`getAncestors` 等均为返回实例上的方法（不是包根直接导出的同名独立函数）。`homePath` 默认是 `~`，用于相对路径解析、子对象查询和创建对象的默认父目录。每次调用都会创建一组闭包函数，不是共享数据 store。

## 输入

- **`homePath`（`string`，默认 `"~"`）**：对象操作基准路径；构造时移除单引号 `_home_path`（注意 `getAncestors` 的缺省基准另读原始构造参数 `homePath`，见下）。

## 返回值 API

### 按路径或 ID 读取

- **`fetch(path)`**：按路径读取一个对象；内部 `re ?? undefined`，空返回转为 `undefined`。
- **`fetchBy(...paths)`**：批量按路径读取；空输入直接返回 `[]`（不发请求）。
- **`get(id, setup?: WnGetObjSetup = {})`**：按 ID 读取，`id` 先去除单引号 `'`；`WnGetObjSetup` 包根已导出，精确两个键：
  - **`strict?: boolean`（默认 `false`）**：默认 `!strict` 时拼 `-ignore`，因此默认命令为 `o @get -ignore '<id>' @json -cqn`；显式传 `strict: true` 时**不加** `-ignore`（方向不要写反）。
  - **`loadPath?: boolean`（默认 `false`）**：truthy 时在 `'<id>'` 参数之后、`@json` 之前拼 `@path`（即 `o @get '<id>' @path @json -cqn`），注意这里是 `@path` 而查询选项里是 `-path`。
  - 返回 `re ?? undefined`。
- **`getBy(...ids)`**：批量按 ID 读取；空输入直接返回 `[]`（不发请求）。
- **`getChild(filterOrName)`**：在 `homePath` 下按名称或过滤条件取第一个子对象，内部固定以 `{ hidden: true, loadPath: true, quiet: true }` 调 `queryChildren`（命令带 `-hidden -quiet -path`），没有结果返回 `null`。
- **`getAncestors(options?, path?)`**：读取祖先路径，返回 `reo as WnObj[]`（直接返回 `Walnut.exec` 结果，无 `?? []` 兜底）。注意选项类型 `GetAncestorsOptions` 定义在函数内部、**未从包根导出**，不要写 `import type { GetAncestorsOptions } from "@site0/ti-walnut"`；直接传对象字面量或写 `Parameters<typeof objs.getAncestors>[0]`。四个精确键：

| 选项键 | 类型 / 默认 | 命令拼接规则 |
|---|---|---|
| `until` | `string`，可选 | truthy 时拼 `-until '<until>'`（经 `safeCmdArg`）；不传则不拼（服务端默认截止 `~`）。 |
| `untilMatch` | `Vars`，可选 | `!_.isEmpty(options.untilMatch)` 时拼 `-um '<json>'`（空对象 `{}` 不拼）。 |
| `includeSelft`（**末尾带 `t`**） | `boolean`，可选 | truthy 时拼 `-self`。真实键名就是 `includeSelft`，写 `includeSelf` 不会生效（无别名）。 |
| `excludeTop` | `boolean`，可选 | truthy 时拼 `-notop`（源码注释里的 `[-hidden]`/`[-quiet]` 是注释笔误，代码实际对应 `-self`/`-notop`）。 |

  - 目标基准路径：第二参 `path` 非空时优先，否则取**原始构造参数** `homePath || "~"`（不是去单引号的 `_home_path`）；两者拼入命令前都经 `safeCmdArg` 去除 `'`、`"`、`;` 三种字符。命令以 `o '<path>' @ancestors ... @json -l` 结尾，`Walnut.exec(cmd, { as: "json" })`。
  - 最小示例（含拼写与类型边界）：

```ts
import { useWnObj, type WnObjQueryOptions, type WnGetObjSetup } from "@site0/ti-walnut";

  const objs = useWnObj("~/documents");
  const qo: WnObjQueryOptions = { mine: false, hidden: true, quiet: true, loadPath: true };
  const p = objs.queryChildren({ filter: {} }, qo);
  const gs: WnGetObjSetup = { strict: true, loadPath: true };
  const g1 = objs.get("id1", gs);
  const anc = objs.getAncestors({ includeSelft: true, until: "~", untilMatch: { nm: "x" }, excludeTop: true }, "~/docs");
```

### 创建、修改与删除

- **`create(meta)`**：在 `homePath` 或 `meta.pid` 指定父级下创建；`race` 默认 `FILE`。
- **`update(meta)`**：按 `meta.id` 更新业务元数据，移除内置字段后提交；缺少 ID 会抛错。
- **`removeById(...ids)` / `removeByPath(...paths)`**：批量删除并返回服务端对象列表。
- **`moveTo(obj, targetPath)`**：当前实现只处理 `FILE`，通过复制、缩略图调整和删除旧对象完成移动。
- **`rename(info, newName)`**：按 `id` 或 `ph` 重命名；信息不足时返回 `undefined`。

### 查询与内容

- **`query(parentPathOrDir, query, options?)`** / **`queryChildren(query, options?)`**：按过滤、排序和分页查询，以 `o @query` 开头，`-p '<parent>'` 指定父目录、`-sort '<json>'` 指定排序，最后以 `input: JSON.stringify(_q.filter ?? {})`、`as: "json"` 执行 `Walnut.exec`，返回 `[list, page]` 元组且 `page.count = list.length`。`options`（`WnObjQueryOptions`，包根可导入类型）四个精确键：

| 键 | 类型 / 默认 | 命令映射 |
|---|---|---|
| `mine` | `boolean`，默认加 | `false !== options.mine` 时加 `-mine`（默认加，显式 `false` 才不加；源码注释意图是为条件加 `d0:"home", d1:"主组"` 约束）。 |
| `hidden` | `boolean`，默认不加 | truthy 时加 `-hidden`。 |
| `quiet` | `boolean`，默认不加 | truthy 时加 `-quiet`（父节点不存在时静默忍耐）。 |
| `loadPath` | `boolean`，默认不加 | truthy 时加 `-path`（查询里是 `-path`，不是 `get` 的 `@path`）。 |

  另当 `_q.pager` 存在时加 `-pager`，并按 `getQueryLimit(_q)` 在 `limit > 0` 时加 `-limit`、`skip > 0` 时加 `-skip`。
- **`loadContent(path, { as })`**：读取文本，`as: "json"` 时用 JSON5 解析。
- **`writeText(path, content)`**：保存文本并返回更新后的对象。

## 典型用法

```ts
import { useWnObj } from "@site0/ti-walnut";

const objs = useWnObj("~/documents");

const [list, pager] = await objs.queryChildren({
  filter: { race: "FILE" },
  sorter: { nm: 1 },
  pager: { pageNumber: 1, pageSize: 50 },
});

if (list[0]) {
  const text = await objs.loadContent(`id:${list[0].id}`);
}
void pager;
```

更新元数据时传入 ID 与增量字段：

```ts
import { useWnObj } from "@site0/ti-walnut";

const objs = useWnObj("~/documents");
await objs.update({ id: "object-id", title: "新标题" });
```

## 注意事项

- 查询默认添加 `-mine`；传 `options.mine: false` 才关闭，与 `WnObjQueryOptions` 表一致。
- `get` 的 `strict` 默认 `false` 会加 `-ignore`，`strict: true` 才去掉 `-ignore`；`getAncestors` 的 `includeSelft` 拼写末尾带 `t`。
- `getAncestors` 若遇到底层 `Walnut.exec` 在 401 默认分支等场景 resolved `undefined`，本方法直接返回该值而不会兜底为 `[]`，调用方对结果做空值防御更稳妥。
- `create` 与 `update` 会剔除内置字段，避免客户端覆盖服务维护的元数据。
- `moveTo` 对目录会弹出警告并返回，不是通用目录移动 API。
- 这里返回的是数据操作方法；查询状态、加载状态和本地草稿由 store 层维护。

## 延伸阅读

- **源码入口**
  - `src/lib/_features/use-wn-obj.ts` —— 本篇全部 API。
  - `src/core/wn-util.ts` —— 路径、`safeCmdArg` 与命令参数处理。
  - `src/_types/wn-types.ts` —— 对象和 `WnObjQueryOptions` 查询选项。
- **相关文档**
  - [对象模型](../10.concepts/04-obj-model.md) —— 对象与内容的边界。
  - [标准对象列表 store](../50.stores/std-list.md) —— 在列表场景中使用这些动作。
