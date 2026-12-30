/**
 * Ti Walnut 自有加载分组与模式映射（纯常量模块：零运行时依赖、零 .vue 引用）。
 *
 * 与 TiJS 的分组类型（ComGroup）完全独立，不写入 TiComInfo.group，
 * 通过 WN_GROUP_MEMBERS / WN_GROUP_OF_COM_TYPE 表达 Walnut 组件所属分组。
 */

export const WN_GROUPS = [
  "wn-base",
  "wn-upload",
  "wn-table",
  "wn-browser",
  "wn-preview",
  "wn-hub",
  "wn-tools",
] as const;

export type WnGroup = (typeof WN_GROUPS)[number];

/**
 * 分组 -> 注册键列表（含 28 个默认键 + 旧拼写兼容别名 WnLazzyProxy，共 29 个键，互斥无遗漏）。
 * 与 scripts/sync-wn-groups.mjs 校验联动：分组里只能写真实注册的 Walnut 键。
 */
export const WN_GROUP_MEMBERS: Record<WnGroup, readonly string[]> = {
  "wn-base": [
    "WnLazyProxy",
    "WnLazzyProxy",
    "WnObjThumb",
    "WnObjCrumb",
  ],
  "wn-upload": [
    "WnObjUploadBar",
    "WnObjUploadTile",
    "WnObjMultiUploadTiles",
    "WnObjTitle",
  ],
  "wn-table": [
    "WnObjTable",
    "WnObjList",
    "WnObjMeta",
  ],
  "wn-browser": [
    "WnObjBrowser",
    "WnObjBrowserSkyBar",
    "WnObjViewer",
    "WnObjGallery",
    "WnObjWall",
  ],
  "wn-preview": ["WnObjPreview"],
  "wn-hub": [
    "WnHubAvatar",
    "WnHubFoot",
    "WnHubSideNav",
    "WnHubSky",
    "WnHubSession",
  ],
  "wn-tools": [
    "WnSignin",
    "WnSignInOTP",
    "WnRdsBrowser",
    "WnCmdRunner",
    "WnConflictView",
    "WnSetupTheme",
    "WnSliderEditor",
  ],
};

/** 模式 -> 首屏预加载分组列表；未列入首屏的分组在 JSON comType 实际渲染时才异步拉取 */
export const wn_mode_map: Record<string, readonly WnGroup[]> = {
  full: [
    "wn-base",
    "wn-upload",
    "wn-table",
    "wn-browser",
    "wn-preview",
    "wn-hub",
    "wn-tools",
  ],
  admin: [
    "wn-base",
    "wn-upload",
    "wn-table",
    "wn-browser",
    "wn-hub",
  ],
  site: ["wn-base"],
};

export type WnMode = keyof typeof wn_mode_map;

/** 注册键 -> 所属 WnGroup（按 WN_GROUP_MEMBERS 构建，保证与分组表一致） */
export const WN_GROUP_OF_COM_TYPE: Record<string, WnGroup> = (() => {
  const out: Record<string, WnGroup> = {};
  for (const group of WN_GROUPS) {
    for (const key of WN_GROUP_MEMBERS[group] || []) {
      out[key] = group;
    }
  }
  return out;
})();
