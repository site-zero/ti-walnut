import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref } from "vue";
import { renderToString } from "@vue/server-renderer";
import type { Ref } from "vue";
import type {
  ObjUploadItem,
  WnObj,
  WnObjInput,
  WnObjWallSelectEmitInfo,
} from "@site0/ti-walnut";
import WnObjUploadBar from "../input/obj-upload-bar/WnObjUploadBar.vue";
import WnObjUploadTile from "../input/obj-upload-tile/WnObjUploadTile.vue";
import WnObjMultiUploadTiles from "../input/obj-multi-upload-tiles/WnObjMultiUploadTiles.vue";
import { useWnObjMultiUploadTilesApi } from "../input/obj-multi-upload-tiles/use-wn-omup-api";
import type {
  WnObjMultiUploadTilesEmitter,
  WnObjMultiUploadTilesProps,
} from "../input/obj-multi-upload-tiles/wn-omup-types";

const hMocks = vi.hoisted(() => ({
  uploadFileMock: vi.fn(),
  execMock: vi.fn(),
  loadBase64Mock: vi.fn(),
  alertMock: vi.fn(),
  confirmMock: vi.fn(),
  objsFetch: vi.fn(),
  objsGet: vi.fn(),
  objsGetBy: vi.fn(),
  objsFetchBy: vi.fn(),
  barSetups: [] as Array<{ attrs: Record<string, any> }>,
  tileSetups: [] as Array<{ attrs: Record<string, any> }>,
  dropOptions: [] as Array<{ callback: (objs: WnObj[]) => void }>,
  dropResetMock: vi.fn(),
}));

vi.mock("@site0/tijs", async () => {
  const { default: _ } = await import("lodash");
  return {
    Alert: hMocks.alertMock,
    Confirm: hMocks.confirmMock,
    AlertError: vi.fn(async () => undefined),
    Be: {
      chooseFiles: vi.fn(async () => []),
      OpenUrl: vi.fn(),
      Clipboard: { readImageFile: vi.fn(async () => null) },
    },
    I18n: { text: (k: string) => k, textf: (k: string) => k },
    Icons: {
      toIconObj: (x: unknown) =>
        typeof x === "string" ? { type: "font", value: x } : x,
    },
    Util: {
      jsonClone: <T,>(v: T): T => _.cloneDeep(v),
      filterRecordNilValue: (o: any) => o,
    },
    Tmpl: { parse: () => ({ render: () => "nm" }) },
    DateTime: { format: () => "20261229120000" },
    useDropping: () => ({ reset: vi.fn() }),
    TiUploadBar: defineComponent({
      name: "StubTiUploadBar",
      setup(_props, ctx) {
        hMocks.barSetups.push({ attrs: ctx.attrs });
        return () => h("div", { class: "stub-ti-upload-bar" });
      },
    }),
    TiUploadTile: defineComponent({
      name: "StubTiUploadTile",
      setup(_props, ctx) {
        hMocks.tileSetups.push({ attrs: ctx.attrs });
        return () => h("div", { class: "stub-ti-upload-tile" });
      },
    }),
    TiActionBar: defineComponent({
      name: "StubTiActionBar",
      setup() {
        return () => h("div", { class: "stub-ti-action-bar" });
      },
    }),
    TiIcon: defineComponent({
      name: "StubTiIcon",
      setup() {
        return () => h("i", { class: "stub-ti-icon" });
      },
    }),
    TiLoading: defineComponent({
      name: "StubTiLoading",
      setup() {
        return () => h("div", { class: "stub-ti-loading" });
      },
    }),
    TiThumb: defineComponent({
      name: "StubTiThumb",
      setup() {
        return () => h("div", { class: "stub-ti-thumb" });
      },
    }),
  };
});

