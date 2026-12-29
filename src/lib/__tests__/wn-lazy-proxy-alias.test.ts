import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createSSRApp, defineComponent, h, nextTick } from 'vue';
import type { App, Component } from 'vue';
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

import {
  Str,
  TiComRace,
  installTiComponents,
  tiAllComponents,
  tiCheckComponent,
  tiGetComponent,
  tiPutComponents,
  useFieldCom,
} from '@site0/tijs';
import type { Vars } from '@site0/tijs';
import * as WN from '../index';
import {
  WnLazyProxy,
  WnLazyProxyInfo,
} from '../shelf/lazy-proxy/wn-lazy-proxy-index';
import { useLazyProxy } from '../shelf/lazy-proxy/use-lazy-proxy';
import actionSet from '../action';
import editSet from '../edit';
import inputSet from '../input';
import shelfSet from '../shelf';
import tileSet from '../tile';
import viewSet from '../view';

const PROBE_COM_TYPE = 'WnInstallLazyProbeTarget';
const PROBE_KEBAB_KEY = 'wn-install-lazy-probe-target';
const PROBE_EVENT_COM_TYPE = 'WnInstallLazyEventProbeTarget';
const PROBE_EVENT_KEBAB_KEY = 'wn-install-lazy-event-probe-target';

const ProbeTarget = defineComponent({
  name: PROBE_COM_TYPE,
  props: ['label'],
  emits: ['change'],
  render() {
    return h('span', { class: 'lazy-probe-target' }, (this as any).label ?? 'none');
  },
});

const EmitOnceTarget = defineComponent({
  name: PROBE_EVENT_COM_TYPE,
  emits: ['change'],
  setup(_, { emit }) {
    emit('change', { v: 7 });
    return () => h('i', { class: 'lazy-emit-once-target' });
  },
});

tiPutComponents({
  [PROBE_COM_TYPE]: {
    race: TiComRace.SHELF,
    name: PROBE_COM_TYPE,
    com: ProbeTarget,
    install: (app: App) => {
      app.component(PROBE_COM_TYPE, ProbeTarget);
    },
  },
  [PROBE_EVENT_COM_TYPE]: {
    race: TiComRace.SHELF,
    name: PROBE_EVENT_COM_TYPE,
    com: EmitOnceTarget,
    install: (app: App) => {
      app.component(PROBE_EVENT_COM_TYPE, EmitOnceTarget);
    },
  },
});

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
  tiAllComponents().delete(PROBE_KEBAB_KEY);
  tiAllComponents().delete(PROBE_EVENT_KEBAB_KEY);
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

const FOUR_NAMES = [
  'WnLazyProxy',
  'WnLazzyProxy',
  'wn-lazy-proxy',
  'wn-lazzy-proxy',
];

