---
title: Walnut 字典适配
keywords: [installWalnutDicts, WnDictSetup, 字典, 静态字典, 动态字典, dictVars, 字典缓存, 命令]
status: done
---

# Walnut 字典适配

## 职责

Walnut 字典适配层把 Walnut 的静态数组、`load://` 静态资源和 Walnut 命令转换为 TiJS 的字典 `DictSetup` / 动态字典工厂，并注册进 TiJS 的 `Dicts` 注册表。它**只负责「数据怎么从 Walnut 取回来并组装成字典加载器」**；字典实例的数据/查项缓存、默认匹配（`Match`）、值规整（`tidyValue`）和控件侧选项消费模型都属于 TiJS，不在本篇复制第二套定义（见文末与正文给出的 TiJS 纯文本路径）。

本篇是全库唯一的**字典资源格式、`WnDictSetup` 适配、加载链与静态 `input` 边界主定义页**。其他页面（如 [快速上手](../00.start-here/01-getting-started.md) 的 `ServerConfig` 配置项）只做一句话摘要并链接回本篇。

先分清三个长得像、但绝不能混用的东西：

| 名称 | 类型 / 形态 | 谁接收它 | 作用 |
| --- | --- | --- | --- |
| `ServerConfig.dicts` | `string \| string[]`（资源路径） | `Walnut.init(conf)` / `Walnut.loadDicts(mode)` | 指定去哪里拉取字典配置文件文本；`init` 公共阶段只消费其中以 `load://` 开头的路径 |
| 字典资源文件内容 | JSON5 文本 → `Record<string, WnDictSetup>` | `loadDicts` 内 `JSON5.parse` 后传给 `installWalnutDicts` | 顶层键是字典名，值是一份 `WnDictSetup` 配置；不是原始字典行数组 |
| `installWalnutDicts(dicts)` 入参 | `dicts?: Record<string, WnDictSetup>` | 包根函数 `installWalnutDicts` | 接收已经解析好的 setup 映射并逐个注册；返回 `undefined` |

因此：

- 主路径写 `Walnut.init({ dicts: ["load://dicts/common-dicts.json"] })`，**不能**写 `Walnut.init({ dicts: { fileTypes: { ... } } })`（`dicts` 类型不接受对象映射，运行时也只会按路径处理）。
- 直接调用 `installWalnutDicts` 时传入的是上面资源文件解析后的 setup 映射，**不能**直接传 `[{ value: "txt", text: "纯文本" }]` 这样的原始数据数组（数组传给 `installWalnutDicts` 在类型上就不匹配；强行绕过类型会把数组下标 `"0"`、`"1"` 当字典名逐个误注册）。
- 控件上的 `options`（如 `"#fileTypes"`、`"#areaByCountry(=countryCode)"`）和 `dictVars` 是 TiJS 消费字典时的入参，不是 `Walnut.init` 的 `dicts`，也不是 `WnDictSetup` 的字段。

## 主要 API

### `installWalnutDicts`（包根公共导出）

签名（`src/core/wn-dict.ts` 第 201 行声明，本任务起由包根正式导出）：

```text
installWalnutDicts(dicts?: Record<string, WnDictSetup>): void
```

- **导出入口链**：`src/core/wn-dict.ts` 导出函数 → `src/core/wn.ts` 再导出 `./wn-dict` → `src/core/index.ts`（`export * from './wn'`）与 `src/index.ts` 转发到包根；类型入口 `index.d.ts` 经 `./src/core` 同样导出。运行时因为 `src/core/index.ts` 把 `./wn` 命名空间挂到 `globalThis.Wn`（尚不存在时），`Wn.installWalnutDicts` 与包根导入的是同一个函数引用。
- **返回值**：固定返回 `undefined`（`dicts` 为空或 `undefined` 时提前返回；否则遍历 `_.keys(dicts)` 逐个注册，不返回字典实例或注册表句柄）。
- **调用时机**：
  1. 常规应用内由 `Walnut.init` → `loadDicts` 自动调用，业务无需手动调用；
  2. 宿主在登录后加载受保护资源，或业务自己用 `fetch` / `Walnut.loadJson` 拿到资源对象后手动调用时，才需要直接调用它。
- **重复初始化行为**（由 TiJS 注册表语义决定，已由本仓测试锁定）：
  - **同名静态字典（`dynamic` 不为真）**：走 `Dicts.getOrCreate(options, dictName)`。若 `dictName` 已存在于 TiJS 静态字典表，**直接保留旧实例、忽略新配置**（first-wins），不覆盖、不抛错、不告警，也不清空旧实例数据缓存。
  - **同名动态字典（`dynamic: true`）**：走 `Dicts.createDynamicDict(creator, dictName)`，会**替换同名工厂 creator**，但 TiJS 动态工厂的实例缓存（键为 `name.key`）**不会被清空**：此前已创建过的 `name.key` 继续返回旧实例，只有尚未创建的新 `key` 才用新 creator 生成实例。

