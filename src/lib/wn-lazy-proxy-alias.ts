import { App } from "vue";
import { TiComInfo } from "@site0/tijs";
import { WnLazyProxy, WnLazyProxyInfo } from "./shelf/lazy-proxy/wn-lazy-proxy-index";

// 旧 schema comType / tiGetComponent / tiCheckComponent 兼容别名；
// 独立 install 函数引用避免 Vue app.use 重复插件警告。
// 包根默认注册与 ./runtime 分组入口共用同一份定义，保证行为一致。
export const wnLazzyProxyInfo: TiComInfo = {
  ...WnLazyProxyInfo,
  name: "WnLazzyProxy",
  install: (app: App) => {
    if (!app.component("WnLazzyProxy")) {
      app.component("WnLazzyProxy", WnLazyProxy);
    }
  },
};
