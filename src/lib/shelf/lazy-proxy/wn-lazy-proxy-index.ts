import { TiComInfo, TiComRace } from '@site0/tijs';
import { App } from 'vue';
import WnLazyProxy from './WnLazyProxy.vue';

const COM_TYPE = 'WnLazyProxy';
const LEGACY_COM_TYPE = 'WnLazzyProxy';

const WnLazyProxyInfo: TiComInfo = {
  race: TiComRace.SHELF,
  name: COM_TYPE,
  com: WnLazyProxy,
  install: (app: App) => {
    app.component(COM_TYPE, WnLazyProxy);
    // @deprecated 兼容旧拼写全局标签，新代码请使用 WnLazyProxy
    app.component(LEGACY_COM_TYPE, WnLazyProxy);
  },
};

export * from './wn-lazy-proxy-types';
export { WnLazyProxy, WnLazyProxyInfo };