### `Walnut.loadDicts` 与 `ServerConfig.dicts` 加载链

`ServerConfig.dicts` 继承自 `DomainConfig.dicts`（`src/_types/wn-server-config.ts` 第 26 行），类型是 `string | string[]`。完整调用链与各步数据形态如下（行号对应本仓库当前 `src/core/wn-server.ts`）：

```text
Walnut.init(conf: ServerConfig)                         :216-227（保存 this._conf，resolve 返回 conf）
  → this._setup_config(conf)                            :240-264
      if (conf.dicts) await this.loadDicts("public")     :250-252（在 loadLoginSetup 之前）
        → paths = this._conf.dicts，空则直接 return        :800-803
        → loadPublicContents(paths)                      :806-807 → :716-730
            只保留 startsWith("load://") 的路径           :721-725（非 load:// 路径在此被过滤）
          → loadContentAsList → loadContent               :680-704 → :630-668
              并发加载；非空结果按「完成先后」push 进数组    :688-702（不保证等于配置书写顺序）
              getAppStaticPath(去掉 load:// 后的路径)       :647 → :304-308（serverBase 默认 "/"）
              fetch(loadPath, { signal }) → resp.text()   :648-649（不检查 resp.ok）
        → 对每个非空文本 result：JSON5.parse(result)        :812-815
          → installWalnutDicts(json)                      :815（此处 json 类型为 Record<string, WnDictSetup>）
      ... 之后 loadLoginSetup() 请求 /a/login_mode         :260 → :274-288（无 try/catch，fetch 拒绝会使 init reject）
登录后受保护资源（非 load:// 路径）：
  Walnut.loadDicts("protected")                         :800-818
    → loadProtectedContents(paths)                       :742-757（只保留不以 load:// 开头的路径）
    → loadContent 走 /o/content?str=<encodeURIComponent>  :656-664（需 this._ticket 存在，否则返回 null）
  或由宿主调用 loadMyDynmicUISettings()                  :1089-1110（有 _ticket 时并发调 loadDicts("protected") 并置 isDynamicUIReady）
```

注意以下边界：

1. **`load://` 前缀是公共阶段与受保护阶段的分流开关，不只是装饰。** 如果给 `ServerConfig.dicts` 写了 `"dicts/a.json"` 或 `"/static/dicts.json"` 这类不带 `load://` 的路径，它们在 `init` 的 `"public"` 阶段会被 `loadPublicContents` **直接过滤掉，一个字节也不会请求**；它们只会在 `"protected"` 阶段且已持有票据时按 Walnut 对象路径经 `/o/content?str=...` 读取。
2. **两级 `load://` 不要混淆**：`ServerConfig.dicts` 里的 `load://dicts/common-dicts.json` 是**字典配置文件本身**的路径，由 `loadDicts` 拉文本并 `JSON5.parse`；配置文件里某个 `WnDictSetup.data` 也可以再写 `"load://dicts/rows.json"`，那是**字典行数据**的路径，在控件真正 `getData()` 时才经 `Walnut.loadJson` → `loadContent` 拉取并解析（`loadJson` 对解析失败只 `console.error` 并返回 `undefined`，见 `:874-887`）。而**配置文件本身** JSON5 语法错误在 `loadDicts` 内直接抛出，`Walnut.init` 会 reject，不会被吞掉。
3. **`loadMyDynmicUISettings` 在本仓 `src/` 内没有内部调用点，真实调用方在宿主应用**：例如只读外部工程 `wn-hub` 的 `wn-hub/src/app/WnHubApp.vue`（第 72–108 行）在 `loadMySettings` 中与 `_sidebar.reload(...)` 一起调用 `Walnut.loadMyDynmicUISettings()`，并把它作为 `session.signIn(info, loadMySettings)` 登录成功回调和 `session.reload(loadMySettings)` 会话恢复回调传入，同时用 `appLoading` 挡住字典控件直到资源就绪。业务也可以自行调用 `Walnut.loadDicts("protected")`。`loadDicts` 本身不传缓存选项给 `loadContent`，但静态字典首次注册后受 `getOrCreate` 保护不会被同名重复安装覆盖。

### `WnDictSetup` 字段与静态 `input` 边界

