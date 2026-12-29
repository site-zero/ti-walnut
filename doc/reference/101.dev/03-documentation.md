---
title: 文档维护与验收
keywords: [文档维护, docs:check, docs:build, INDEX, SOURCEMAP]
status: done
---

# 文档维护与验收

## 内容分层

- `doc/reference/`：正式发布的使用与机制文档。
- `doc/skill/`：面向 Agent 和维护者的任务流程，不发布。
- `doc/note/`：过程笔记，不发布。
- `doc/ued/`：既有设计笔记，保留但不作为已核定 API 契约。
- `doc/www-gen-site.json5`：站点标题、导航生成、输出和排除规则。

## 每篇文档的最低契约

1. 有 `title/keywords/status` 三个 front-matter 字段。
2. 有且只有一个清晰 H1 主题。
3. 行为事实能定位到当前源码。
4. 正文末尾提供「延伸阅读」源码入口。
5. 能从 `INDEX.md` 进入，并在 `SOURCEMAP.md` 登记主要源码对应关系。

## 状态管理

- 新建登记页默认 `draft`。
- 逐项核对本篇声明范围后改为 `done`。
- 不为废弃能力写新的使用教程；保留迁移说明时使用 `deprecated`。
- 不把全站 `draft` 数量当作错误，检查脚本只验证状态字段合法性；新建或修订篇目的 `keywords` 与 INDEX 照抄按 `doc/skill/write-ti-walnut-doc.skill.md` 执行。

## 自动检查

```bash
npm run docs:check
```

`scripts/check-docs.mjs` 检查：

- reference 文档 front-matter（`title`、非空行内数组 `keywords`、`status`）与 H1；
- Markdown 相对链接是否存在、反引号中的 `src/` 源码路径是否存在；除 INDEX/SOURCEMAP 外，每篇 reference 是否被 `INDEX.md` 收录；
- 反向组件覆盖：从 `src/lib/index.ts` 的 `tiPutComponents(_com_set_*)` 找到全部分组入口（当前 6 组），解析各分组默认 `TiComSet`（跳过 `WnLazzyProxy` 这类内联兼容别名），核对每个组件在 `SOURCEMAP.md` 有唯一组件目录映射且对应 `.md` 存在、出现在 `30.components/README.md` 链接集合与 `INDEX.md` 中；组件篇的 `INDEX.md` 行必须带与 front-matter 逐字一致的 `关键词：` 后缀；
- 组件集合双向一致与计数：组件与映射文档一一对应，`30.components/` 下除 README 外不得有不属于默认组件集合的幽灵页，`INDEX.md` 与 `30.components/README.md` 不得链接集合外组件页；组件总目录的 `共 **N 个**（G 组默认 TiComSet：分组 数量…）` 声明（其中分组名与数量为正文描述格式）以及 `INDEX.md`、`doc/reference/README.md` 的组件计数必须与源码现扫一致；
- 跨库纯文本路径格式与存在性：TiJS 文档引用须写成反引号纯文本的工作区根相对逻辑路径（形如 `tijs/doc/reference/10.concepts/01-component-model.md`），不带 `./`、`../` 前缀、不写成 Markdown 链接；本库文档的跨库纯文本引用格式同理（以仓库逻辑目录名开头、指向 reference 下具体存在的 .md 文件，且不加 ./ 或 ../ 前缀）。TiJS 根目录按 `--tijs-root` 参数、`TIJS_ROOT` 环境变量、从仓库根逐级向上的兄弟 tijs/doc/reference 目录顺序定位并核对目标存在。脱离工作区的 CI 若需跳过存在性检查必须显式传 `--skip-cross-lib-exists`（格式检查仍执行并在输出中明示），默认绝不静默跳过。

## 构建站点

```bash
npm run docs:build
# 等价于
www-gen-site doc
```

站点输出到 `dist/ti-walnut-www`。`www-gen-site` 是外部文档生成器，当前未声明为仓库 devDependency；未安装时 `docs:build` 会失败，这不影响 `docs:check`。

## 修改源码后的同步

修改公开 Props、事件、默认值、服务行为或 store 数据流时，同步对应文档。只修改实现而不改变公开行为时，不必机械更新所有页面，但应保持 SOURCEMAP 的源码入口有效。

## 延伸阅读

- **源码入口**
  - `scripts/check-docs.mjs` —— 自动检查规则。
  - `doc/www-gen-site.json5` —— 站点生成配置。
  - `package.json` —— 文档脚本。
- **相关文档**
  - [编写 Ti Walnut 文档](../../skill/write-ti-walnut-doc.skill.md) —— 完整写作流程。
