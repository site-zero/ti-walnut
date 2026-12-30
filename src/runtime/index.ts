/**
 * @site0/ti-walnut/runtime —— Walnut 按需两波加载入口。
 *
 * 与包根 @site0/ti-walnut 的关系：
 * - 包根保持「导入即全量预填 29 键」的老行为，默认供全量模式使用；
 * - 本入口不写全局预填副作用，只在调用 wnInitComponents / wnLoadGroup 时按组写入共享 TiJS 注册表（ALL_TI_COMS）；
 * - 组件类型与分组键使用 Walnut 自有 WnGroup / wn_mode_map，不修改 TiJS 的 ComGroup。
 */
import { App, Component, defineAsyncComponent } from "vue";
import type { TiComInfo } from "@site0/tijs";
import {
  installTiCoreI18n,
  putI18nMessages,
  tiGetComponent,
  tiPutComponents,
  toI18nLangKey,
  updateInstalledComponentsLangs,
} from "@site0/tijs/runtime";
import zh_cn from "../i18n/zh-cn.json";
import en_us from "../i18n/en-us.json";
import { WN_COM_METAS } from "../meta";
import type { WnComMeta } from "../meta";
import { GROUP_LOADERS } from "./group-loaders";
import type { WnGroupInfos } from "./group-loaders";
import {
  WN_GROUPS,
  WN_GROUP_MEMBERS,
  WN_GROUP_OF_COM_TYPE,
  wn_mode_map,
} from "./load-mode";
import type { WnGroup, WnMode } from "./load-mode";

export {
  WN_GROUPS,
  WN_GROUP_MEMBERS,
  WN_GROUP_OF_COM_TYPE,
  wn_mode_map,
} from "./load-mode";
export { WN_COM_METAS, wnGetComMeta } from "../meta";

export type { WnGroup, WnMode } from "./load-mode";
export type { WnComMeta } from "../meta";

export interface WnInitOptions {
  /**
   * 加载模式键（内置 `full` | `admin` | `site`，或经 `wnRegisterMode` 注册的自定义模式）。
   * 默认 `'full'`（全量模式：首屏一次性预加载全部 7 个分组）。
   */
  mode?: WnMode | (string & {});
  /** 语言键（默认 `'zh_cn'`，兼容 `'zh-cn'` 写法，内部归一化为 `zh_cn` 等 I18nLang 键） */
  lang?: string;
}

const groupPromises = new Map<WnGroup, Promise<WnGroupInfos>>();
let currentLang = "zh_cn";

function _isApp(v: unknown): v is App {
  return !!v && typeof (v as App).component === "function" && typeof (v as App).use === "function";
}

function _toKebab(input: string): string {
  return input
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .replace(/[\s_]+/g, "-")
    .toLowerCase();
}

function _resolveWalnutKey(comType: string): string | undefined {
  if (Object.prototype.hasOwnProperty.call(WN_COM_METAS, comType)) return comType;
  const target = _toKebab(comType);
  for (const key of Object.keys(WN_COM_METAS)) {
    if (_toKebab(key) === target) return key;
  }
  return undefined;
}

/** 用完整 Info（含真实 SFC 与原始 install）原地升级注册表项；条目不存在时经 tiPutComponents 创建 */
function _putFullInfo(key: string, info: TiComInfo): void {
  const existing = tiGetComponent(key, "") as unknown as Record<string, any> | undefined;
  if (existing) {
    existing.com = info.com;
    existing.install = info.install;
    if (info.race !== undefined) existing.race = info.race;
    if (info.icon !== undefined) existing.icon = info.icon;
    if (info.text !== undefined) existing.text = info.text;
    if (info.i18n) existing.i18n = info.i18n;
    const emits = (info.com as any)?.emits;
    if (Array.isArray(emits)) existing.events = [...emits];
  } else {
    tiPutComponents({ [key]: info });
  }
}

/** 为按需组件生成异步包装壳（渲染时触发所属分组整组加载） */
function _makeAsyncShell(meta: WnComMeta, key: string): Component {
  const group = meta.group || WN_GROUP_OF_COM_TYPE[key];
  return defineAsyncComponent({
    loader: async () => {
      const infos = await _loadGroupInfos(group);
      const found = infos[key]?.com;
      return found as Component;
    },
    loadingComponent: {
      template: `<div class="wn-async-loading">Loading ${key}...</div>`,
    },
    errorComponent: {
      template: `<div class="wn-async-error">Fail to load ${key}</div>`,
    },
  });
}

async function _loadGroupInfos(group: WnGroup): Promise<WnGroupInfos> {
  const loader = GROUP_LOADERS[group];
  if (!loader) {
    throw new Error(`TiWalnut: Unknown load group '${group}'`);
  }
  let p = groupPromises.get(group);
  if (!p) {
    p = loader();
    groupPromises.set(group, p);
  }
  const infos = await p;
  for (const key of WN_GROUP_MEMBERS[group] || []) {
    const info = infos[key];
    if (info) _putFullInfo(key, info);
  }
  // 合并该组组件 Info.i18n（懒加载分组首次加载后本地文案也可立即生效）
  updateInstalledComponentsLangs(currentLang);
  return infos;
}