`WnDictSetup` 定义于 `src/_types/wn-server-config.ts` 第 51–75 行，全部键只有以下 9 个（**没有** `match`、`tidy`、`mustInOptions` 键）：

- **`dynamic?: boolean`**（第 55 行）：决定注册方式，而不是决定 `data` 来自本地还是网络。
  - `false` / 未设（静态分支）：`makeWalnutDictOptions(_setup)` 编译后经 `Dicts.getOrCreate(options, dictName)` 注册为按名共享的单个静态字典实例（即使 `data` 是远程命令，整个字典也只有这一份命名实例）。`dynamic` 与 `data` 的来源正交：静态字典的 `data` 同样可以是远程命令或 `load://` 资源。
  - `true`（动态分支）：`makeWalnutDynamicDictCreator` 生成工厂 `(vars) => TiDict` 并调 `Dicts.createDynamicDict(creator, dictName)`；**不会**写入 `Dicts` 的静态命名实例表（所以 `Dicts.getDict(dictName)` / `Dicts.hasDict(dictName)` 为假，必须用动态入口或控件动态 `options` 获取）。
- **`data?: string | Vars[]`**（第 72 行）：`src/core/wn-dict.ts` 第 23–55 行 `makeWalnutDictGetData` 分三种情况：
  - 数组：加载器直接 resolve 该数组（再交给 TiJS `DictImpl` 做非空缓存与 `cloneDeep` 返回）。
  - 以 `load://` 开头的字符串：调 `Walnut.loadJson(data, { signal })` 拉取并 JSON5 解析行数据。
  - 其他非空字符串：视为 Walnut 命令，调 `Walnut.exec(data, { as: "json", input, signal })` 执行并把 JSON 结果作为字典行。
  - 未提供（falsy）：加载器 resolve `[]`（注意 TiJS `getData` 对空数组缓存每次都会重载，见下方 TiJS 对齐节）。
- **`query?: string`**（第 73 行）：按输入查询候选的**命令模板**（`src/core/wn-dict.ts` 第 57–81 行）。调用时若查询入参 `input` 是对象则直接作为模板上下文，否则包装成 `{ val: input }`（如 `queryData("kw")` 可配模板中的 `${val}`），渲染后执行 `Walnut.exec(cmdText, { as: "json", input: execInput, signal })`。未配置或空串时返回 `undefined`，由 TiJS `makeDictOptions` 使用默认 `dft_query` 本地匹配已加载数据（规则见下文 TiJS Match 对齐）。注意：`queryData` 本身**没有查询结果集缓存**（TiJS `DictImpl.queryData` 实现：非空参数交给查询 loader，空参数回退 `getData`）。
- **`item?: string`**（第 74 行）：按值查单项的**命令模板**（第 83–107 行），模板上下文规则同 `query`（非对象入参包装为 `{ val: input }`）。未配置或空串时用 TiJS 默认 `dft_get_item`（在已加载 `getData` 列表里按 `value` 宽松相等或 `_.isEqual` 找首行）。实例层 `getItem(val)` 会先查 `_cache_item`，命中则不执行命令。
- **`input?: any`**（第 59 行）——**当前仅动态字典消费，静态字典配置会被忽略**：
  - 静态安装分支在 `src/core/wn-dict.ts` 第 215 行调用 `makeWalnutDictOptions(_setup)`，**没有传第二个参数 `input`**；而命令加载器（`data` 命令、`query`、`item`）的标准输入只取自 `makeWalnutDictOptions(setup, input)` 的第二参（第 109–129 行）。所以静态 setup 里写 `input: "xxx"`，上述三个 `Walnut.exec` 的 `input` 选项仍然是 `undefined`（本任务测试已用 mock 锁定）。
  - 动态分支才在 `makeWalnutDynamicDictCreator`（第 165–199 行）中用 `__prepare_dyn_dict_input(setup.input)` 经 TiJS `Util.buildExplainer` 预编译（第 172 行），每次 `creator(vars)` 执行时以 `vars` 解释一次（第 182 行）：结果为 `nil`（`null`/`undefined`）则不传标准输入；非字符串结果用 `JSON.stringify` 转成字符串；字符串结果原样作为标准输入（第 151–161 行）。常用表达式写法：`"=filterObj"` 从上下文变量 `vars.filterObj` 取值，`"普通文本"` 作为固定字符串，`"->模板 ${x}"` 按模板渲染。该字符串再作为 `execInput` 进入动态 `data`（当 `data` 是命令时）、`query`、`item` 的 `exec` `input` 选项。
  - 它是 **Walnut 命令的标准输入（stdin）**，与控件的 `dictVars` 或 box3 的 `hintVars`/`boxVars` 都不是同一个参数。本任务不改动这一 legacy 行为（不让静态 `input` 突然生效，以免改变既有命令请求负载）。
