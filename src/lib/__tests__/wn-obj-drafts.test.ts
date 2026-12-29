import * as SELF from "@site0/ti-walnut";
import * as T from "@site0/tijs";
import { describe, it, expect, vi, beforeAll } from "vitest";
import { createSSRApp } from "vue";
import { renderToString } from "@vue/server-renderer";

const mocks = vi.hoisted(() => ({
  exec: vi.fn(async () => "ok"),
  fetchText: vi.fn(async () => ""),
}));

vi.mock("@site0/tijs", () => vi.importActual("../../../node_modules/@site0/tijs/dist/tijs.es.js"));

vi.mock("../../core/wn-server", () => ({
  Walnut: {
    exec: mocks.exec,
    fetchText: mocks.fetchText,
    postFormToGetAjax: vi.fn(async () => ({ data: {} })),
    uploadFile: vi.fn(async () => ({ data: {} })),
    getUrlForObjContent: (id: string) => `/o/content?str=${id}&ticket=t`,
  },
}));

import { useObjWallApi } from "../view/obj/obj-wall/use-obj-wall-api";
import { useWnObjGalleryApi } from "../view/obj/obj-gallery/use-wn-obj-gallery-api";
import { getObjPreviewInfo } from "../view/obj/obj-preview/use-obj-preview";

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  (T as any).init_ti_std_fields();
  (T as any).init_ti_std_columns();
});

describe("Drafts planned tests", () => {
  it("E1-E8 minimal SSR smoke with real inner components", async () => {
    const data = [{ id: "o1", nm: "a.txt", race: "FILE", mime: "text/plain", tp: "txt", len: 3 }];
    const cases: Array<[string, any, any, string?]> = [
      ["E1 SkyBar", (SELF as any).WnObjBrowserSkyBar, { objPath: [{ id: "d1", nm: "root", race: "DIR" }], objId: "d1" }, "root"],
      ["E2 Gallery wall", (SELF as any).WnObjGallery, { data, mode: "wall" }, "wn-obj-gallery"],
      ["E3 Gallery table", (SELF as any).WnObjGallery, { data, mode: "table" }, "wn-obj-gallery"],
      ["E4 List", (SELF as any).WnObjList, { data: [{ id: "o1", nm: "a.txt", title: "NoteTitleSpec", race: "FILE" }] }, "NoteTitleSpec"],
      ["E5 Meta", (SELF as any).WnObjMeta, { value: { id: "o1", nm: "a.txt", race: "FILE", mime: "text/plain", tp: "txt" } }],
      ["E6 Preview DIR", (SELF as any).WnObjPreview, { value: { id: "d1", nm: "DirNameSpec", race: "DIR" } }, "DirNameSpec"],
      ["E7 Table", (SELF as any).WnObjTable, { data }, "wn-obj-table"],
      ["E7b Wall", (SELF as any).WnObjWall, { data }, "a.txt"],
    ];
    for (const [name, Comp, props, needle] of cases) {
      const html = await renderToString(createSSRApp(Comp, props));
      expect(html.length, name).toBeGreaterThan(50);
      if (needle) expect(html, name).toContain(needle);
    }
    mocks.exec.mockClear();
    await renderToString(createSSRApp((SELF as any).WnObjPreview, { value: { id: "d1", nm: "DirNameSpec", race: "DIR" } }));
    expect(mocks.exec).not.toHaveBeenCalled();

    // E8 registry / info consistency for all 9
    for (const key of ["WnObjBrowser", "WnObjBrowserSkyBar", "WnObjGallery", "WnObjList", "WnObjMeta", "WnObjPreview", "WnObjTable", "WnObjViewer", "WnObjWall"]) {
      const info = (SELF as any)[key + "Info"];
      expect(info.name).toBe(key);
      expect(info.com).toBe((SELF as any)[key]);
      expect((T as any).tiCheckComponent(key).com).toBe(info.com);
    }
  });

  it("E9 wall & gallery payload/thumb rules", () => {
    const emitW = vi.fn();
    const wallApi = useObjWallApi({ previewImageWrapperStyle: { opacity: 0.5 } } as any, emitW);
    const thumbItem = wallApi.getWallItem({ item: { id: "o1", thumb: "yes", nm: "a", title: "T" } } as any) as any;
    expect(thumbItem.comType).toBe("TiThumb");
    expect(String(thumbItem.comConf.preview.src)).toContain("/o/content");
    const iconItem = wallApi.getWallItem({ item: { id: "o2", nm: "b" } } as any) as any;
    expect(iconItem.comType).toBe("TiThumb");
    wallApi.onOpen({ id: "o1", index: 2, rawData: { id: "o1", nm: "a" } } as any);
    expect(emitW).toHaveBeenLastCalledWith("open", { id: "o1", index: 2, obj: { id: "o1", nm: "a" } });

    const emitG = vi.fn();
    const gApi = useWnObjGalleryApi({} as any, emitG);
    gApi.onOpenTableCell({ row: { id: "o1", index: 3, rawData: { id: "o1" } } } as any);
    expect(emitG).toHaveBeenLastCalledWith("open", { id: "o1", index: 3, obj: { id: "o1" } });
    expect(emitG.mock.calls.every((c) => c[0] !== "change")).toBe(true);
  });

  it("E10 getObjPreviewInfo branch matrix", () => {
    const pv = (value: any) => getObjPreviewInfo({ value } as any);
    expect(pv(undefined).type).toBe("none");
    expect(pv({ id: "d", race: "DIR" }).type).toBe("folder");
    expect(pv({ id: "o1", race: "FILE", mime: "text/plain", len: 99999 })).toMatchObject({ type: "text", src: "cat id:o1" });
    const bigText = pv({ id: "o1", race: "FILE", mime: "text/plain", len: 100000 });
    expect(bigText.type).toBe("binary");
    expect(bigText.showTopMenu).toBe(false);
    expect(pv({ id: "o1", race: "FILE", mime: "text/markdown", len: 200000 }).type).toBe("markdown");
    expect(pv({ id: "o1", race: "FILE", mime: "application/json", len: 5 }).type).toBe("json");
    expect(pv({ id: "o1", race: "FILE", mime: "text/html" }).type).toBe("html");
    const pdf = pv({ id: "o1", race: "FILE", mime: "application/pdf" });
    expect(pdf.type).toBe("pdf");
    expect(pdf.showTopMenu).toBe(false);
    expect(pv({ id: "o1", race: "FILE", mime: "image/png" }).type).toBe("image");
    expect(pv({ id: "o1", race: "FILE", mime: "audio/mpeg" }).type).toBe("audio");
    expect(pv({ id: "o1", race: "FILE", mime: "video/mp4" }).type).toBe("video");
    const noMime = pv({ id: "o1", race: "FILE", nm: "f.bin" });
    expect(noMime.type).toBe("binary");
    expect(noMime.showTopMenu).toBe(false);
  });
});
