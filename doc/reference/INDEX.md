---
title: 参考手册总索引
keywords: [INDEX, 索引, 文档目录, 篇目清单]
status: done
---

# 参考手册总索引

> 按分区汇总全部正式篇目。新增、删除或改名时同步更新本页、所属分区 README 与 SOURCEMAP。

## 总览

- [Ti Walnut 参考手册](README.md)：分区导航、阅读顺序与状态口径；关键词：参考手册, reference, Ti Walnut, 文档索引, Vue, Walnut

## 00.start-here 入门

- [入门导引](00.start-here/README.md)：ESM 导入副作用、标准字段/列初始化、样式与第一个组件的阅读顺序。
- [快速上手](00.start-here/01-getting-started.md)：安装、Walnut CSS 与 TiJS Sass 样式、标准字段/列初始化 `main.ts`、服务配置与对象浏览器 smoke。

## 10.concepts 概念机制

- [核心概念机制](10.concepts/README.md)：共同地基与篇目导航。
- [架构分层](10.concepts/01-architecture.md)：core、features、stores、components 的数据流。
- [组件注册模型](10.concepts/02-component-registration.md)：导入副作用、注册名与目录分类；关键词：组件注册, TiComInfo, tiPutComponents, installTiComponents, 注册名
- [服务与会话](10.concepts/03-server-session.md)：服务单例、票据三层清理与 401 处理、change_session 宏时序与共享会话。
- [Walnut 对象模型](10.concepts/04-obj-model.md)：元数据、内容、路径和指纹。
- [数据 store 模型](10.concepts/05-data-stores.md)：远端快照、本地草稿和冲突。

## 20.core 服务与工具

- [Core 服务与工具](20.core/README.md)：core 分区导航。
- [Walnut 服务单例](20.core/10-walnut-server.md)：配置、请求头合并、命令 legacy/strict 与 401 清理、上传与取消 API。
- [对象与命令工具](20.core/20-wn-util.md)：路径拼接与 `normalizeFullPath` 环境展开、参数、图标、指纹与内容判断。
- [Walnut 字典适配](20.core/30-wn-dict.md)：`installWalnutDicts` 包根导出、`Walnut.init` 字典资源加载链与静态/动态字典契约。

## 30.components 组件

- [组件总目录](30.components/README.md)：当前 28 个默认注册组件（6 组）的唯一全量清单；关键词：组件, components, WnObj, WnHub, 注册组件, 28

### action

- [WnObjCrumb](30.components/action/wn-obj-crumb.md)：对象路径面包屑导航，点击回传原始 WnObj；关键词：WnObjCrumb, 对象面包屑, 路径导航, breadcrumb, crumb, WnObj, TiCrumb, 面包屑

### edit

- [WnSetupTheme](30.components/edit/wn-setup-theme.md)：主题设置编辑器最小契约：value 默认、change 载荷与 autoPreview 换肤边界；关键词：WnSetupTheme, 主题设置编辑器, theme, autoPreview, EDIT
- [WnSliderEditor](30.components/edit/wn-slider-editor.md)：幻灯片编辑器最小契约：必填 upload、valueType 序列化与上传后 change 边界；关键词：WnSliderEditor, 幻灯片编辑器, slider, upload, valueType, TILE

### input

- [WnObjMultiUploadTiles](30.components/input/wn-obj-multi-upload-tiles.md)：多文件上传贴片组登记页；关键词：WnObjMultiUploadTiles, 多文件上传贴片组, 组件, VIEW, remove, 多文件上传
- [WnObjTitle](30.components/input/wn-obj-title.md)：对象图标、标题、提示和快捷重命名；关键词：WnObjTitle, 对象标题, 重命名, 双击编辑, prefixIcons, CommonProps
- [WnObjUploadBar](30.components/input/wn-obj-upload-bar.md)：单对象上传条登记页；关键词：WnObjUploadBar, 单对象上传条, 组件, INPUT, canRemoveFile, onRemoveFile, choose-file
- [WnObjUploadTile](30.components/input/wn-obj-upload-tile.md)：单对象上传贴片登记页；关键词：WnObjUploadTile, 单对象上传贴片, 组件, INPUT, canRemoveFile, clearButton