- **`value?: string` / `text?: string` / `tip?: string`**（第 64–67 行）：字段抽取路径，传给 TiJS `makeDictOptions`；缺省分别回退为 `"value"`、`"text"`、`"tip"`。生产数据建议显式提供稳定的 `value` 字段映射（TiJS 标准链缺 value 时的真实边界见 T-DICT 文档，不要依赖行号回退）。
- **`icon?: string | SelectValueArm<string, Vars>`**（第 66 行）：字符串时作为图标字段路径；数组形式时经 `Util.buildSelectArms(setup.icon)` 编译成按行上下文匹配的函数（`src/core/wn-dict.ts` 第 114–120 行），未命中前序条件时回退到数组中的裸字符串兜底项。TiJS 侧缺省默认字段为 `"icon"`。

### 静态与动态字典消费数据流（`options` / `dictVars` / `name.key`）

静态字典消费数据流：

```text
WnDictSetup（dynamic 未设/false）
  → installWalnutDicts 静态分支 → Dicts.makeDictOptions → Dicts.getOrCreate(options, dictName)
  → 写入 TiJS 静态注册表（Dicts.getDict / checkDict 按 dictName 可取）
  → 控件 options: "#fileTypes"（或 "fileTypes" / "@Dict:fileTypes"）
  → useDict / useOptions 经 dictReferName 去前缀、explainDictName 解析 → Dicts.checkDict(name)（未注册抛 Error）
  → 实例内请求与缓存：getData 非空复用 _cache_data；getItem 先查 _cache_item；queryData 非空走 query 加载器
```

动态字典消费短数据流（重点看 `dictVars` 如何参与首次请求与后续缓存复用）：

```text
服务端字典配置（dynamic: true 的 WnDictSetup：命令/模板 + input 表达式）
  → installWalnutDicts 生成 creator(vars) 并 Dicts.createDynamicDict(creator, name) 注册到 TiJS 动态工厂
  → 控件 options: "#name(=category)" + dictVars（表单 comConf 中或组件 Props 上）
  → useDict / useOptions：explainDictName 得 name 与 dictKey="category"，取 key = dictVars[dictKey]
      · key 为 falsy（""、0、false、null、undefined）→ 返回 undefined（不取字典、不发请求、不抛错）
      · key 非 falsy → Dicts.checkDynamicDict(name, key, dictVars)
  → 工厂实例缓存键 `${name}.${key}`（key 为数组时用 "." join 成多级键；无淘汰机制）
      · 已存在 name.key → 直接复用旧实例：即使本次 dictVars 其他字段变了，也不会重跑 creator 或重渲染命令
      · 不存在 name.key → 调 creator(dictVars)：完整 dictVars 首次渲染 data/query/item 模板并解释 input
                        → 生成匿名 TiDict（Dicts.getOrCreate(options) 不传名，不进静态命名表）并写入缓存
  → 拿到实例后再按实例内缓存规则请求：getData 非空复用（clearCache() 只清实例数据缓存、不销毁 name.key 槽位，
      下次 getData 仍用首次 creator 闭包里已渲染好的命令与 input 重发）；getItem 命中 _cache_item 复用
```

由此得出一条实用规则：**凡是 creator 渲染命令时用到的上下文变量，都应该能反映在它对应的 `key`（即 `dictVars` 里 `(=key)` 指向的变量）中**。如果 `creator` 的命令依赖 `countryCode`，而 `key` 却取自不相关的 `userId`，那么 `countryCode` 变了但 `userId` 没变时，控件仍会复用旧 `name.key` 实例的旧命令。同一份字典只是想按父字段筛子集或清空子字段旧值时，优先用 TiJS 的 `optionFilter` / `linkFields`，不必滥用动态字典。

动态 `query` / `item` 模板还要注意一次「两次渲染」事实：`creator(vars)` 在第 179–181 行先用完整 `vars` 把 `setup.data/query/item` 字符串各渲染一次；渲染后的 `query`/`item` 字符串随后传给 `makeWalnutDictOptions`（第 184–195 行），其中 `makeWalnutDictQueryItems` / `makeWalnutDictGetItem` 又会对其 `Tmpl.parse` 一次并在 `queryData`/`getItem` 调用时二次渲染（第 66、92 行）。因此动态 `query`/`item` 中若写 `${val}`，而 `val` 不在首次 `dictVars` 里，第一次渲染就会被清空；动态配置中建议模板只放 `vars` 里的上下文变量（如 `${countryCode}`），查询关键字过滤交给未配置 `query` 时的本地默认匹配或经实测的二次模板写法。

