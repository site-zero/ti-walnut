import type { TiComInfo } from "@site0/tijs";
import type { WnGroup } from "./load-mode";

export type WnGroupInfos = Record<string, TiComInfo>;

/**
 * 分组动态加载器表：全部使用静态字面量 import 路径，保证 Rollup 为每个分组切出独立 chunk。
 * 由 sync-wn-groups 之外的运行时索引维护，新增分组时需同步登记（sync 脚本会校验组文件存在）。
 */
export const GROUP_LOADERS: Record<WnGroup, () => Promise<WnGroupInfos>> = {
  "wn-base": () => import("./groups/wn-base").then((m) => m.groupInfos),
  "wn-upload": () => import("./groups/wn-upload").then((m) => m.groupInfos),
  "wn-table": () => import("./groups/wn-table").then((m) => m.groupInfos),
  "wn-browser": () => import("./groups/wn-browser").then((m) => m.groupInfos),
  "wn-preview": () => import("./groups/wn-preview").then((m) => m.groupInfos),
  "wn-hub": () => import("./groups/wn-hub").then((m) => m.groupInfos),
  "wn-tools": () => import("./groups/wn-tools").then((m) => m.groupInfos),
};
