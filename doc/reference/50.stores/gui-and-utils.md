---
title: GUI 与辅助 stores
keywords: [useSidebar, useGuiViewMeasure, useEntityIdStore, 侧边栏, ID缓存]
status: done
---

# GUI 与辅助 stores

## `useSidebar`

侧边栏状态 `_sidebar` 定义在模块作用域，多次调用共享数据。

- **`reload(options?)`**：通过 `Walnut.fetchSidebar` 重载；提供 `pageHref` 时可同步文档标题。
- **`sidebar`**：当前侧边栏项目的计算属性。
- **`keepAt`**：服务端返回的 `statusStoreKey`。
- **`getItemBy(match)`**：用 TiJS Match 递归查找项目并返回深拷贝。
- **`updateDocumentTitleByHref(href, suffix?)`**：用匹配项目标题和可选后缀更新 `document.title`。

## `useGuiViewMeasure`

共享当前布局模式，默认 `desktop`，支持 `GuiViewLayoutMode` 定义的 `desktop | pad | phone`。模块级 `_view_mode` 多次调用共享。

```ts
import { useGuiViewMeasure } from "@site0/ti-walnut";

const view = useGuiViewMeasure();
view.setViewMode("phone");
console.log(view.viewMode.value);
```

## `useEntityIdStore`

为新建实体预取并缓存 ID。每次工厂调用拥有独立的 `idCache`（非模块共享）。

- **`mode`（默认 `snowQ::10`）**：服务端 ID 生成模式。
- **`batch`（默认 `100`，取 `options.batch || 100`）**：缓存耗尽时每批获取数量。
- **`nextId()`**：按内部 `_index` 游标依次取下一个 ID（未耗尽时直接读 `idCache.value[_index++]`，不重新请求）；缓存耗尽后执行 `` val gen ${mode} -n ${n} -json ``（`{ as: "json" }`）拉一批并覆盖 `idCache`、重置游标。

```ts
import { useEntityIdStore } from "@site0/ti-walnut";

const ids = useEntityIdStore({ batch: 20 });
const id = await ids.nextId();
```

## 其他辅助模型

### 可公共导入的辅助函数

- **`userObjEdit`**：可从 `@site0/ti-walnut` 包根导入（经 `src/lib/_store/edit/use-obj-edit.ts` → `_store` 出口导出，函数名保留源码中的 `user` 拼写）。每次调用独立创建并返回固定 7 个编辑 `ref`：`meta`、`content`、`savedContent`、`contentPath`、`contentType`、`contentData`（均为 `ref()` 初始值）与 `fieldStatus`（`ref({})`）。它只是一组响应式编辑字段容器，本身没有远端读写动作。

### 内部模型（非包公共出口）

- **`useObjMetaStore`**：源码位于 `src/lib/_store/use-obj-meta.store.ts`，属仓库内部单对象元数据模型（配置需传入 `saving: ComputedRef<WnMetaSaving>`）。**它未从 `_store/index.ts` 导出，不能从包根 `@site0/ti-walnut` 导入；包 `package.json` 的 `exports` 也只声明了 `"."`、不暴露子路径映射**，外部工程不能通过包深路径稳定引用它。仓库内部使用方直接引用源码模块；其内部实现契约以源码为准（不要把它未治理的方法面或字段当作包的公开 API 承诺），外部业务请改用上表公开入口（如 `useStdMetaStore` 或 `userObjEdit`）。

## 延伸阅读

- **源码入口**
  - `src/lib/_store/use-sidebar.store.ts` —— 共享侧边栏。
  - `src/lib/_store/use-gui-view-measure.store.ts` —— 共享布局模式。
  - `src/lib/_store/use-entity-id.store.ts` —— 独立 ID 缓存。
  - `src/lib/_store/use-obj-meta.store.ts`、`src/lib/_store/edit/use-obj-edit.ts` —— 内部对象元数据模型与公开 `userObjEdit`。
- **相关文档**
  - [会话与认证](session-auth.md) —— 另一类模块级共享状态。
  - [标准对象 Meta](std-meta.md) —— 公开导出的单对象元数据 store。
