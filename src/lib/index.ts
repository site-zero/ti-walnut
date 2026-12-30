import { tiPutComponents } from "@site0/tijs";
import _com_set_action from "./action/";
import _com_set_edit from "./edit/";
import _com_set_input from "./input/";
import _com_set_shelf from "./shelf/";
import { wnLazzyProxyInfo } from "./wn-lazy-proxy-alias";
import _com_set_tile from "./tile/";
import _com_set_view from "./view/";

tiPutComponents(_com_set_shelf);
// 旧 schema comType / tiGetComponent / tiCheckComponent 兼容别名；定义与 ./runtime 共享
tiPutComponents({
  WnLazzyProxy: wnLazzyProxyInfo,
});
tiPutComponents(_com_set_tile);
tiPutComponents(_com_set_view);
tiPutComponents(_com_set_input);
tiPutComponents(_com_set_edit);
tiPutComponents(_com_set_action);

export * from "./_features";
export * from "./_store";
export * from "./_support";
export * from "./action";
export * from "./edit/";
export * from "./input/";
export * from "./shelf";
export * from "./tile";
export * from "./view";
