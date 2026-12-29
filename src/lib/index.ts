import { tiPutComponents } from "@site0/tijs";
import _com_set_action from "./action/";
import _com_set_edit from "./edit/";
import _com_set_input from "./input/";
import _com_set_shelf from "./shelf/";
import { WnLazyProxy, WnLazyProxyInfo } from "./shelf";
import _com_set_tile from "./tile/";
import _com_set_view from "./view/";

tiPutComponents(_com_set_shelf);
// 旧 schema comType / tiGetComponent / tiCheckComponent 兼容别名；独立 install 函数引用避免 Vue app.use 重复插件警告
tiPutComponents({
  WnLazzyProxy: {
    ...WnLazyProxyInfo,
    name: "WnLazzyProxy",
    install: (app) => {
      if (!app.component("WnLazzyProxy")) {
        app.component("WnLazzyProxy", WnLazyProxy);
      }
    },
  },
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