四种组合的模板渲染与标准输入一览（均可由 `src/core/wn-dict.ts` 对应行核对）：

| 分支与字段 | 命令模板是否渲染、用谁作上下文 | `Walnut.exec` 的 `input` 来源 |
| --- | --- | --- |
| 静态 `data`（命令字符串） | **不渲染模板**，原样作为命令文本执行 | `undefined`（忽略 `setup.input`） |
| 静态 `query` / `item` | `Tmpl.parse` 一次，每次调用用查询/查项入参渲染（非对象包装为 `{ val: input }`） | `undefined`（忽略 `setup.input`） |
| 动态 `data` | creator 首次调用时用完整 `vars` 渲染一次 | 动态 `input` 解释结果（对象转 JSON 字符串） |
| 动态 `query` / `item` | creator 先用 `vars` 渲染一次，之后每次查询/查项再用入参二次渲染 | 动态 `input` 解释结果（同上） |

### 控件侧 `options`、`dictVars` 与两个 `dynamic` 的区别

控件经 TiJS 的 `useDict` 或 `useOptions` 消费字典，二者对**字典名字符串分支**的解析与取实例逻辑一致，但返回形态和数组分支字段映射参数名不同（详细差异以 TiJS 文档为准，不在此复制全表）：

- `useDict({ options, dictVars })`（参数类型 `DictProps`）：直接返回 `TiDict | undefined`；字段映射参数名是 `getIcon / getText / getTip / getValue`（只在 `options` 为原始数组时生效）。box3 输入链（`TiInput` 等）、`TiLabel`、`TiLabelTags`、`TiDropTag`、`TiMultiDroplist` 走 `useDict`。
- `useOptions({ options, dictVars })`（参数类型 `OptionsProps`）：返回 `{ dict }`（普通属性，非 `Ref`）；字段映射参数名是 `getOptionIcon / getOptionText / getOptionTip / getOptionValue`（同样只在原始数组分支生效）。`TiTransfer`、`TiCheckList`、`TiRadioList` 等调用它；注意 `TiSwitcher` 只传了部分字段，`TiSorter` 只传 `{ options: props.options }`（不透传 `dictVars`）——「Props 里声明了 `dictVars`」不等于「该组件内一定透传给构建 hook」，具体组件以其自身接线为准。

`options` 字典名写法规则（TiJS `dictReferName` + `explainDictName`）：

- 静态：`"#fileTypes"`、`"@Dict:fileTypes"` 或裸 `"fileTypes"` 等价；未注册时 `checkDict` 抛 `Error`。
- 动态：`"#areaByCountry(=countryCode)"` —— 恰好一个以 `=` 开头的参数才解析出 `dynamic: true` 与 `dictKey: "countryCode"`，随后到 `dictVars.countryCode` 取值（支持嵌套路径如 `=form.countryCode` 对应 `_.get(dictVars, ...)`）。多参数、普通参数 `(a,b)` 不会走动态分支，且 `args` 当前不会被这两个 hook 用于自动过滤子集；`":.icon"` 这类 `vkey` 也会被解析但当前不被 `useDict`/`useOptions` 用于切换展示字段。

**两个不同层次的 `dynamic` 字段，切勿混为一谈**：

1. `WnDictSetup.dynamic`（字典资源 JSON 里）：决定是否在 `Dicts` 动态工厂里注册 creator。
2. TiJS 表单字段项上的 `dynamic: true`（`TiForm` / `TiGridFields` 字段配置里）：决定是否先把 `comConf` 里的 `"=字段"` 表达式解释成表单当前真实值。没有字段级 `dynamic: true`，`dictVars: { "countryCode": "=countryCode" }` 里的 `"=countryCode"` 字符串不会被求值；而在 Vue 模板里直接写 `:dict-vars="{ countryCode: formData.countryCode }"` 传的是真实值，不需要也不应该加引号写成 `"=..."`。

下面是一个与上文 `areaByCountry` 字典配套的直接模板写法（`xml` 标签在 TiJS 组件上对应 `options` 与 `dictVars` 两个 Props）：

```xml
<TiDroplist options="#areaByCountry(=countryCode)" :dict-vars="{ countryCode: 'CN' }" />
```

表单字段配置里的写法（注意外层 `dynamic: true` 是让 `comConf` 的 `"=countryCode"` 被求值）：

```json
{
  "title": "城市",
  "name": "cityCode",
  "dynamic": true,
  "comType": "TiDroplist",
  "comConf": {
    "options": "#areaByCountry(=countryCode)",
    "dictVars": { "countryCode": "=countryCode" }
  }
}
```