vi.mock("@site0/ti-walnut", async () => {
  const wnTypes = await import("../../_types/wn-types");
  const { defineComponent: dc, h: vh } = await import("vue");
  return {
    Walnut: {
      uploadFile: hMocks.uploadFileMock,
      exec: hMocks.execMock,
      loadBase64Data: hMocks.loadBase64Mock,
      getUrlForObjDownload: () => ["https://example.test/download", {}],
    },
    isAjaxResult: wnTypes.isAjaxResult,
    isWnObj: wnTypes.isWnObj,
    parseObjId: (id: string) => {
      const m = /^([^:]+):([^:]+)$/.exec(id);
      return m ? { homeId: m[1], selfId: m[2] } : { selfId: id };
    },
    getWnObjIcon: () => "far-file",
    useWnObj: () => ({
      fetch: hMocks.objsFetch,
      get: hMocks.objsGet,
      getBy: hMocks.objsGetBy,
      fetchBy: hMocks.objsFetchBy,
    }),
    useObjDropToUpload: (options: {
      callback: (objs: WnObj[]) => void;
    }) => {
      hMocks.dropOptions.push(options);
      return {
        reset: hMocks.dropResetMock,
        doUploadFiles: vi.fn(async () => {}),
        tryUploadImageFromClipboard: vi.fn(async () => {}),
      };
    },
    WnObjWall: dc({
      name: "StubWnObjWall",
      setup() {
        return () => vh("div", { class: "stub-wn-obj-wall" });
      },
    }),
  };
});

// Bar/Tile 从 "../../_features" 桶导入；只暴露真实 useWnObjUploader 避免加载无关 feature
vi.mock("../_features", async () => {
  const real = await import("../_features/use-wn-obj-uploader");
  return { useWnObjUploader: real.useWnObjUploader };
});

function makeObj(id: string, extra: Record<string, unknown> = {}): WnObj {
  return { id, nm: `${id}.txt`, race: "FILE", mime: "text/plain", ...extra };
}

async function flushAsync(ms = 0) {
  await new Promise((r) => setTimeout(r, ms));
}

