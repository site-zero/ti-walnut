import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createSSRApp, h } from 'vue';
import type { Component } from 'vue';
import { renderToString } from '@vue/server-renderer';

const mocks = vi.hoisted(() => ({
  exec: vi.fn(async () => ({ loaded: true }) as any),
}));

vi.mock('@site0/tijs', () =>
  vi.importActual<typeof import('@site0/tijs')>(
    '../../../node_modules/@site0/tijs/dist/tijs.es.js'
  )
);

vi.mock('../../core/wn-server', () => ({
  Walnut: {
    exec: mocks.exec,
    getUrlForObjDownload: () => ['/noop', {}],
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
      exec: mocks.exec,
      getUrlForObjDownload: () => ['/noop', {}],
    },
    useSessionStore: () => ({
      hasTicket: { value: false },
      data: { me: undefined, mainRole: undefined },
    }),
    toWnUserRace: () => 'USER',
  };
});

import { installTiComponents, useFieldCom } from '@site0/tijs';
import * as WN from '../index';

const CASES = [
  {
    globalName: 'WnSetupTheme',
    info: WN.WnSetupThemeInfo,
    sfc: WN.WnSetupTheme,
    props: { value: 'auto-color-mode' },
    marker: 'wn-gui-theme-setup',
  },
  {
    globalName: 'WnObjMultiUploadTiles',
    info: WN.WnObjMultiUploadTilesInfo,
    sfc: WN.WnObjMultiUploadTiles,
    props: {},
    marker: 'wn-obj-multi-upload-tiles',
  },
  {
    globalName: 'WnObjTitle',
    info: WN.WnObjTitleInfo,
    sfc: WN.WnObjTitle,
    props: { value: 'smoke-title' },
    marker: 'wn-obj-title',
  },
  {
    globalName: 'WnConflictView',
    info: WN.WnConflictViewInfo,
    sfc: WN.WnConflictView,
    props: {},
    marker: 'wn-conflict-view',
  },
  {
    globalName: 'WnHubSession',
    info: WN.WnHubSessionInfo,
    sfc: WN.WnHubSession,
    props: {},
    marker: 'No Session',
  },
  {
    globalName: 'WnObjBrowserSkyBar',
    info: WN.WnObjBrowserSkyBarInfo,
    sfc: WN.WnObjBrowserSkyBar,
    props: { objPath: [] },
    marker: 'wob-skybar',
  },
  {
    globalName: 'WnObjBrowser',
    info: WN.WnObjBrowserInfo,
    sfc: WN.WnObjBrowser,
    props: { loadMode: 'puppet', objList: [], objPath: [] },
    marker: 'ti-layout-grid',
  },
  {
    globalName: 'WnObjGallery',
    info: WN.WnObjGalleryInfo,
    sfc: WN.WnObjGallery,
    props: {},
    marker: 'wn-obj-gallery',
  },
  {
    globalName: 'WnObjWall',
    info: WN.WnObjWallInfo,
    sfc: WN.WnObjWall,
    props: { data: [] },
    marker: 'ti-wall',
  },
];

let originalResizeObserver: typeof globalThis.ResizeObserver | undefined;

beforeAll(() => {
  originalResizeObserver = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof globalThis.ResizeObserver;
});

afterAll(() => {
  if (originalResizeObserver) {
    globalThis.ResizeObserver = originalResizeObserver;
  } else {
    delete (globalThis as any).ResizeObserver;
  }
});

afterEach(() => {
  vi.restoreAllMocks();
  mocks.exec.mockClear();
});

describe('W-INSTALL：Walnut 9 个组件 install 注册真实 SFC', () => {
  it('A1: 9/9 info.name 与全局名字面量一致，info.com 为真实 SFC 且根导出不变', () => {
    expect(new Set(CASES.map((c) => c.globalName)).size).toBe(9);
    for (const { globalName, info, sfc } of CASES) {
      expect(globalName).not.toBe('WnLazzyProxy');
      expect(info.name).toBe(globalName);
      expect(info.com).toBe(sfc);
      const impl = sfc as any;
      const hasImpl =
        typeof impl.setup === 'function' ||
        typeof impl.render === 'function' ||
        typeof impl.__vccOpts?.setup === 'function' ||
        typeof impl.__vccOpts?.render === 'function';
      expect(hasImpl).toBe(true);
      expect((impl as any).template).toBeUndefined();
    }
  });

  it('A2: installTiComponents 批量安装后全局注册项严格全等于 SFC', () => {
    const app = createSSRApp({ render: () => null });
    installTiComponents(app);
    for (const { globalName, info, sfc } of CASES) {
      expect(app.component(globalName)).toBe(info.com);
      expect(app.component(globalName)).toBe(sfc);
      expect(app.component(globalName)).not.toBe(info);
    }
  });

  it('A3: 按需 app.use(info.install) 与直接 info.install(app) 均注册 SFC', () => {
    for (const { info } of CASES) {
      const viaUse = createSSRApp({ render: () => null });
      viaUse.use(info.install);
      expect(viaUse.component(info.name)).toBe(info.com);

      const direct = createSSRApp({ render: () => null });
      info.install(direct);
      expect(direct.component(info.name)).toBe(info.com);
    }
  });

  it('A4: 动态 schema/field info.com 路径不变且不依赖全局安装', async () => {
    for (const { globalName, info } of CASES) {
      const f = useFieldCom({ comType: globalName });
      expect(f.getComType().com).toBe(info.com);
      expect(f.autoGetCom({}, {}).rawCom).toBe(info.com);
    }

    const f = useFieldCom({ comType: 'WnConflictView' });
    const viaField = createSSRApp({
      render: () => h(f.autoGetCom({}, {}).rawCom as Component),
    });
    const htmlField = await renderToString(viaField);
    expect(htmlField).toContain('wn-conflict-view');

    const viaInfoCom = createSSRApp({
      render: () => h(WN.WnConflictViewInfo.com as Component),
    });
    const htmlInfo = await renderToString(viaInfoCom);
    expect(htmlInfo).toContain('wn-conflict-view');
  });

  it('A5: 9 组件全局标签 SSR 冒烟无 missing render / resolve 失败', async () => {
    for (const { globalName, props, marker } of CASES) {
      const warnings: string[] = [];
      const errors: unknown[] = [];
      const tagApp = createSSRApp({
        render: () => h(tagApp.component(globalName) as Component, props),
      });
      tagApp.config.warnHandler = (msg) => warnings.push(String(msg));
      tagApp.config.errorHandler = (err) => errors.push(err);
      installTiComponents(tagApp);

      const html = await renderToString(tagApp);
      const criticalWarnings = warnings.filter(
        (w) =>
          w.includes('missing template or render function') ||
          w.includes('Failed to resolve component')
      );
      expect({ globalName, criticalWarnings }).toEqual({
        globalName,
        criticalWarnings: [],
      });
      expect({ globalName, errors }).toEqual({ globalName, errors: [] });
      expect(html.trim()).not.toBe('');
      expect(html.trim()).not.toBe('<!---->');
      expect(html).toContain(marker);
    }
  });
});