### shelf 与 tile

- [WnLazyProxy](30.components/shelf/wn-lazzy-proxy.md)：懒加载代理容器（兼容旧名 WnLazzyProxy）；关键词：WnLazyProxy, WnLazzyProxy, 懒加载代理容器, 组件, SHELF, 懒加载
- [WnObjThumb](30.components/tile/wn-obj-thumb.md)：对象缩略卡片最小契约：文本后缀规则、默认字号/内边距与图标回调顺序；关键词：WnObjThumb, 对象缩略卡片, thumb, getStyle, prefixIcons, TILE

### view · 冲突与 Hub

- [WnConflictView](30.components/view/conflict/wn-conflict-view.md)：本地与远端双值及差异类型对比视图（无基线值列）最小契约；关键词：WnConflictView, 冲突对比视图, conflict, myValue, taValue, VIEW
- [WnHubAvatar](30.components/view/hub/wn-hub-avatar.md)：用户身份图标与管理员切号入口的宿主边界；关键词：WnHubAvatar, 管理员切号, 用户头像, loginSitePath, VIEW, Hub
- [WnHubFoot](30.components/view/hub/wn-hub-foot.md)：底部默认三组内容、动态事件/复制分支与提示 maker；关键词：WnHubFoot, 底部状态栏, FootPart, tipMakers, 动态事件, Hub
- [WnHubSession](30.components/view/hub/wn-hub-session.md)：会话菜单、logout 意图与宿主 signOut 接线；关键词：WnHubSession, logout, signOut, 会话菜单, 修改密码, 切换用户
- [WnHubSideNav](30.components/view/hub/wn-hub-side-nav.md)：共享侧边栏数据、fire 事件与宿主路由/高亮责任；关键词：WnHubSideNav, useSidebar, 侧边导航, fire, appPath, TiSidebar
- [WnHubSky](30.components/view/hub/wn-hub-sky.md)：顶部全局字段与内嵌固定参数 Session 的边界；关键词：WnHubSky, 顶部区域, gohome, logout, 内嵌 Session, Hub

### view · 对象

- [WnObjBrowser](30.components/view/obj/wn-obj-browser.md)：worker/puppet 对象浏览器的边界与基本用法；关键词：WnObjBrowser, 对象浏览器, objList, homePath, worker, puppet
- [WnObjBrowserSkyBar](30.components/view/obj/wn-obj-browser-sky-bar.md)：对象浏览器顶部操作条（面包屑展示、模式/详情切换与刷新事件）；关键词：WnObjBrowserSkyBar, 对象浏览器顶部操作条, 组件, VIEW
- [WnObjGallery](30.components/view/obj/wn-obj-gallery.md)：wall/table 可切换对象展示与上传入口适配；关键词：WnObjGallery, 对象列表的可切换展示形态, 组件, VIEW
- [WnObjList](30.components/view/obj/wn-obj-list.md)：WnObj 默认字段化的 TiList 薄封装；关键词：WnObjList, Walnut 对象列表, 组件, VIEW
- [WnObjMeta](30.components/view/obj/wn-obj-meta.md)：受控对象元数据表单与 diff 变更事件；关键词：WnObjMeta, 对象元数据表单, 组件, VIEW
- [WnObjPreview](30.components/view/obj/wn-obj-preview.md)：只读对象内容预览、类型分支与文本加载；关键词：WnObjPreview, 对象内容预览, 组件, VIEW
- [WnObjTable](30.components/view/obj/wn-obj-table.md)：默认对象列表格、受控选择与上传入口；关键词：WnObjTable, Walnut 对象表格, 组件, VIEW
- [WnObjViewer](30.components/view/obj/wn-obj-viewer.md)：元数据、预览、内容与块事件两段路由；关键词：WnObjViewer, 对象查看器, 元数据, 预览, 内容编辑, blocks
- [WnObjWall](30.components/view/obj/wn-obj-wall.md)：默认对象缩略图/图标卡片与选择载荷适配；关键词：WnObjWall, 对象墙贴布局, 组件, VIEW