describe("上传三组件模板接线与最小契约（SFC 真实模板 + stub Ti 子组件）", () => {
  beforeEach(() => {
    hMocks.uploadFileMock.mockReset();
    hMocks.execMock.mockReset();
    hMocks.loadBase64Mock.mockReset();
    hMocks.alertMock.mockReset();
    hMocks.confirmMock.mockReset();
    hMocks.objsFetch.mockReset();
    hMocks.objsGet.mockReset();
    hMocks.objsGetBy.mockReset();
    hMocks.objsFetchBy.mockReset();
    hMocks.dropResetMock.mockReset();
    hMocks.barSetups.length = 0;
    hMocks.tileSetups.length = 0;
    hMocks.dropOptions.length = 0;
    hMocks.loadBase64Mock.mockResolvedValue("b64");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("K1 SSR（纯 h 函数根，无字符串 template）：Bar/Tile/Multi 均可服务端渲染非空 HTML", async () => {
    hMocks.objsGet.mockResolvedValue(makeObj("o1"));
    hMocks.objsFetch.mockResolvedValue(makeObj("mnt1", { race: "DIR" }));

    const BarRoot = () =>
      h(WnObjUploadBar, {
        value: "o1",
        valueType: "id",
        upload: { target: "~/u" },
      });
    const TileRoot = () =>
      h(WnObjUploadTile, {
        value: "o1",
        valueType: "id",
        upload: { target: "~/u" },
      });
    const MultiRoot = () =>
      h(WnObjMultiUploadTiles, {
        value: [makeObj("o1")],
        valueType: "obj",
        upload: { target: "~/u" },
      });

    const barHtml = await renderToString(h(BarRoot));
    const tileHtml = await renderToString(h(TileRoot));
    const multiHtml = await renderToString(h(MultiRoot));
    expect(barHtml).toContain("stub-ti-upload-bar");
    expect(tileHtml).toContain("stub-ti-upload-tile");
    expect(multiHtml).toContain("wn-obj-multi-upload-tiles");
  });

  it("K2 SFC Boolean 转型实测：省略 canRemoveFile 时组件 props.canRemoveFile 为 false（非 hook 直调 undefined），不执行远端 rm；显式 true 才走 rm→回调→200ms change(null)", async () => {
    const obj = makeObj("o1");
    hMocks.objsGet.mockResolvedValue(obj);
    hMocks.execMock.mockResolvedValue("ok");

    // 1) SFC 省略 canRemoveFile 且无 onRemoveFile：del_ok=false，clear 后无 rm、无清理、无 change
    const onChange1 = vi.fn();
    const RootOmitted = () =>
      h(WnObjUploadBar, {
        value: "o1",
        valueType: "id",
        upload: { target: "~/u" },
        onChange: onChange1,
      });
    await renderToString(h(RootOmitted));
    await flushAsync(10);
    const attrsOmitted = hMocks.barSetups[0].attrs;
    expect(attrsOmitted.canRemoveFile).toBe(false); // Vue Boolean 缺省转型为 false，传给 hook 后 ?? true 得 false
    expect(attrsOmitted.clearButton).toBe(false); // Bar 默认 clearButton: false
    expect(attrsOmitted.prefixForClean).toBeUndefined();
    await attrsOmitted.onClear();
    await flushAsync(230);
    expect(hMocks.execMock).not.toHaveBeenCalled();
    expect(onChange1).not.toHaveBeenCalled();

    // 2) SFC 显式 canRemoveFile: true：远端 rm → 200ms 本地清理 change(null)
    hMocks.barSetups.length = 0;
    const onChange2 = vi.fn();
    const RootTrue = () =>
      h(WnObjUploadBar, {
        value: "o1",
        valueType: "id",
        upload: { target: "~/u" },
        canRemoveFile: true,
        onChange: onChange2,
      });
    await renderToString(h(RootTrue));
    await flushAsync(10);
    expect(hMocks.barSetups[0].attrs.canRemoveFile).toBe(true);
    await hMocks.barSetups[0].attrs.onClear();
    expect(hMocks.execMock).toHaveBeenCalledWith("rm 'id:o1'");
    expect(onChange2).not.toHaveBeenCalled();
    await flushAsync(230);
    expect(onChange2).toHaveBeenCalledTimes(1);
    expect(onChange2).toHaveBeenCalledWith(null);
  });

  it("K3 Bar 无 value（hasValue=false）强制 clearButton=false/prefixForClean='no'/nilValue=true；canRemoveFile=false+onRemoveFile=true 不跑 rm 仍清本地", async () => {
    const obj = makeObj("tmp9");
    hMocks.objsGet.mockResolvedValue(obj);
    const onRemoveFile = vi.fn(async () => true);
    const onChange = vi.fn();

    // 有 value 走 doRemoveFile，但 canRemoveFile=false
    const Root1 = () =>
      h(WnObjUploadBar, {
        value: "tmp9",
        valueType: "id",
        upload: { target: "~/u" },
        canRemoveFile: false,
        onRemoveFile,
        onChange,
      });
    await renderToString(h(Root1));
    await flushAsync(10);
    await hMocks.barSetups[0].attrs.onClear();
    expect(hMocks.execMock).not.toHaveBeenCalled();
    await flushAsync(230);
    expect(onChange).toHaveBeenCalledWith(null);

    // 无 value：BarConfig 强制按钮属性且 doRemoveFile 走 else 立即发 change(null)
    hMocks.barSetups.length = 0;
    onChange.mockClear();
    const Root2 = () =>
      h(WnObjUploadBar, {
        value: undefined,
        clearButton: true,
        upload: { target: "~/u" },
        onChange,
      });
    await renderToString(h(Root2));
    const attrs2 = hMocks.barSetups[0].attrs;
    expect(attrs2.clearButton).toBe(false);
    expect(attrs2.prefixForClean).toBe("no");
    expect(attrs2.nilValue).toBe(true);
    await attrs2.onClear();
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("K4 Bar @choose-file 接线 doChooseFile 发 choose-file；Bar canReplace=false 时 onUpload 拦本地替换并 Alert，canReplace=true 放行", async () => {
    const chosen = makeObj("home1:c1");
    const onChoose = vi.fn();
    const onChange = vi.fn();
    const onOpenToChooseFile = vi.fn(async () => chosen);

    const BarRoot = () =>
      h(WnObjUploadBar, {
        value: "o1",
        valueType: "id",
        upload: { target: "~/u" },
        canEmptyChooseFile: true,
        onOpenToChooseFile,
        onChooseFile: onChoose,
        onChange,
      });
    hMocks.objsGet.mockResolvedValue(makeObj("o1"));
    await renderToString(h(BarRoot));
    await flushAsync(10);

    await hMocks.barSetups[0].attrs.onChooseFile();
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith({
      obj: chosen,
      value: "home1:c1",
      objId: { homeId: "home1", selfId: "c1" },
    });
    expect(onChange).not.toHaveBeenCalled(); // 选已有对象不发 change

    // Bar onUploadFile 检查 _obj.value && !props.canReplace
    hMocks.alertMock.mockClear();
    hMocks.uploadFileMock.mockClear();
    await hMocks.barSetups[0].attrs.onUpload(new File(["x"], "new.txt"));
    expect(hMocks.alertMock).toHaveBeenCalledWith(
      "i18n:wn-obj-upload-bar-can-not-replace",
      { type: "warn" }
    );
    expect(hMocks.uploadFileMock).not.toHaveBeenCalled();

    // canReplace=true 放行（注意 _obj 非空仍放行）
    hMocks.uploadFileMock.mockResolvedValue({
      ok: true,
      data: makeObj("oNew"),
    });
    hMocks.barSetups.length = 0;
    const RootReplace = () =>
      h(WnObjUploadBar, {
        value: "o1",
        valueType: "id",
        upload: { target: "~/u" },
        canReplace: true,
      });
    await renderToString(h(RootReplace));
    await flushAsync(10);
    await hMocks.barSetups[0].attrs.onUpload(new File(["x"], "new.txt"));
    expect(hMocks.uploadFileMock).toHaveBeenCalledTimes(1);
  });

  it("K5 Tile：有 value 强制 clearButton=true（即使传 false）且 text=''；模板未绑 @choose-file；onUpload 不查 canReplace；@clear 同样走远端 rm", async () => {
    const obj = makeObj("o1");
    hMocks.objsGet.mockResolvedValue(obj);
    hMocks.execMock.mockResolvedValue("ok");
    hMocks.uploadFileMock.mockResolvedValue({ ok: true, data: makeObj("o2") });
    const onChooseOuter = vi.fn();
    const onChange = vi.fn();

    const TileRoot = () =>
      h(WnObjUploadTile, {
        value: "o1",
        valueType: "id",
        clearButton: false,
        canEmptyChooseFile: true,
        canReplace: false,
        upload: { target: "~/u" },
        onOpenToChooseFile: async () => obj,
        onChooseFile: onChooseOuter,
        onChange,
      });
    await renderToString(h(TileRoot));
    await flushAsync(10);

    const tileAttrs = hMocks.tileSetups[0].attrs;
    expect(tileAttrs.clearButton).toBe(true);
    expect(tileAttrs.text).toBe("");
    expect(tileAttrs.onChooseFile).toBeUndefined(); // Tile 模板未绑 @choose-file

    // Tile onUploadFile 不检查 canReplace（组件层无 Alert 拦截）
    await tileAttrs.onUpload(new File(["x"], "t.txt"));
    expect(hMocks.alertMock).not.toHaveBeenCalled();
    expect(hMocks.uploadFileMock).toHaveBeenCalledTimes(1);

    // 省略 canRemoveFile 时 Tile 同样被 Boolean 转型为 false（不 rm）
    expect(tileAttrs.canRemoveFile).toBe(false);
    await tileAttrs.onClear();
    expect(hMocks.execMock).not.toHaveBeenCalled();

    // 显式 canRemoveFile: true 时 Tile @clear 走 rm → 延迟 change(null)
    hMocks.tileSetups.length = 0;
    const RootTileTrue = () =>
      h(WnObjUploadTile, {
        value: "o1",
        valueType: "id",
        canRemoveFile: true,
        upload: { target: "~/u" },
        onChange,
      });
    await renderToString(h(RootTileTrue));
    await flushAsync(10);
    await hMocks.tileSetups[0].attrs.onClear();
    expect(hMocks.execMock).toHaveBeenCalledWith("rm 'id:o1'");
    await flushAsync(230);
    expect(onChange).toHaveBeenCalledWith(null);
    expect(onChooseOuter).not.toHaveBeenCalled();
  });

  it("M1 Multi removeChecked：空勾选 Alert；Confirm 拒绝不发；Confirm 确认只 emit('remove', objs) 不发 rm/change 也不清本地列表", async () => {
    const items = [
      makeObj("idA", { pid: "mntH" }),
      makeObj("mntH:idB", { pid: "mntH" }),
    ];
    const emitSpy = vi.fn();
    const emit = emitSpy as unknown as WnObjMultiUploadTilesEmitter;
    const props: WnObjMultiUploadTilesProps = {
      value: items,
      valueType: "obj",
      mountHome: makeObj("mntH", { race: "DIR", nm: "home" }),
      upload: { target: "~/u" },
    };
    const uploadSetup = {
      _drag_enter: ref(false) as Ref<boolean>,
      _upload_files: ref([]) as Ref<ObjUploadItem[]>,
      target: () => null,
      uploadOptions: () => ({ target: "~/u" }),
      callback: vi.fn(),
    };
    const api = useWnObjMultiUploadTilesApi(props, {
      emit,
      upload: uploadSetup,
    });
    await api.reloadMountHome();
    await api.reloadObjs();

    // 1. 未勾选
    hMocks.alertMock.mockClear();
    await api.removeChecked();
    expect(hMocks.alertMock).toHaveBeenCalledWith(
      "Please Select files to delete",
      { type: "warn" }
    );
    expect(hMocks.confirmMock).not.toHaveBeenCalled();
    expect(emitSpy).not.toHaveBeenCalled();

    const checkedIds = ["mntH:idA"]; // ObjList 会加 mntH: 前缀（原 id 'idA' 不以 mntH 开头）
    const sel: WnObjWallSelectEmitInfo = {
      currentId: checkedIds[0],
      checkedIds,
      checked: [],
      index: 0,
    };
    await api.onSelect(sel);
    expect(api.CheckedItems.value.length).toBe(1);

    // 2. Confirm 取消
    hMocks.confirmMock.mockResolvedValueOnce(false);
    await api.removeChecked();
    expect(hMocks.confirmMock).toHaveBeenCalledWith("i18n:del-hard", {
      type: "warn",
    });
    expect(emitSpy).not.toHaveBeenCalled();

    // 3. Confirm 确认 → 只发 remove
    hMocks.confirmMock.mockResolvedValueOnce(true);
    await api.removeChecked();
    expect(hMocks.execMock).not.toHaveBeenCalled();
    expect(uploadSetup.callback).not.toHaveBeenCalled(); // upload callback 走 change 而非 removeChecked
    expect(emitSpy).toHaveBeenCalledTimes(1);
    expect(emitSpy.mock.calls[0][0]).toBe("remove");
    const removed = emitSpy.mock.calls[0][1] as WnObj[];
    expect(removed).toHaveLength(1);
    expect(removed[0].id).toBe("mntH:idA");
    expect(api.ObjList.value).toHaveLength(2); // 本地列表未因 remove 事件而减少
  });

  it("M2 Multi reloadObjs 当前源码限制：isWnObj 项进入 _obj_list；纯字符串 value 项进入 load_ids 但未 push list_ids 导致列表为 []", async () => {
    hMocks.objsFetchBy.mockResolvedValue([
      makeObj("s1", { ph: "/a/s1.txt" }),
    ]);
    hMocks.objsGetBy.mockResolvedValue([makeObj("s2")]);

    const mkApi = (value: WnObjInput[], valueType: WnObjMultiUploadTilesProps["valueType"]) =>
      useWnObjMultiUploadTilesApi(
        { value, valueType },
        {
          emit: (vi.fn() as unknown) as WnObjMultiUploadTilesEmitter,
          upload: {
            _drag_enter: ref(false),
            _upload_files: ref([] as ObjUploadItem[]),
            target: () => null,
            uploadOptions: () => ({ target: "~/u" }),
            callback: () => {},
          },
        }
      );

    const objApi = mkApi([makeObj("a1")], "obj");
    await objApi.reloadObjs();
    expect(objApi.ObjList.value).toHaveLength(1);
    expect(objApi.isEmpty.value).toBe(false);

    const strApi = mkApi(["/a/s1.txt"], "path");
    await strApi.reloadObjs();
    expect(hMocks.objsFetchBy).toHaveBeenCalledWith("/a/s1.txt");
    expect(strApi.ObjList.value).toEqual([]); // 锁定当前 list_ids 未收集字符串项的行为
    expect(strApi.isEmpty.value).toBe(true);
  });

  it("M3 Multi SFC 上传完成回调直接 emit('change', objs)，refresh 函数存在但当前模板/动作栏未触发", async () => {
    const onChange = vi.fn();
    const onRefresh = vi.fn();
    const Root = () =>
      h(WnObjMultiUploadTiles, {
        value: [makeObj("o1")],
        valueType: "obj",
        upload: { target: "~/u" },
        onChange,
        onRefresh,
      });
    await renderToString(h(Root));
    expect(hMocks.dropOptions.length).toBe(1);
    const uploaded = [makeObj("up1")];
    hMocks.dropOptions[0].callback(uploaded);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(uploaded);
    expect(onRefresh).not.toHaveBeenCalled();
  });
});