describe('W-INSTALL：懒代理 WnLazyProxy / WnLazzyProxy 双名称兼容', () => {
  it('B1: Map 双键写入且六个默认 TiComSet 保持 6 组 28 键', () => {
    expect(tiAllComponents().has('wn-lazy-proxy')).toBe(true);
    expect(tiAllComponents().has('wn-lazzy-proxy')).toBe(true);
    expect(Str.toComType('WnLazyProxy')).toBe('wn-lazy-proxy');
    expect(Str.toComType('WnLazzyProxy')).toBe('wn-lazzy-proxy');

    const defaultSets = [actionSet, editSet, inputSet, shelfSet, tileSet, viewSet];
    const counts = defaultSets.map((s) => Object.keys(s).length);
    expect(counts).toEqual([1, 2, 4, 1, 1, 19]);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(28);
    expect(Object.keys(shelfSet)).toEqual(['WnLazyProxy']);
  });

  it('B2: tiGetComponent / tiCheckComponent 四种显式写法均命中同一 SFC', () => {
    for (const key of FOUR_NAMES) {
      const got = tiGetComponent(key, '');
      expect(got).toBeDefined();
      expect(got!.com).toBe(WnLazyProxyInfo.com);
      expect(tiCheckComponent(key).com).toBe(WnLazyProxyInfo.com);
    }
    const canonical = tiGetComponent('WnLazyProxy', '')!;
    const legacy = tiGetComponent('WnLazzyProxy', '')!;
    expect(canonical.name).toBe('WnLazyProxy');
    expect(legacy.name).toBe('WnLazzyProxy');
    expect(canonical.install).not.toBe(legacy.install);
  });

  it('B3: 直接 install 与别名独立 install 均可用', () => {
    const directApp = createSSRApp({ render: () => null });
    directApp.use(WnLazyProxyInfo.install);
    expect(directApp.component('WnLazyProxy')).toBe(WnLazyProxyInfo.com);
    expect(directApp.component('WnLazzyProxy')).toBe(WnLazyProxyInfo.com);

    const aliasApp = createSSRApp({ render: () => null });
    tiGetComponent('WnLazzyProxy', '')!.install(aliasApp);
    expect(aliasApp.component('WnLazzyProxy')).toBe(WnLazyProxyInfo.com);
  });

  it('B4: installTiComponents 后 4 种全局模板标签渲染零警告', async () => {
    const templates = [
      {
        tag: '<WnLazyProxy',
        label: 'tag-canonical',
        template:
          '<WnLazyProxy com-type="WnInstallLazyProbeTarget" :com-conf="{ label: \'tag-canonical\' }" />',
      },
      {
        tag: '<wn-lazy-proxy',
        label: 'tag-kebab-canonical',
        template:
          '<wn-lazy-proxy com-type="WnInstallLazyProbeTarget" :com-conf="{ label: \'tag-kebab-canonical\' }" />',
      },
      {
        tag: '<WnLazzyProxy',
        label: 'tag-legacy',
        template:
          '<WnLazzyProxy com-type="WnInstallLazyProbeTarget" :com-conf="{ label: \'tag-legacy\' }" />',
      },
      {
        tag: '<wn-lazzy-proxy',
        label: 'tag-kebab-legacy',
        template:
          '<wn-lazzy-proxy com-type="WnInstallLazyProbeTarget" :com-conf="{ label: \'tag-kebab-legacy\' }" />',
      },
    ];

    for (const t of templates) {
      const warnings: string[] = [];
      const errors: unknown[] = [];
      const app = createSSRApp(defineComponent({ template: t.template }));
      app.config.warnHandler = (msg) => warnings.push(String(msg));
      app.config.errorHandler = (err) => errors.push(err);
      installTiComponents(app);
      expect(app.component('WnLazyProxy')).toBe(WnLazyProxyInfo.com);
      expect(app.component('WnLazzyProxy')).toBe(WnLazyProxyInfo.com);
      const html = await renderToString(app);
      expect({ tag: t.tag, warnings }).toEqual({ tag: t.tag, warnings: [] });
      expect({ tag: t.tag, errors }).toEqual({ tag: t.tag, errors: [] });
      expect(html).toContain(`<span class="lazy-probe-target">${t.label}</span>`);
    }
  });

  it('B5: 外层 schema comType 新旧双名（含 kebab）端到端渲染', async () => {
    for (const outerComType of FOUR_NAMES) {
      const warnings: string[] = [];
      const errors: unknown[] = [];
      const app = createSSRApp({
        setup() {
          const f = useFieldCom({ comType: outerComType });
          return () =>
            h(f.getComType().com as Component, {
              comType: PROBE_COM_TYPE,
              comConf: { label: 'schema-' + outerComType },
            });
        },
      });
      app.config.warnHandler = (msg) => warnings.push(String(msg));
      app.config.errorHandler = (err) => errors.push(err);
      const html = await renderToString(app);
      expect(html).toBe(
        `<span class="lazy-probe-target">schema-${outerComType}</span>`
      );
      expect({ outerComType, warnings }).toEqual({ outerComType, warnings: [] });
      expect({ outerComType, errors }).toEqual({ outerComType, errors: [] });
    }
  });

  it('B6: WnLazyProxyInfo.com 动态路径不依赖 install 且引用不变', async () => {
    expect(WnLazyProxyInfo.com).toBe(WnLazyProxy);
    expect(WN.WnLazyProxyInfo.com).toBe(WnLazyProxy);
    expect(tiGetComponent('WnLazyProxy', '')!.com).toBe(WnLazyProxyInfo.com);
    expect(tiGetComponent('WnLazzyProxy', '')!.com).toBe(WnLazyProxyInfo.com);

    const app = createSSRApp({
      render: () =>
        h(WnLazyProxyInfo.com as Component, {
          comType: PROBE_COM_TYPE,
          comConf: { label: 'direct-info-com' },
        }),
    });
    const html = await renderToString(app);
    expect(html).toContain('<span class="lazy-probe-target">direct-info-com</span>');
  });

  it('B7: useLazyProxy 默认与 dynamic/autoValue/loadContext 规则锁定', async () => {
    const base = useLazyProxy({
      comType: PROBE_COM_TYPE,
      value: 'V',
      comConf: { a: 1 },
    });
    expect(base.needLoadContext({ a: 1 })).toBe(false);
    expect(base.buildComConf()).toEqual({ a: 1 });

    const withAuto = useLazyProxy({
      comType: PROBE_COM_TYPE,
      value: 'V',
      autoValue: 'data',
      comConf: { a: 1 },
    });
    expect(withAuto.buildComConf()).toEqual({ a: 1, data: 'V' });

    const nullAuto = useLazyProxy({
      comType: PROBE_COM_TYPE,
      value: 'V',
      autoValue: null,
      comConf: { a: 1 },
    });
    expect(nullAuto.buildComConf()).toEqual({ a: 1 });

    const loadFn = vi.fn(async (ctx: Vars): Promise<Vars> => ({
      obj: { label: (ctx.obj as { label: string }).label + '-b' },
      extra: 2,
    }));
    const dyn = useLazyProxy({
      comType: PROBE_COM_TYPE,
      dynamic: true,
      vars: { obj: { label: 'a' } },
      loadContext: loadFn,
      comConf: { text: '=obj.label', extra: '=extra' },
    });
    await dyn.loadContext();
    expect(loadFn).toHaveBeenCalledWith({ obj: { label: 'a' } });
    expect(dyn.buildComConf()).toEqual({ text: 'a-b', extra: 2 });

    const cmd = useLazyProxy({
      comType: PROBE_COM_TYPE,
      loadContext: "o 'id:${objId}'",
      vars: { objId: 'abc' },
    });
    await cmd.loadContext();
    expect(mocks.exec).toHaveBeenCalledWith("o 'id:abc'", { as: 'json' });
  });

  it('B8: immediate watch 仅在 needLoadContext 匹配时调用 loadContext', async () => {
    const spyA = vi.fn(async (_ctx: Vars): Promise<Vars> => ({ loaded: true }));
    const appA = createSSRApp({
      render: () =>
        h(WnLazyProxyInfo.com as Component, {
          comType: PROBE_COM_TYPE,
          comConf: { label: 'x' },
          vars: { foo: 'bar' },
          loadContext: spyA,
        }),
    });
    await renderToString(appA);
    await Promise.resolve();
    await nextTick();
    expect(spyA).not.toHaveBeenCalled();

    const spyB = vi.fn(async (_ctx: Vars): Promise<Vars> => ({ loaded: true }));
    const appB = createSSRApp({
      render: () =>
        h(WnLazyProxyInfo.com as Component, {
          comType: PROBE_COM_TYPE,
          comConf: { label: 'x' },
          needLoadContext: { label: 'x' },
          vars: { foo: 'bar' },
          loadContext: spyB,
        }),
    });
    await renderToString(appB);
    await Promise.resolve();
    await nextTick();
    expect(spyB).toHaveBeenCalledTimes(1);
    expect(spyB).toHaveBeenCalledWith({ foo: 'bar' });
  });

  it('B9: 默认内层 TiRoadblock 与 legacy onChange 双次回调快照', async () => {
    const defaultApp = createSSRApp({
      render: () => h(WnLazyProxyInfo.com as Component, {}),
    });
    const defaultHtml = await renderToString(defaultApp);
    expect(defaultHtml).toContain('roadblock');

    // legacy 事件快照：attrs 透传 + onEvents 重发双通道，本项不改 SFC 行为
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const got: any[] = [];
    const app = createSSRApp({
      render: () =>
        h(WnLazyProxyInfo.com as Component, {
          comType: PROBE_EVENT_COM_TYPE,
          comConf: {},
          onChange: (payload: any) => {
            got.push(payload);
          },
        }),
    });
    await renderToString(app);
    expect(got).toEqual([{ v: 7 }, { v: 7 }]);
    const tagLogs = logSpy.mock.calls.filter(
      (args) => args[0] === 'WnLazyProxy [change]'
    );
    expect(tagLogs.length).toBe(1);
    expect(tagLogs[0][1]).toEqual({ v: 7 });
  });
});