### view · RDS 与其他

- [WnRdsBrowser](30.components/view/rds/wn-rds-browser.md)：RDS 浏览与编辑视图最小契约：dataStore/table/form、本地草稿与 create:item 现状；关键词：WnRdsBrowser, RDS 数据浏览与编辑视图, RDS, dataStore, create:item, VIEW
- [WnCmdRunner](30.components/view/misc/wn-cmd-runner.md)：Walnut 命令执行与输出视图（挂载执行、input 为 stdin）与事件时序；关键词：WnCmdRunner, Walnut 命令执行与输出视图, stdin, sucessAs, command, VIEW
- [WnSignin](30.components/view/misc/wn-signin.md)：登录表单 Props、事件、插槽与会话配合；关键词：WnSignin, WnSignIn, 登录, 表单, submit, session
- [WnSignInOTP](30.components/view/misc/wn-sign-in-otp.md)：密码与 OTP 组合登录表单最小契约（默认 PASSWD_ONLY、人机验证、冷却与 submit 载荷）；关键词：WnSignInOTP, OTP登录, 一次性密码, otp, captcha, 登录表单, PASSWD_AND_OTP, submit

## 40.features 数据与交互能力

- [Features 分区导航](40.features/README.md)：composable 能力总览。
- [useWnObj](40.features/use-wn-obj.md)：对象 CRUD、查询、祖先路径与内容读写。
- [useSqlx](40.features/use-sqlx.md)：SQLX 查询、计数、执行、DAO 缓存、legacy/strict 错误矩阵与变更合并辅助函数。
- [useWnObjUploader](40.features/use-wn-obj-uploader.md)：对象选择、上传、删除（canRemoveFile 与 onRemoveFile 顺序、legacy/strict rm）与值转换。
- [useUploadName](40.features/use-upload-name.md)：按时间与会话生成上传名。
- [useGlobalStatus](40.features/use-global-status.md)：应用级状态与单例重置规则。
- [useThing](40.features/use-thing.md)：既有 Thing 数据集读取、创建和更新。

## 50.stores 响应式数据模型

- [Stores 分区导航](50.stores/README.md)：按数据源、集合/单条、本地草稿与共享范围选型的 store 导航。
- [会话与认证](50.stores/session-auth.md)：共享会话和用户角色组合模型、saveChange 失败矩阵与草稿保留。
- [标准对象列表](50.stores/std-list.md)：对象查询、祖先加载、选择、编辑、内容和冲突。
- [标准对象 Meta](50.stores/std-meta.md)：单对象元数据与内容编辑（refreshWhenSave/patchRemote 当前未接线）。
- [RDS stores](50.stores/rds.md)：SQLX 列表、单记录和精简模型，以及 saveChange 默认逐路径行为与 strict 选项。
- [本地编辑与内容](50.stores/local-edit.md)：本地草稿、差异和 SQLX 变更。
- [GUI 与辅助 stores](50.stores/gui-and-utils.md)：侧边栏、布局模式和实体 ID 缓存。

## 101.dev 开发规范

- [开发者参考手册](101.dev/README.md)：工程流程、构建产物与 pack:check 等常用命令。
- [仓库源码布局](101.dev/01-source-layout.md)：包入口、分层和组件目录组成；关键词：源码布局, src, core, lib, types, index, pack:check, TiWalnut
- [新增一个组件](101.dev/02-add-component.md)：类型、视图、注册、导出、文档与验证；关键词：新增组件, TiComInfo, 注册, 导出, 文档
- [文档维护与验收](101.dev/03-documentation.md)：状态、索引、自动检查与站点构建；关键词：文档维护, docs:check, docs:build, INDEX, SOURCEMAP
