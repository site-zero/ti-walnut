/**
 * @site0/ti-walnut/meta —— Walnut 组件纯元数据入口。
 * 本入口（含其静态依赖）不 import 任何 .vue 或组件 *-index.ts，仅用于物料清单与分组查询。
 */
import { WN_GROUP_OF_COM_TYPE } from "../runtime/load-mode";
import type { WnComMeta } from "./com-metas";
import { WN_COM_METAS } from "./com-metas";

export { WN_GROUPS, WN_GROUP_MEMBERS, WN_GROUP_OF_COM_TYPE, wn_mode_map } from "../runtime/load-mode";
export type { WnGroup, WnMode } from "../runtime/load-mode";
export { WN_COM_METAS };
export type { WnComMeta };

function _toKebab(input: string): string {
  return input
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .replace(/[\s_]+/g, "-")
    .toLowerCase();
}

/** 按注册键（WnObjPreview）或 kebab-case（wn-obj-preview）查询纯元数据 */
export function wnGetComMeta(comType: string): WnComMeta | undefined {
  if (Object.prototype.hasOwnProperty.call(WN_COM_METAS, comType)) {
    return WN_COM_METAS[comType];
  }
  const target = _toKebab(comType);
  for (const key of Object.keys(WN_COM_METAS)) {
    if (_toKebab(key) === target) return WN_COM_METAS[key];
  }
  return undefined;
}

/** 查询组件所属 WnGroup（兼容 PascalCase 与 kebab-case 输入） */
export function wnGetComGroup(comType: string): string | undefined {
  const meta = wnGetComMeta(comType);
  if (meta) return WN_GROUP_OF_COM_TYPE[meta.name] || meta.group;
  return undefined;
}
