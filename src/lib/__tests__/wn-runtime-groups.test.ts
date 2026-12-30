import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from 'vue';
import type { App } from 'vue';

// 与 wn-install.test.ts 一致：避免包根顶层 Walnut 单例在 Node 环境读取 document.body
vi.mock('../../core/wn-server', () => ({
  Walnut: {
    exec: vi.fn(async () => ({ loaded: true })),
    getUrlForObjDownload: () => ['/noop', {}],
    getUrlForObjContent: () => '/noop/content',
  },
}));

vi.mock('@site0/ti-walnut', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    WnObjWall: defineComponent({
      name: 'StubWnObjWall',
      render: () => h('div', { class: 'stub-wn-obj-wall' }),
    }),
    WnObjTable: defineComponent({
      name: 'StubWnObjTable',
      render: () => h('div', { class: 'stub-wn-obj-table' }),
    }),
    getWnObjIcon: () => 'fas-cube',
    isWnObj: (v: any) => !!v && typeof v.id === 'string',
    DataStoreActionStatus: { Loading: 'loading', Ready: 'ready' },
    useObjDropToUpload: () => ({ reset() {}, doUploadFiles() {} }),
    useWnObj: () => ({ query: async () => [] }),
    Walnut: {
      exec: vi.fn(async () => 'mock'),
      getUrlForObjDownload: () => ['/noop', {}],
      getUrlForObjContent: () => '/noop/content',
    },
    useSessionStore: () => ({
      hasTicket: { value: false },
      data: { me: undefined, mainRole: undefined },
    }),
    toWnUserRace: () => 'USER',
  };
});

import { tiGetComponent } from '@site0/tijs/runtime';
import * as WN from '../index';
import {
  WN_GROUPS,
  WN_GROUP_MEMBERS,
  WN_GROUP_OF_COM_TYPE,
  wn_mode_map,
  wnInitComponents,
  wnLoadGroup,
  wnPreloadComponent,
  wnRegisterMode,
} from '../../runtime';
import { WN_COM_METAS, wnGetComMeta } from '../../meta';

function makeBareApp(): App {
  return createApp({ render: () => null });
}

describe('Walnut ./runtime 与 ./meta 契约', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('WN_GROUPS / WN_GROUP_MEMBERS 互斥且精确覆盖 29 个注册键', () => {
    expect(WN_GROUPS.length).toBe(7);
    const all = Object.values(WN_GROUP_MEMBERS).flat();
    expect(all.length).toBe(29);
    expect(new Set(all).size).toBe(29);
    expect(Object.keys(WN_COM_METAS).sort()).toEqual([...all].sort());
    expect(Object.keys(WN_GROUP_OF_COM_TYPE).sort()).toEqual([...all].sort());
    for (const g of WN_GROUPS) {
      expect(wn_mode_map.full).toContain(g);
    }
    expect(wn_mode_map.full.length).toBe(WN_GROUPS.length);
  });

  it('./meta 纯元数据按 PascalCase 与 kebab-case 均可查且分组正确', () => {
    expect(wnGetComMeta('WnObjPreview')?.group).toBe('wn-preview');
    expect(wnGetComMeta('wn-obj-preview')?.name).toBe('WnObjPreview');
    expect(wnGetComMeta('WnLazzyProxy')?.name).toBe('WnLazzyProxy');
    expect(wnGetComMeta('NoSuchWalnutCom')).toBeUndefined();
  });

  it('site 模式首屏注入 wn-base 真 SFC，非首屏放异步壳；组加载后原地升级为真 SFC', async () => {
    await wnInitComponents({ mode: 'site', lang: 'zh_cn' });

    // wn-base 组内组件是真实 SFC
    expect(tiGetComponent('WnObjCrumb', '')?.com).toBe(WN.WnObjCrumbInfo.com);
    expect(tiGetComponent('WnObjThumb', '')?.com).toBe(WN.WnObjThumbInfo.com);
    // 别名 WnLazzyProxy 也属于 wn-base，com 指向同一 WnLazyProxy SFC，但名字保持别名
    expect(tiGetComponent('WnLazzyProxy', '')?.com).toBe(WN.WnLazyProxyInfo.com);

    // 非首屏组先放异步壳（不等于完整 SFC）
    const previewBefore = tiGetComponent('WnObjPreview', '');
    expect(previewBefore).toBeTruthy();
    expect(previewBefore!.com).not.toBe(WN.WnObjPreviewInfo.com);

    // wnLoadGroup 后原地升级，组件身份与包根 Info.com 严格相等
    const groupResult = await wnLoadGroup('wn-preview');
    expect(Object.keys(groupResult)).toEqual(['WnObjPreview']);
    expect(tiGetComponent('WnObjPreview', '')?.com).toBe(WN.WnObjPreviewInfo.com);

    // wnPreloadComponent 支持 PascalCase 与 kebab-case
    const byPascal = await wnPreloadComponent('WnObjTable');
    const byKebab = await wnPreloadComponent('wn-obj-table');
    expect(byPascal).toBe(WN.WnObjTableInfo.com);
    expect(byKebab).toBe(WN.WnObjTableInfo.com);
    expect(tiGetComponent('WnObjTable', '')?.com).toBe(WN.WnObjTableInfo.com);
    expect(await wnPreloadComponent('wn-not-exist')).toBeUndefined();
  });

  it('full 默认模式安装全部 29 个 Walnut 全局组件名且保持原始 install 语义', async () => {
    const app = makeBareApp();
    await wnInitComponents(app);
    expect(app.component('WnObjCrumb')).toBeTruthy();
    expect(app.component('WnObjPreview')).toBe(WN.WnObjPreviewInfo.com);
    expect(app.component('WnLazzyProxy')).toBeTruthy();
    expect(tiGetComponent('WnLazzyProxy', '')?.name).toBe('WnLazzyProxy');
    expect(tiGetComponent('WnLazzyProxy', '')?.com).toBe(tiGetComponent('WnLazyProxy', '')?.com);
  });

  it('wnRegisterMode 扩展自定义模式并校验非法模式/分组', async () => {
    wnRegisterMode('only-preview', ['wn-preview']);
    await wnInitComponents({ mode: 'only-preview' });
    expect(tiGetComponent('WnObjPreview', '')?.com).toBe(WN.WnObjPreviewInfo.com);
    expect(tiGetComponent('WnObjCrumb', '')?.com).not.toBe(WN.WnObjCrumbInfo.com);

    await expect(wnInitComponents({ mode: 'no-such-mode' })).rejects.toThrow(/Unknown load mode/);
    expect(() => (wnRegisterMode as any)('bad-group', ['no-such-group'])).toThrow(/Unknown group/);
    await expect(wnLoadGroup('no-such-group' as any)).rejects.toThrow(/Unknown load group/);
  });
});
