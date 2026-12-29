---
title: useThing 数据集访问
keywords: [useThing, Thing, get, create, update, 数据集]
status: done
---

# `useThing` 数据集访问

## 解决什么问题

`useThing` 是既有 Thing 数据集命令的轻量封装，提供 `get`、`create`、`update` 三个动作闭包，不维护查询、选择、加载或本地草稿状态。新代码选择它之前，应同时评估更通用的 `useWnObj` 或标准对象 store：Walnut 上游 `thing` 命令已属弃用遗留，新开发优先 `useWnObj`。

## 输入与返回值

```ts
import { useThing } from "@site0/ti-walnut";

const things = useThing("thing-set-id-or-path");
```

`useThing(thSetIdOrPath)` 与类型 `ThingFeature`（继承 `WnMetaSaving` 并含 `get`）均可从包根导入。构造时 `_th_set = thSetIdOrPath.replace(/'/g, "")`（只去除单引号 `'`，不剥其他字符），每次调用返回独立的 `{ get, update, create }` 闭包。

### `get(id)` 的条件契约

命令精确模板为 `` `thing ${_th_set} get '${theId}'  -cqn`  ``（`get '<id>'` 与 `-cqn` 之间是**两个空格**；`theId` 只去除单引号；`-c` 压缩 JSON、`-q` 字段名加引号、`-n` 不忽略 `null` 字段即保留 null 字段），随后执行 `Walnut.exec(cmdText, { as: "json" })` 并返回 `re ?? undefined`。

TypeScript 签名标为 `Promise<WnObj | undefined>`，运行时严格只承诺以下转换与异常传播：

1. `Walnut.exec` resolved 为 `null` 或 `undefined` → 返回 `undefined`。
2. resolved 为 `[]` 或其他非 `null/undefined` 的值 → **原样返回该值**（`[]` 仍是同一个数组引用，不会变成 `undefined`；其他非空类型同理按运行时原样透传）。
3. `Walnut.exec` 本身 reject（命令报错、网络失败或响应体解析失败）→ `get` **原样 reject**，不吞错也不归一为 `undefined`。

### 服务端缺失记录形态与历史协议核查（只读证据，非在线实测）

只读核查显示：当前 `walnut` 仓库源码树已不含 `thing` 命令实现（提交 `690dc15cb` 删除 `thing` 目录，`walnut/AGENTS.md` 把 `thing` 全系列列为弃用遗留），因此**本仓库不宣称已验证当前在线服务端对缺失记录的实际返回形态**。只读历史源码（`690dc15cb~1`）中，非 `-check` 的 `thing get` 在记录缺失时把 `hc.output` 置 `null`，而 `cmd_thing` 在未传 `-obj` 参数时对该空 `output` **不输出任何内容**（只有传了 `-obj` 才打印 `"null"`），`GetThingAction` 本身不抛错（严格 `-check` 分支才抛 `e.thing.noexists`）。

而 `useThing.get` 只传 `-cqn`，**没有传 `-obj` 也没有传 `-check`**。结合本库 `Walnut.exec(..., { as: "json" })` 的 JSON5 解析行为，存在多种取决于服务端实际响应体的结果：

- 若服务端按历史行为返回**空响应体/纯空白**，本库 `as: "json"` 的 `JSON5.parse` 会抛错（伴随解析失败告警）并使 Promise **reject**，根本走不到 `re ?? undefined`；
- 若服务端输出 JSON 文本 `"null"`，解析为 `null` 后由 `re ?? undefined` 转为 `undefined`；若输出 `"[]"`，则运行时原样返回 `[]`；
- 若底层遇到 HTTP 401 默认分支 resolved `undefined`，也会被转为 `undefined`（同时会触发网络层既有的 401 会话清理，见 [服务与会话](../10.concepts/03-server-session.md)）。

因此调用方应对“缺失记录”同时做返回空值与 `try/catch` 异常两方面的防御，不能假定缺失一定 resolved `undefined` 或一定返回空数组。

### `create(meta)` 与 `update(meta)`

- **`create(meta)`**：`input = JSON.stringify(_.omit(meta, "pid", ...BUILD_IN_KEYS))`——比 update 多剔除一个 `pid`；内置字段 `BUILD_IN_KEYS` 含 `id, ph, ct, lm, c, m, md, g, race, d0, d1, sha1, len`。命令 `` `thing ${_th_set} create -fields -cqn` ``，`Walnut.exec(cmd, { as: "json", input })`，返回 `re ?? undefined`。
- **`update(meta)`**：
  - 缺少 `meta.id` 时直接 `throw "update thing need 'id' in meta!"`（抛的是**字符串**，async 函数因此以该字符串 reject）。
  - `theId` 去单引号，`input = JSON.stringify(_.omit(meta, ...BUILD_IN_KEYS))`（剔除内置字段，但**不像 `create` 那样额外剔除 `pid`**），命令 `` `thing ${_th_set} update '${theId}' -fields -cqn` ``，调用 `Walnut.exec(cmd, { as: "text", input })`（`as` 是 `"text"`）。
  - 返回值分三类边界（注意使用原生 `JSON.parse`，不是 JSON5）：
    1. `re` 是字符串且严格 `startsWith("{") && endsWith("}")`：调用 `JSON.parse(re)` 并返回解析结果；若首尾花括号内是非法严格 JSON（如尾逗号 `'{"title":"N",}'`、单引号或 JSON5 写法），`JSON.parse` 抛 `SyntaxError` 使 Promise **reject**；若文本带花括号外前后空白（如 `' { "id": "ab" } '`），因首尾判断失败归入下一类而不是去空白后解析。
    2. `re` 是其他字符串（非 `{` 开头或 `}` 结尾，例如 `'ok'` 或带前后空白的 JSON）：resolved 返回 `undefined`。
    3. 底层 `Walnut.exec` 在 legacy 分支 resolved 非字符串（如 HTTP 401 默认分支 `undefined` 或 `null`）：源码直接调用 `re.startsWith("{")` 且无类型守卫，抛 `TypeError` 使 Promise **reject**，而不是返回 `undefined`。

最小返回类型示例：

```ts
import { useThing, type ThingFeature, type WnObj } from "@site0/ti-walnut";

  const th: ThingFeature = useThing("thing-set-id-or-path");
  const one: WnObj | undefined = await th.get("record-id");
```

## 注意事项

- 构造参数 `thSetIdOrPath` 和 `get`/`update` 的记录 ID 均只移除单引号 `'`。
- `update` 缺少 ID 时 reject 的是字符串 `"update thing need 'id' in meta!"`；`update` 返回解析也不是宽松 JSON5，且底层非字符串 resolved 值会因 `startsWith` 抛 `TypeError`。
- `get` 的 `re ?? undefined` 不把空数组 `[]` 转成 `undefined`；缺失记录是否抛错取决于 `Walnut.exec` 是否 reject（含空响应体 JSON5 解析失败场景），请按条件契约防御。
- 这里不维护查询、选择、加载或本地草稿状态；包根导出的是工厂 `useThing`，不是独立的 `get` 函数。

## 延伸阅读

- **源码入口**
  - `src/lib/_features/use-thing.ts` —— 三个动作、字段剔除与命令构造。
  - `src/core/wn-run-command.ts` —— `as: "json"` / `as: "text"` 的解析与 401 默认分支。
- **相关文档**
  - [useWnObj](use-wn-obj.md) —— 通用对象数据访问。
  - [标准对象列表 store](../50.stores/std-list.md) —— 完整列表状态模型。
