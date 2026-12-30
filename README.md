# Ti Walnut

`@site0/ti-walnut` 是基于 [TiJS](https://github.com/site-zero/tijs) 的 Walnut 前端适配库，为 [Walnut](https://github.com/zozoh/walnut) 后端服务提供专有组件、对象与 SQLX 数据访问、会话管理以及响应式数据 store。

## 能力分层

- **core**：`Walnut` 服务单例、命令执行、对象路径、字典、主题与 ID 工具。
- **components**：对象浏览/查看/编辑、上传、登录、Hub、面包屑、OTP、RDS 等 28 个默认注册组件（6 组）。
- **features**：`useWnObj`、`useSqlx`、上传与全局状态等可复用数据逻辑。
- **stores**：会话、标准对象列表、RDS 列表、本地编辑与界面状态。
- **types**：`WnObj`、`ServerConfig`、查询、上传和 store 等 TypeScript 契约。

## 快速接入

```bash
npm install @site0/tijs @site0/ti-walnut vue@3.5.21
```

Walnut 与 TiJS 当前的 `dependencies` 都固定声明了 `"vue": "3.5.21"`。若安装时不带版本直接写 `vue`，npm 会把根 Vue 装成更新版本并为两库各嵌套一份 `vue@3.5.21`，多份 Vue 类型/运行时副本会导致组件安装类型报错；显式写 `vue@3.5.21` 可去重为同一份 Vue。业务项目若已把 `package.json` 的 `vue` 固定为 `3.5.21`，直接 `npm install @site0/tijs @site0/ti-walnut` 亦可。

样式需显式引入：消费工程样式文件（如 `style.scss`）中先写 `@use "@site0/tijs/sass/_all.scss" as *;` 再写 `@use "@site0/tijs/sass/app.scss";`（使用 `.scss` 需宿主安装 `sass`）。注意这两行 Sass 只提供变量/mixin 与主题/基础样式，不含 `.ti-input-box` 等 TiJS 组件样式；TiJS 组件样式在 `@site0/tijs/style.css`（`dist/style.css`）。两库 JS 都不自动注入组件 CSS，`main.ts` 中必须按 `import "./style.scss";` → `import "@site0/tijs/style.css";`（TiJS 组件样式，需显式导入）→ `import "@site0/ti-walnut/style.css";`（Walnut 组件样式）的顺序引入（Walnut CSS 旧路径 `@site0/ti-walnut/dist/style.css` 指向同一文件，二选一即可）。Walnut 没有根级 SCSS 源入口，不要写 `@use "@site0/ti-walnut/style.scss"`。

联网完整引导 `main.ts`（面向可访问的 Walnut 服务）：

```ts
import { createApp } from "vue";
import {
  init_ti_std_columns,
  init_ti_std_fields,
  installTiComponents,
  installTiCoreI18n,
  updateInstalledComponentsLangs,
} from "@site0/tijs";
import { Walnut, installWalnutI18n } from "@site0/ti-walnut";
import App from "./App.vue";
import "./style.scss";
import "@site0/tijs/style.css";
import "@site0/ti-walnut/style.css";

const lang = "zh_cn";

// 1. 语言包：先核心语言包，再 Walnut 语言包（标准字段/列标题含 i18n:wn-obj-* 文案）
installTiCoreI18n(lang);
installWalnutI18n(lang);

// 2. 标准表单字段与表格列：默认 meta 表单和默认对象表格的前置条件（只需在引导时调用一次）
init_ti_std_fields();
init_ti_std_columns();

// 3. 创建应用并安装组件（导入 @site0/ti-walnut 时组件已进入 TiJS 注册表）
const app = createApp(App);
installTiComponents(app);
updateInstalledComponentsLangs(lang);

// 4. 服务可达时初始化 Walnut 并挂载（protocal 是源码既有拼写；lang 用下划线 I18nLang 键）
Walnut.init({
  protocal: "http",
  host: "localhost",
  port: 8080,
  apiPrefix: "/api",
  lang,
}).then(() => {
  app.mount("#app");
});
```

- 初始化顺序：语言包（`installTiCoreI18n` → `installWalnutI18n`）→ 标准字段/列（`init_ti_std_fields()` / `init_ti_std_columns()`）→ `createApp` → `installTiComponents` → `updateInstalledComponentsLangs`。默认 meta 表单与默认对象表格依赖这两个标准初始化调用，且二者是模块级单例，引导时调用一次即可，业务自定义覆盖放在其后。
- `lang` 用下划线键 `"zh_cn"`（`I18nLang` 合法值为 `"zh_cn"`、`"en_us"`、`"zh_hk"`、`"en_uk"`），写 `"zh-cn"` 会在 `Walnut.init` 处触发 `TS2820`；`protocal` 是源码既有拼写，不要改成 `protocol`。
- 用 `.then` 而非顶层 `await` 是为了兼容 Vite 5 默认 `build.target`（`modules`），无需抬高业务工程构建目标。导入 `@site0/ti-walnut` 时默认组件已在模块求值阶段经 `tiPutComponents` 进入 TiJS 注册表；`Walnut.init` 内部也会按 `lang` 再次安装语言包。
- **本地无后端验证时不要调用 `Walnut.init`**：其内部 `loadLoginSetup` 请求 `/a/login_mode` 未捕获网络错误，fetch 拒绝会使 Promise reject、`.then` 挂载不执行。离线 smoke 在完成前 3 步后直接 `app.mount("#app")`，完整离线 `main.ts` 与 `App.vue` 见[快速上手：无后端本地 smoke](./doc/reference/00.start-here/01-getting-started.md)。

完整引导、配置说明和组件用法见 [`doc/reference/00.start-here/01-getting-started.md`](./doc/reference/00.start-here/01-getting-started.md)。

## 按需加载与分组模式（可选 `./runtime`）

上面的包根导入方式保持原样：导入 `@site0/ti-walnut` 即把 28 个默认组件加 1 个兼容别名 `WnLazzyProxy`（共 29 个注册键）预填进 TiJS 共享注册表，`installTiComponents(app)` 照旧全量安装，业务代码无需修改。包根产物已将代码高亮 `highlight.js` 改为异步分块（仅在 `WnObjPreview` 真正高亮代码时下载），并按方法子路径内联 `lodash`。

如果应用希望首屏只加载一部分 Walnut 组件、其余分组在 JSON `comType` 真正渲染时再整组拉取，可以**改用**按需入口（不要在同一应用里混用包根与 `./runtime` 预填）：

- `@site0/ti-walnut/meta`：纯元数据（`WN_GROUPS`、`WN_GROUP_MEMBERS`、`WN_GROUP_OF_COM_TYPE`、`wn_mode_map`、`WN_COM_METAS`、`wnGetComMeta`），不引用任何 `.vue` 组件实现。
- `@site0/ti-walnut/runtime`：`wnInitComponents`、`wnLoadGroup`、`wnPreloadComponent`、`wnRegisterMode` 及上述分组常量。

内置分组为 7 个 `WnGroup`（与 TiJS 的 `ComGroup` 命名空间完全独立，不占用 `Info.group`）：`wn-base`、`wn-upload`、`wn-table`、`wn-browser`、`wn-preview`、`wn-hub`、`wn-tools`。内置 `wn_mode_map` 模式：`full`（**默认**，全部 7 组首屏一次性加载，最贴近老行为）、`admin`（首屏 5 组，`wn-preview` 与 `wn-tools` 按需）、`site`（首屏仅 `wn-base`，其余 6 组按需）。

联网/离线按需 `main.ts` 示例（TiJS 侧同样使用 `./runtime` 两波入口；若需要 Walnut 后端会话，仍可按 `Walnut.init` 要求配置服务）：

```ts
import { createApp, defineComponent, h } from "vue";
import { tiInitComponents, tiGetComponent } from "@site0/tijs/runtime";
import { wnInitComponents } from "@site0/ti-walnut/runtime";
import "@site0/tijs/style.css";
import "@site0/ti-walnut/style.css";

const App = defineComponent({
  setup() {
    return () => {
      const com = tiGetComponent("WnObjCrumb");
      return com ? h(com.com as any, { data: [] }) : h("div");
    };
  },
});

async function boot() {
  const app = createApp(App);
  await tiInitComponents(app, { mode: "site", lang: "zh_cn" });
  await wnInitComponents(app, { mode: "site", lang: "zh_cn" });
  app.mount("#app");
}

boot();
```

注意事项：

- **顺序与安装范围**：先 `tiInitComponents` 再 `wnInitComponents`。`wnInitComponents(app, options)` 只把 29 个 Walnut 键安装到 `app` 全局组件表，不会重复安装 TiJS 的 76 个键；若只传 options 不传 `app`，则只写共享注册表、不做 Vue 全局注册。
- **别名与升级**：`WnLazzyProxy` 与 `WnLazyProxy` 同处 `wn-base` 组，别名始终指向同一个 `WnLazyProxy` SFC，并保留自己注册到 Vue 的全局名。`wnLoadGroup(group)` 与 `wnPreloadComponent(comType)`（支持 `WnObjTable` 或 `wn-obj-table`）返回前会把组内注册表项原地升级为真实 SFC（`.com` 与完整 `Info` 身份一致）。
- **模式扩展**：`wnRegisterMode(name, groups)` 可向 `wn_mode_map` 注册自定义模式（`groups` 只能是已有 `WnGroup` 列表，其中 `full` 始终要求覆盖全部 7 组）。
- **边界**：`init_ti_std_fields()` / `init_ti_std_columns()` 目前由 `@site0/tijs` 包根导出；在按需模式应用里若从包根导入它们或其他符号，会把 TiJS 包根带入首屏闭包。按需模式下需要预取某组可在挂载前调 `await wnLoadGroup('wn-preview')`（比如已知某页一定有预览）。本地有 `scripts/bench-walnut.mjs` 可对真实 tarball 消费工程实测首屏与 mount 前闭包。

## 文档

- 文档入口：[`doc/README.md`](./doc/README.md)
- 参考手册：[`doc/reference/README.md`](./doc/reference/README.md)
- 全量索引：[`doc/reference/INDEX.md`](./doc/reference/INDEX.md)
- 源码对照：[`doc/reference/SOURCEMAP.md`](./doc/reference/SOURCEMAP.md)
- 写作规范：[`doc/skill/write-ti-walnut-doc.skill.md`](./doc/skill/write-ti-walnut-doc.skill.md)

```bash
# 检查 front-matter、索引与关键词、组件反向覆盖、相对/跨库链接与源码路径
npm run docs:check

# 需要本机已安装 www-gen-site；输出到 dist/ti-walnut-www
npm run docs:build
```

文档各篇的 `status: draft | done | deprecated` 表示核对状态；`draft` 篇目可用于定位源码，但不代表 API 已逐项复核。文档与源码不一致时，以源码为准。

## 开发

```bash
npm install
npm run build
npm test
```

## License

[BSD-3-Clause](./LICENSE)