/**
 * 加载指定分组（带 Promise 缓存，多次调用只下载/执行一次）。
 * 返回该组注册键 -> 真实 SFC 的映射；返回前已保证注册表内对应项原地升级为真实 SFC。
 */
export async function wnLoadGroup(group: WnGroup): Promise<Record<string, Component>> {
  if (!(group in GROUP_LOADERS)) {
    throw new Error(`TiWalnut: Unknown load group '${group}'`);
  }
  const infos = await _loadGroupInfos(group);
  const out: Record<string, Component> = {};
  for (const key of WN_GROUP_MEMBERS[group] || []) {
    if (infos[key]) out[key] = infos[key].com as Component;
  }
  return out;
}

/**
 * 按模式初始化 Walnut 组件（推荐在 app.mount 之前 await）。
 *
 * 两波加载：
 * - 第一波：并行预加载 mode 对应的全部首屏分组，把真实 SFC 写入 TiJS 共享注册表；
 * - 第二波：非首屏分组以 defineAsyncComponent 壳注册，JSON 中实际渲染对应 comType 时自动整组拉取。
 *
 * 调用方式：
 * - `await wnInitComponents({ mode: 'admin' })`（只写共享注册表）
 * - `await wnInitComponents(app, { mode: 'site' })`（额外把 29 个 Walnut 全局组件名安装到 app 上；不安装 TiJS 组件）
 */
export async function wnInitComponents(
  appOrOptions?: App | WnInitOptions,
  maybeOptions?: WnInitOptions
): Promise<void> {
  let app: App | undefined;
  let options: WnInitOptions;
  if (_isApp(appOrOptions)) {
    app = appOrOptions;
    options = maybeOptions || {};
  } else {
    app = undefined;
    options = appOrOptions || {};
  }

  const mode = options.mode ?? "full";
  const groups = (wn_mode_map as Record<string, readonly WnGroup[] | undefined>)[mode];
  if (!groups) {
    throw new Error(
      `TiWalnut: Unknown load mode '${mode}'. Register it in wn_mode_map or wnRegisterMode first.`
    );
  }
  currentLang = toI18nLangKey(options.lang || "zh_cn");
  const preloadSet = new Set<WnGroup>(groups);

  // 1) 非首屏组写入异步壳（覆盖同名旧壳，不触碰首屏组即将写入的真 SFC）
  const shellMap: Record<string, TiComInfo> = {};
  for (const key of Object.keys(WN_COM_METAS)) {
    const meta = WN_COM_METAS[key];
    const group = (meta.group || WN_GROUP_OF_COM_TYPE[key]) as WnGroup;
    if (preloadSet.has(group)) continue;
    const shell = _makeAsyncShell(meta, key);
    // 注意：TiComInfo.group 属于 TiJS 的 ComGroup 命名空间，Walnut 自有分组只保留在 meta.group 中，不写入 TiComInfo
    const { group: _wnGroup, ...restMeta } = meta;
    shellMap[key] = {
      ...restMeta,
      com: shell,
      install: (appInst: App) => {
        appInst.component(meta.name, shell);
      },
    };
  }
  if (Object.keys(shellMap).length) {
    tiPutComponents(shellMap);
  }

  // 2) 第一波：并行预加载首屏分组并注入真实 SFC
  await Promise.all([...preloadSet].map((g) => _loadGroupInfos(g)));

  // 3) i18n：与 legacy 引导顺序一致——核心语言包 -> Walnut 语言包 -> 已安装组件文案合并
  installTiCoreI18n(currentLang);
  const cn = zh_cn as Record<string, string>;
  const en = en_us as Record<string, string>;
  const packByLang: Record<string, Record<string, string>> = {
    zh_cn: cn,
    zh_hk: cn,
    en_us: en,
    en_uk: en,
  };
  putI18nMessages(packByLang[currentLang] || cn);
  updateInstalledComponentsLangs(currentLang);

  // 4) 若传入 app，仅安装 29 个 Walnut 全局组件名（使用各自当前的 install，别名保留自己的注册名）
  if (app) {
    for (const key of Object.keys(WN_COM_METAS)) {
      const com = tiGetComponent(key, "");
      if (com && typeof com.install === "function") {
        com.install(app);
      }
    }
  }
}

/** 预加载单个 comType 所属分组并返回真实 SFC（支持 PascalCase 与 kebab-case） */
export async function wnPreloadComponent(comType: string): Promise<Component | undefined> {
  const key = _resolveWalnutKey(comType);
  if (!key) return undefined;
  const group = WN_GROUP_OF_COM_TYPE[key] as WnGroup | undefined;
  if (!group) return undefined;
  const infos = await _loadGroupInfos(group);
  return infos[key]?.com as Component | undefined;
}

/** 扩展自定义加载模式（仅关联已有 WnGroup 分组列表） */
export function wnRegisterMode(name: string, groups: readonly WnGroup[]): void {
  if (!name || typeof name !== "string") {
    throw new Error("TiWalnut: mode name must be a non-empty string");
  }
  const groupSet = new Set<string>(WN_GROUPS);
  for (const g of groups) {
    if (!groupSet.has(g)) {
      throw new Error(`TiWalnut: Unknown group '${g}' in mode '${name}'`);
    }
  }
  (wn_mode_map as Record<string, readonly WnGroup[]>)[name] = [...groups];
}
