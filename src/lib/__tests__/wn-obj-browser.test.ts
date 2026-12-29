import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import { computed, createRenderer, defineComponent, h, nextTick, reactive, watch } from "vue";
import { createSSRApp } from "vue";
import { renderToString } from "@vue/server-renderer";

const mocks = vi.hoisted(() => ({
  exec: vi.fn(async () => []),
  useWnObj: vi.fn(),
}));
const records: Array<{ kind: string; bound: string }> = [];

vi.mock("@site0/tijs", () => vi.importActual("../../../node_modules/@site0/tijs/dist/tijs.es.js"));

vi.mock("../../core/wn-server", () => ({
  Walnut: {
    exec: mocks.exec,
    getUrlForObjContent: (id: string) => `/o/content?str=${id}`,
  },
}));

vi.mock("../_features/use-wn-obj", async (importOriginal) => {
  const actual = await importOriginal<Record<string, any>>();
  return { ...actual, useWnObj: mocks.useWnObj };
});

import * as T from "@site0/tijs";
import * as WN from "../index";
import { useWnObjBrowserApi } from "../view/obj/obj-browser/use-wn-obj-browser-api";
import { useWnObjBrowserSchema } from "../view/obj/obj-browser/gui-wn-obj-browser-schema";

const keepStub = computed(() => ({ loadObj: () => ({}), save: () => {} } as any));

function createNodeOps() {
  return {
    patchProp() {}, insert() {}, remove() {},
    createElement: (t: string) => ({ t }), createText: (t: string) => ({ t }), createComment: (t: string) => ({ t }),
    setText() {}, setElementText() {}, parentNode: () => null, nextSibling: () => null,
  } as any;
}

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});

beforeEach(() => {
  records.length = 0;
  mocks.useWnObj.mockReset();
  mocks.useWnObj.mockImplementation((homePath?: string) => {
    const bound = homePath === undefined ? "~" : homePath;
    return {
      queryChildren: async () => {
        records.push({ kind: "query", bound });
        return [[], { pageNumber: 1, pageSize: 100, pageCount: 1, totalCount: 0, count: 0 }];
      },
      getAncestors: async () => {
        records.push({ kind: "ancestors", bound });
        return [{ id: "dir-" + bound, nm: "dir", race: "DIR" }];
      },
    };
  });
});

