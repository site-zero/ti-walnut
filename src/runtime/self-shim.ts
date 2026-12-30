/**
 * 兜底自引用模块（仅 ./runtime 构建使用）：
 * 正常情况下 @site0/ti-walnut 自引用已由 scripts/vite-wn-self-import-plugin.mjs 重写到源定义叶子文件，
 * 本文件仅作未命中重写场景的类型兜底，绝不 re-export 任何 .vue 或组件 *-index.ts。
 */
export * from "../_types";