### 与 TiJS 字典契约（T-DICT 定稿）的对齐与参数名边界

以下通用机制全部由 TiJS 定义和维护，本篇只说明 Walnut 扩展点与参数名对应关系，不复制第二套定义。引用格式为本仓库规范要求的**工作区根相对纯文本路径**（非 Markdown 链接；对应 T-DICT 已合入 TiJS 本地集成分支的定稿内容，相关章节名已逐节核对）：

- **默认 Match / 查询契约**：`WnDictSetup` 没有 `match` 配置键。当 `query` 未配置（空）时，TiJS `makeDictOptions` 使用默认 `dft_query` 遍历 `getData` 并调用 `isMatched`（默认 `dft_is_matched`）：
  - 查询值是字符串：`text` 与 `value` 转小写做包含匹配；`^` 开头按正则匹配；`[...]`/`(...)` 形式按数值区间匹配。
  - 查询值是非字符串：`Match.parse(val)` 生成匹配器，分别对 `std.value` 或 `std.text` 测试。注意传 `{ hint: "A" }` 这类对象会被当成字段 `hint` 的条件，而标准项字段是 `value`/`text`，容易查不到——调用 `dict.queryData` 时优先传字符串关键字。
  - 定位文档：`tijs/doc/reference/10.concepts/06-dict-model.md`（「字典接口：`IDict`」小节中 `queryData` 与 `isMatched` 条目、「字典配置：`DictSetup`」小节）。另注意 T-DICT 修复的「`DictSetup.item` 传非函数 `Match` 匹配对象」属于 TiJS 原生 `DictSetup` 形态（该 loader 取固定条件首条命中行）；Walnut `WnDictSetup.item` 类型是 `string` 命令模板，适配器只向 TiJS 传函数或 `undefined`，因此 Walnut 侧没有 `item` Match 对象入参。
- **值规整 `tidy` 契约**：在 TiJS 里「tidy」对应的正式 API 名是 **`tidyValue(val, mode?)`**（不是字典配置键 `tidy`）。`tidyValue` 的四段执行顺序固定为 `head → main → dict → tail`（不受 `mode` 数组书写顺序影响；`mode` 缺省或 `[]` 全开）；其中 `dict` 段仅在 hook setup 时 `mustInOptions && dict` 同时成立才挂载，未命中时返回 `undefined` 并继续传给 `tail` 段。`useValueInput` 当前仅被 `useValueBox` 聚合、**无现行组件直接消费**；现行 box3 输入链（`TiInput` 等）的 `mustInOptions` 在 `tryNotifyChange` 里按未命中清 `null` 处理，`TiDroplist` 内嵌 `TiInput` 固定 `mustInOptions: true`，各链并不统一。
  - 定位文档：`tijs/doc/reference/40.features/value/use-value-input.md`（「规整管线 `tidyValue`」「值翻译 `translateValue`」小节）与 `tijs/doc/reference/10.concepts/06-dict-model.md`（「控件消费方式」小节下的「各链 `mustInOptions` 对照主表」，以及「box3 的提示烹饪：renderHint、hintVars 与 tipUseHint」小节）。
  - 参数名边界：不要把这些 TiJS 参数名写进 Walnut `WnDictSetup`：`WnDictSetup` 里表示命令标准输入的键是 `input`（且仅动态消费）；控件字典上下文参数名统一是 **`dictVars`**（不是 `boxVars`、`hintVars` 或 `optionFilterVars`）；「值必须在选项内」在 TiJS 叫 `mustInOptions`；box3 远程提示烹饪开关叫 `tipUseHint`，模板参数叫 `renderHint` / `hintVars`。
- **缓存契约**：
  - 实例内缓存：`getData(force?)` 只在 `_cache_data` 非空且 `force` 不为真时复用缓存，空数组结果下一次普通 `getData()` 仍会重载；返回的是 `_.cloneDeep` 副本；`getItem(val)` 命中 `_cache_item` 时不调用 `item` 加载器；`clearCache()` 清空这两个实例级缓存。
  - 文本/查项 Promise 契约：`getText/getTip/getIcon` 返回 `Promise<string>`，内部走 `checkItem`，未命中会 reject **字符串** `'Item NoExists: ' + val`（不是 `Error` 实例），使用方必须 `await` 并兜底。
  - 注册表缓存：静态 `getOrCreate` 同名不覆盖，动态实例按 `name.key` 缓存且无淘汰机制（key 基数大时注意增长）。`clearCache()` 只清某个实例的数据/查项缓存，**不会**把实例从静态注册表或动态 `name.key` 缓存中移除。
  - 定位文档：`tijs/doc/reference/10.concepts/06-dict-model.md`（「字典接口：`IDict`」「静态字典与动态字典」「关键细节」小节）与 `tijs/doc/reference/20.core-utils/30-dicts.md`（「静态字典注册表」「动态字典注册表」「注意事项」小节）。