describe("Browser planned tests", () => {
  it("D1 dynamic homePath query/ancestors/upload consistent", async () => {
    const emitSpy = vi.fn();
    const p = reactive({ homePath: "~/dirA" as string });
    const api = useWnObjBrowserApi(p, emitSpy, keepStub);
    await api.reload();
    p.homePath = "~/dirB";
    await api.reload();
    expect(records.filter((r) => r.kind === "query").map((r) => r.bound)).toEqual(["~/dirA", "~/dirB"]);
    expect(records.filter((r) => r.kind === "ancestors").map((r) => r.bound)).toEqual(["~/dirA", "~/dirB"]);
    expect(api.UploadConfig.value).toEqual({ target: "~/dirB", mode: "a" });
    const schema: any = useWnObjBrowserSchema(p, api);
    expect(schema.list.comConf.upload?.target).toBe("~/dirB");
  });

  it("D2 request count and puppet zero network legacy", async () => {
    const p = reactive({ homePath: "~/d1", loadMode: "worker" as const });
    const api = useWnObjBrowserApi(p, vi.fn(), keepStub);
    await api.reload();
    expect(records.filter((r) => r.kind === "query")).toHaveLength(1);
    expect(records.filter((r) => r.kind === "ancestors")).toHaveLength(1);

    records.length = 0;
    const p2 = reactive({ loadMode: "puppet" as const, objList: [{ id: "x" }], objPath: [{ id: "p" }], currentDirId: "x" });
    const api2 = useWnObjBrowserApi(p2 as any, vi.fn(), keepStub);
    await api2.reload();
    expect(records).toHaveLength(0);
    expect(api2.ObjList.value).toEqual([{ id: "x" }]);
    expect(api2.CurrentDirId.value).toBe("x");
  });

  it("D3 uploadOptions getter reads current target", async () => {
    const p = reactive({ homePath: "~/u1" as string | undefined });
    const api = useWnObjBrowserApi(p, vi.fn(), keepStub);
    const uploadOptions = () => api.UploadConfig.value;
    expect(uploadOptions()?.target).toBe("~/u1");
    p.homePath = "~/u2";
    expect(uploadOptions()?.target).toBe("~/u2");
    p.homePath = undefined;
    expect(uploadOptions()).toBeUndefined();
  });

  it("D4 LoadMode string vs non-string homePath and empty fallback", async () => {
    expect(useWnObjBrowserApi(reactive({ homePath: "~/x" }) as any, vi.fn(), keepStub).LoadMode.value).toBe("worker");
    expect(useWnObjBrowserApi(reactive({ homePath: "" }) as any, vi.fn(), keepStub).LoadMode.value).toBe("worker");
    expect(useWnObjBrowserApi(reactive({}) as any, vi.fn(), keepStub).LoadMode.value).toBe("puppet");
    expect(useWnObjBrowserApi(reactive({ loadMode: "auto", homePath: "" }) as any, vi.fn(), keepStub).LoadMode.value).toBe("worker");
    expect(useWnObjBrowserApi(reactive({ loadMode: "puppet", homePath: "~/x" }) as any, vi.fn(), keepStub).LoadMode.value).toBe("puppet");

    const p = reactive({ loadMode: "worker", homePath: undefined as string | undefined });
    const api = useWnObjBrowserApi(p as any, vi.fn(), keepStub);
    await api.reload();
    expect(records.map((r) => r.bound)).toEqual(["~", "~"]);
    expect(api.UploadConfig.value).toBeUndefined();
  });

  it("D5a puppet Harness currentDirId legacy trigger rules", async () => {
    const props = reactive({ loadMode: "puppet" as string, homePath: undefined as string | undefined, objList: [] as any[], objPath: [] as any[], currentDirId: "d1" });
    let api: any;
    let reloadCount = 0;
    const Harness = defineComponent({
      setup() {
        api = useWnObjBrowserApi(props as any, () => {}, keepStub);
        watch(
          () => [props.loadMode, props.homePath, props.objList, props.objPath],
          async () => {
            api.restoreLocalSetting();
            reloadCount++;
            await api.reload();
          },
          { immediate: true }
        );
        return () => h("div");
      },
    });
    const app = createRenderer(createNodeOps()).createApp(Harness);
    app.mount({ children: [] });
    try {
      await nextTick();
      expect(reloadCount).toBe(1);
      expect(api.CurrentDirId.value).toBe("d1");
      props.currentDirId = "d2";
      await nextTick();
      expect(reloadCount).toBe(1);
      expect(api.CurrentDirId.value).toBe("d1");
      await api.reload();
      expect(api.CurrentDirId.value).toBe("d2");
      props.objList = [...props.objList];
      await nextTick();
      await new Promise((r) => setTimeout(r, 10));
      expect(reloadCount).toBe(2);
    } finally {
      app.unmount();
    }
  });

  it("D5b worker Harness dynamic homePath triggers reload with current path", async () => {
    const props = reactive({ loadMode: "worker" as string, homePath: "~/w1", objList: undefined as any[] | undefined, objPath: undefined as any[] | undefined });
    let api: any;
    const Harness = defineComponent({
      setup() {
        api = useWnObjBrowserApi(props as any, () => {}, keepStub);
        watch(
          () => [props.loadMode, props.homePath, props.objList, props.objPath],
          async () => { await api.reload(); },
          { immediate: true }
        );
        return () => h("div");
      },
    });
    const app = createRenderer(createNodeOps()).createApp(Harness);
    app.mount({ children: [] });
    try {
      await nextTick();
      await new Promise((r) => setTimeout(r, 20));
      const before = records.length;
      props.homePath = "~/w2";
      await nextTick();
      await new Promise((r) => setTimeout(r, 20));
      const delta = records.slice(before);
      expect(delta.filter((r) => r.kind === "query").map((r) => r.bound)).toEqual(["~/w2"]);
      expect(delta.filter((r) => r.kind === "ancestors").map((r) => r.bound)).toEqual(["~/w2"]);
      expect(api.UploadConfig.value?.target).toBe("~/w2");
    } finally {
      app.unmount();
    }
  });

  it("D6 WnObjBrowser SFC SSR initial render with registry stubs", async () => {
    let gotUpload: any;
    const GStub = defineComponent({
      name: "GallerySpecStub", props: ["data", "upload", "mode"],
      setup(p) { gotUpload = p.upload; return () => h("div", "G"); },
    });
    const SStub = defineComponent({ name: "SkySpecStub", render: () => h("div", "S") });
    const VStub = defineComponent({ name: "ViewerSpecStub", render: () => h("div", "V") });
    (T as any).tiPutComponents({
      WnObjGallery: { ...WN.WnObjGalleryInfo, com: GStub },
      WnObjBrowserSkyBar: { ...WN.WnObjBrowserSkyBarInfo, com: SStub },
      WnObjViewer: { ...WN.WnObjViewerInfo, com: VStub },
    });
    try {
      const app = createSSRApp(WN.WnObjBrowser, { loadMode: "worker", homePath: "~/init" });
      const html = await renderToString(app);
      await new Promise((r) => setTimeout(r, 20));
      expect(html.length).toBeGreaterThan(0);
      expect(records.some((r) => r.kind === "query" && r.bound === "~/init")).toBe(true);
      expect(gotUpload?.target).toBe("~/init");
    } finally {
      (T as any).tiPutComponents({
        WnObjGallery: WN.WnObjGalleryInfo,
        WnObjBrowserSkyBar: WN.WnObjBrowserSkyBarInfo,
        WnObjViewer: WN.WnObjViewerInfo,
      });
    }
  });

  it("D7 Browser boundary snapshot assertions", async () => {
    const emitSpy = vi.fn();
    const p = reactive({ loadMode: "puppet" as const, galleryMode: "table" as const });
    const api = useWnObjBrowserApi(p as any, emitSpy, keepStub);
    await api.reload();
    api.onSelect({ currentId: "o1", checkedIds: ["o1"] } as any);
    expect(emitSpy).not.toHaveBeenCalled();
    expect(api.ViewGalleryMode.value).toBe("wall");
    expect("objApi" in api).toBe(false);

    const schema: any = useWnObjBrowserSchema(p as any, api);
    expect(schema.foot.events).toBeUndefined();
    expect(Object.keys(schema.list.events)).toEqual(["select"]);
    expect(schema.detail.events).toBeUndefined();
    expect(schema.detail.comConf.tabs).toEqual(["preview", "meta"]);
    expect(Object.keys(schema.head.events).sort()).toEqual(["change:gallery-mode", "change:show-detail", "reload"].sort());
  });
});