- **控件构建器参数与适用组件**：`options` / `dictVars` / `mustInOptions` / `getOption*` 与 `getIcon` 系列的区别、各组件真实调用方（含 `TiSorter` 不透传 `dictVars`）定位见 `tijs/doc/reference/40.features/options/use-options.md`（「适用组件与调用方」「输入 Props」「在表单字段里用动态字典」「注意事项」小节）与 `tijs/doc/reference/40.features/options/use-dict.md`（「适用组件」「输入 Props」「返回值 API」小节）。
- **级联选型（动态字典 vs `optionFilter` vs `linkFields`）**：按父字段换字典、同字典筛子集、清空子字段旧值是三件事；动态字典与 `optionFilter` 只换候选不自动清旧值。选型与完整示例见 `tijs/doc/reference/10.concepts/06-dict-model.md`（「依赖表单上下文的三种做法」小节）与 `tijs/doc/reference/40.features/options/options-cascade.md`（「先分清三件事」「方案 A：同一份字典，按父字段过滤」「方案 B：动态字典（按父值换一份字典）」小节）。

## 典型用法

### 主路径：`Walnut.init({ dicts: ["资源路径"] })`

把字典资源放到应用静态目录（例如前端 `public/dicts/common-dicts.json`），用 `load://` 加相对 `serverBase` 的路径配置进 `ServerConfig.dicts`。资源文件支持 JSON5 语法（下面示例本身是严格合法 JSON，JSON5 解析同样兼容）：

```json
{
  "fileTypes": {
    "data": [
      { "value": "txt", "text": "纯文本" },
      { "value": "json", "text": "JSON 配置" }
    ],
    "value": "value",
    "text": "text",
    "tip": "text"
  },
  "areaByCountry": {
    "dynamic": true,
    "data": "area list ${countryCode}",
    "input": "=filter",
    "value": "code",
    "text": "name"
  }
}
```

上面 `areaByCountry.data` 的 `"area list ${countryCode}"` 是演示模板插值的命令文本（`area list` 仅为示意命令名，真实命令名与返回行结构由你的 Walnut 服务端保证；首次 `dictVars` 如 `{ countryCode: "CN", filter: { enabled: true } }` 会把 `data` 渲染成 `"area list CN"`，并把 `input` 解释成对象后序列化为 `'{"enabled":true}'` 作为 `exec` 标准输入）。

应用入口初始化（注意 `Walnut.init` 末尾会请求 `/a/login_mode`，服务端必须可达；离线纯前端 smoke 不要调用它）：

```ts
import { Walnut } from "@site0/ti-walnut";

export async function initAppWithDicts() {
  return Walnut.init({
    protocal: "http",
    host: "127.0.0.1",
    port: 8080,
    apiPrefix: "/api",
    // ServerConfig.dicts 只接受资源路径 string | string[]，不能写内联 setup 对象
    dicts: ["load://dicts/common-dicts.json"],
  });
}
```

### 直接调用 `installWalnutDicts`（已解析的 setup 映射）

适用于资源已由宿主/业务自行拉取并解析、或不走 `ServerConfig.dicts` 的本地预置场景。包根导入 `@site0/ti-walnut` 即可拿到函数；入参是**资源文件解析后的 setup 映射 `Record<string, WnDictSetup>`**，不是原始行数据数组：

```ts
import { installWalnutDicts } from "@site0/ti-walnut";
import type { WnDictSetup } from "@site0/ti-walnut";

export function installLocalWalnutDicts(): void {
  const setupMap: Record<string, WnDictSetup> = {
    localMimeTypes: {
      data: [
        { value: "txt", text: "纯文本" },
        { value: "pdf", text: "PDF 文档" },
      ],
      value: "value",
      text: "text",
    },
  };
  // 返回值为 undefined；同名静态字典若已注册，保留首次实例
  return installWalnutDicts(setupMap);
}
```

### 在代码里用 `options` 与 `dictVars` 消费已注册字典

下面的函数假设 `areaByCountry` 已通过前面的资源 JSON 安装为动态字典（返回 `TiDict` 实例；`dictVars.countryCode` 为空串等 falsy 值时返回 `undefined`）：

```ts
import { useDict, useOptions } from "@site0/tijs";

export function resolveAreaDict(countryCode: string, filter: Record<string, unknown>) {
  const dictVars = { countryCode, filter };
  // 两种构建器对「字典名 + 动态键」的解析一致：都返回同一个 name.key 缓存实例
  const direct = useDict({ options: "#areaByCountry(=countryCode)", dictVars });
  const viaOptions = useOptions({ options: "areaByCountry(=countryCode)", dictVars }).dict;
  return { direct, viaOptions };
}
```

## 注意事项

- **先注册、后使用**：静态字符串字典未注册时 `useDict`/`useOptions` 内部 `checkDict` 抛 `Error("Dictionay<...> NOT Exists!!!")`；动态字典未注册 creator 时 `checkDynamicDict` 抛 `Error("Dynamic Dictionary<name.key> NOT Exists!!!")`，但动态上下文键缺失（falsy）时是在进入 `checkDynamicDict` 之前返回 `undefined`，不抛错。渲染控件前先确保字典已安装或判空。
- **静态同名后写不生效，想更新实例要显式处理**：`installWalnutDicts` 静态分支用 `getOrCreate` 故意保护既有实例。如果确实需要替换已注册的静态实例，需业务自行通过 TiJS `Dicts.createDict(newOptions, name)` 或 `Dicts.setDict(name, dict)` 显式覆盖（不属于 `installWalnutDicts` 的隐式职责）；只是想刷新某个实例的数据，用该实例的 `getData(true)` 或 `clearCache()` 后重读。
- **动态字典 key 必须包含命令真正依赖的上下文**：`name.key` 相同就复用实例，其他 `dictVars` 字段变化不会让 creator 重跑；`dictVars` 取到的 `key` 为 falsy 时不创建也不返回字典实例。不要把大对象随机序列化当 key 造成无上限实例增长。
- **静态 `input` 当前无效，不要配了再等后端收到**：需要给命令传标准输入时，用 `dynamic: true` 动态字典的 `input` 表达式；静态 `query`/`item` 可用命令模板写参数（用查询/查项入参作上下文）；但注意静态 `data` 字符串命令本身**不做模板渲染**，直接原样传给 `Walnut.exec`。
- **异步错误边界分开看**：字典配置文件 `JSON5.parse` 失败或 `load://` 公共静态请求 `fetch` reject 会让 `loadDicts` / `Walnut.init` 拒绝；但静态行数据 `data: "load://..."` 走 `Walnut.loadJson` 内部有 `try/catch`，JSON5 解析失败时只打印 `console.error` 并返回 `undefined`，而 `Walnut.exec` 命令错误按其自身 legacy 规则处理。
- **多文件并行加载顺序**：`ServerConfig.dicts` 配多个资源文件时，`loadContentAsList` 并发请求并按完成先后收集非空文本；由于静态同名 first-wins，两个文件定义同一个静态字典名时以「先完成加载并注册的那个」为准，不应依赖数组书写顺序做覆盖。

## 延伸阅读

- **源码入口**
  - `src/core/wn-dict.ts` —— `installWalnutDicts` 与 `WnDictSetup` → TiJS `DictSetup`/动态 creator 适配实现。
  - `src/core/wn.ts` —— core 公共出口桶，经 `./wn-dict` 再导出 `installWalnutDicts`。
  - `src/core/wn-server.ts` —— `Walnut.init`、`_setup_config`、`loadDicts`、`loadPublicContents`、`loadProtectedContents` 与 `loadMyDynmicUISettings`。
  - `src/_types/wn-server-config.ts` —— `ServerConfig` / `DomainConfig.dicts` 与 `WnDictSetup` 类型定义。
- **相关文档**
  - [快速上手](../00.start-here/01-getting-started.md) —— `Walnut.init` 网络边界与 `ServerConfig` 最小配置。
  - [Walnut 服务单例](10-walnut-server.md) —— `Walnut` 单例的资源加载、JSON5 读取与命令执行。
  - TiJS 字典模型与 Match/缓存机制（纯文本跨库路径）：`tijs/doc/reference/10.concepts/06-dict-model.md`。
  - TiJS `Dicts` 注册表 API（纯文本跨库路径）：`tijs/doc/reference/20.core-utils/30-dicts.md`。
  - TiJS 控件侧字典构建（纯文本跨库路径）：`tijs/doc/reference/40.features/options/use-options.md`、`tijs/doc/reference/40.features/options/use-dict.md`。
  - TiJS 值规整与级联过滤（纯文本跨库路径）：`tijs/doc/reference/40.features/value/use-value-input.md`、`tijs/doc/reference/40.features/options/options-cascade.md`。
