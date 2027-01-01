import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref, toRaw } from "vue";
import type { Ref } from "vue";
import JSON5 from "json5";
import type {
  WnObj,
  WnObjInput,
  WnUploadFileOptions,
} from "@site0/ti-walnut";
import {
  useWnObjUploader,
  type WnObjUploaderEmitter,
  type WnObjUploaderProps,
} from "./use-wn-obj-uploader";

const h = vi.hoisted(() => ({
  uploadFileMock: vi.fn(),
  execMock: vi.fn(),
  loadBase64Mock: vi.fn(),
  alertMock: vi.fn(),
  objsFetch: vi.fn(),
  objsGet: vi.fn(),
}));

vi.mock("@site0/ti-walnut", async () => {
  const wnTypes = await import("../../_types/wn-types");
  return {
    Walnut: {
      uploadFile: h.uploadFileMock,
      exec: h.execMock,
      loadBase64Data: h.loadBase64Mock,
    },
    isAjaxResult: wnTypes.isAjaxResult,
    isWnObj: wnTypes.isWnObj,
    // 与 src/core/wn-util.ts:151-157 parseObjId 同一实现
    parseObjId: (id: string) => {
      const m = /^([^:]+):([^:]+)$/.exec(id);
      return m ? { homeId: m[1], selfId: m[2] } : { selfId: id };
    },
    getWnObjIcon: () => "far-file",
    useWnObj: () => ({
      fetch: h.objsFetch,
      get: h.objsGet,
    }),
  };
});

vi.mock("@site0/tijs", async () => {
  const { default: _ } = await import("lodash");
  return {
    Alert: h.alertMock,
    I18n: { text: (key: string) => key, textf: (key: string) => key },
    Icons: {
      toIconObj: () => ({
        type: "image",
        value: "icon:far-file",
        link: true,
      }),
    },
    Util: {
      jsonClone: <T,>(v: T): T => _.cloneDeep(v),
    },
  };
});

function makeWnObj(id: string, extra: Record<string, unknown> = {}): WnObj {
  return {
    id,
    nm: "note.txt",
    race: "FILE",
    mime: "text/plain",
    ...extra,
  };
}

function makeEmitter() {
  const emit = vi.fn();
  return { emit: emit as unknown as WnObjUploaderEmitter, spy: emit };
}

function makeUploader(
  propsPatch: Partial<WnObjUploaderProps> = {},
  initialObj?: WnObj
) {
  const props: WnObjUploaderProps = {
    upload: { target: "~/upload" },
    ...propsPatch,
  };
  const _obj: Ref<WnObj | undefined> = ref(initialObj);
  const _base64_data = ref<string | undefined>();
  const { emit, spy } = makeEmitter();
  const api = useWnObjUploader(props, emit, _obj, _base64_data);
  return { api, props, _obj, _base64_data, emit, emitSpy: spy };
}

function makeDeferred<T = unknown>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function flushMicrotasks(times = 8) {
  for (let i = 0; i < times; i++) {
    await Promise.resolve();
  }
}

describe("useWnObjUploader W02-F20 上传与选择动作-结果-状态-事件矩阵", () => {
  let consoleErrSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers();
    h.uploadFileMock.mockReset();
    h.execMock.mockReset();
    h.loadBase64Mock.mockReset();
    h.alertMock.mockReset();
    h.objsFetch.mockReset();
    h.objsGet.mockReset();
    h.loadBase64Mock.mockResolvedValue("base64-thumb");
    consoleErrSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    consoleErrSpy.mockRestore();
  });

  it("U0: upload.target 为空时 Alert danger、早退 resolve undefined，_file 保留导致 isUploading 恒 true 且不发事件", async () => {
    const { api, emitSpy } = makeUploader({ upload: { target: "" } });
    const f = new File(["abc"], "a.txt", { type: "text/plain" });
    await expect(api.doUpload(f)).resolves.toBeUndefined();
    expect(h.alertMock).toHaveBeenCalledTimes(1);
    expect(h.alertMock).toHaveBeenCalledWith("i18n:e-upload-target-not-set", {
      type: "danger",
    });
    expect(h.uploadFileMock).not.toHaveBeenCalled();
    expect(api.isUploading.value).toBe(true);
    expect(api.Text.value).toBe("a.txt");
    expect(emitSpy).not.toHaveBeenCalled();
  });

  it("U1: 默认 valueType=idPath 上传成功发 change('id:<id>') 不发 fail；_file 清除、_progress 保留最后回调值", async () => {
    const obj = makeWnObj("o1");
    const callerProgress = vi.fn();
    const callerSignal = new AbortController().signal;
    const rawUpload: WnUploadFileOptions = {
      target: "~/upload",
      progress: callerProgress,
      signal: callerSignal,
    };
    h.uploadFileMock.mockImplementation(
      async (_file: File, opts: WnUploadFileOptions) => {
        opts.progress?.({ percent: 0.4, loaded: 4, total: 10 });
        return { ok: true, data: obj };
      }
    );
    const { api, emitSpy, _obj } = makeUploader({ upload: rawUpload });
    const f = new File(["abc"], "a.txt", { type: "text/plain" });
    const ret = await api.doUpload(f);
    expect(ret).toBeUndefined();
    expect(toRaw(_obj.value)).toBe(obj); // __set_obj 不克隆（ref 读回为响应式代理）
    expect(emitSpy).toHaveBeenCalledTimes(1);
    expect(emitSpy).toHaveBeenCalledWith("change", "id:o1");
    expect(api.isUploading.value).toBe(false);
    expect(api.Progress.value).toBe(0.4);
    expect(api.FailMessage.value).toBeUndefined();
    expect(api.isInvalid.value).toBe(false);
    const previewIcon = api.Preview.value.src as
      | { type?: string; value?: string; link?: boolean }
      | undefined;
    expect(previewIcon?.type).toBe("image");
    expect(previewIcon?.value).toBe("icon:far-file");
    expect(callerProgress).not.toHaveBeenCalled();
    const passedOpts = h.uploadFileMock.mock.calls[0][1] as WnUploadFileOptions;
    expect(passedOpts.signal).toBeDefined();
    expect(passedOpts.signal).not.toBe(callerSignal);
  });

  it("U1b: valueType 四种序列化结果 obj/id/idPath/path（ph 与 pid/nm 两种 path 形态）", async () => {
    const obj = makeWnObj("o1", { ph: "/mnt/a/note.txt", pid: "d1" });
    h.uploadFileMock.mockResolvedValue({ ok: true, data: obj });

    const asObj = makeUploader({ valueType: "obj" });
    await asObj.api.doUpload(new File(["x"], "note.txt"));
    expect(asObj.emitSpy).toHaveBeenLastCalledWith("change", obj);
    expect(asObj.emitSpy.mock.calls[0][1]).not.toBe(obj); // obj 模式 jsonClone

    const asId = makeUploader({ valueType: "id" });
    await asId.api.doUpload(new File(["x"], "note.txt"));
    expect(asId.emitSpy).toHaveBeenLastCalledWith("change", "o1");

    const asPath = makeUploader({ valueType: "path" });
    await asPath.api.doUpload(new File(["x"], "note.txt"));
    expect(asPath.emitSpy).toHaveBeenLastCalledWith("change", "/mnt/a/note.txt");

    const { ph: _omitPh, ...noPh } = obj;
    h.uploadFileMock.mockResolvedValueOnce({ ok: true, data: noPh });
    const asPidPath = makeUploader({ valueType: "path" });
    await asPidPath.api.doUpload(new File(["x"], "note.txt"));
    expect(asPidPath.emitSpy).toHaveBeenLastCalledWith("change", "id:d1/note.txt");
  });

  it("U2: valueType=path 但缺少 ph/pid 时，_obj 已更新，随后抛错进 catch 只 console.error 不发 change/fail", async () => {
    const obj = makeWnObj("o1"); // 无 ph/pid
    h.uploadFileMock.mockResolvedValue({ ok: true, data: obj });
    const { api, emitSpy, _obj } = makeUploader({ valueType: "path" });
    await expect(
      api.doUpload(new File(["x"], "note.txt"))
    ).resolves.toBeUndefined();
    expect(toRaw(_obj.value)).toBe(obj);
    expect(emitSpy).not.toHaveBeenCalled();
    expect(api.FailMessage.value).toBeUndefined();
    expect(api.isInvalid.value).toBe(false);
    expect(api.isUploading.value).toBe(false);
    expect(consoleErrSpy).toHaveBeenCalledTimes(1);
    expect(consoleErrSpy.mock.calls[0][0]).toBe("Upload Result Fail:");
    expect(consoleErrSpy.mock.calls[0][1]).toBeInstanceOf(Error);
  });

  it("U3: AjaxResult ok:false 只写 FailMessage=msg 与 isInvalid，不发 fail/change；无 msg 时 isInvalid=false", async () => {
    h.uploadFileMock.mockResolvedValueOnce({ ok: false, msg: "quota exceeded" });
    const first = makeUploader();
    await first.api.doUpload(new File(["x"], "note.txt"));
    expect(first.api.FailMessage.value).toBe("quota exceeded");
    expect(first.api.isInvalid.value).toBe(true);
    expect(first.api.isUploading.value).toBe(false);
    expect(first.emitSpy).not.toHaveBeenCalled();

    h.uploadFileMock.mockResolvedValueOnce({ ok: false });
    const noMsg = makeUploader();
    await noMsg.api.doUpload(new File(["x"], "note.txt"));
    expect(noMsg.api.FailMessage.value).toBeUndefined();
    expect(noMsg.api.isInvalid.value).toBe(false);
    expect(noMsg.emitSpy).not.toHaveBeenCalled();
  });

  it("U4: ok:true 但 data 非 isWnObj（缺 race/nm）发 InvalidResult fail；data=undefined 时 FailMessage 为 undefined", async () => {
    const badData = { id: "x1", nm: "a.txt" }; // 缺 race
    h.uploadFileMock.mockResolvedValueOnce({ ok: true, data: badData });
    const first = makeUploader();
    await first.api.doUpload(new File(["x"], "note.txt"));
    const expectedStr = JSON5.stringify(badData, null, 2);
    expect(first.api.FailMessage.value).toBe(expectedStr);
    expect(first.emitSpy).toHaveBeenCalledTimes(1);
    expect(first.emitSpy).toHaveBeenCalledWith("fail", {
      ok: false,
      msg: "e.web.obj.upload.InvalidResult",
      data: expectedStr,
    });
    expect(first._obj.value).toBeUndefined();

    h.uploadFileMock.mockResolvedValueOnce({ ok: true, data: undefined });
    const undefData = makeUploader();
    await undefData.api.doUpload(new File(["x"], "note.txt"));
    expect(undefData.api.FailMessage.value).toBeUndefined();
    expect(undefData.api.isInvalid.value).toBe(false);
    expect(undefData.emitSpy).toHaveBeenCalledWith("fail", {
      ok: false,
      msg: "e.web.obj.upload.InvalidResult",
      data: undefined,
    });
  });

  it("U5: 非 AjaxResult resolved 结果写 JSON5 串并 emit('fail', { ok:false, msg:'e.web.obj.upload.Fail', data:原值 })", async () => {
    const nonAjax = { message: "unexpected", code: 7 }; // ok 非 boolean
    h.uploadFileMock.mockResolvedValue(nonAjax);
    const { api, emitSpy } = makeUploader();
    await api.doUpload(new File(["x"], "note.txt"));
    expect(api.FailMessage.value).toBe(JSON5.stringify(nonAjax, null, 2));
    expect(api.isInvalid.value).toBe(true);
    expect(emitSpy).toHaveBeenCalledTimes(1);
    expect(emitSpy).toHaveBeenCalledWith("fail", {
      ok: false,
      msg: "e.web.obj.upload.Fail",
      data: nonAjax,
    });
  });

  it("U6: uploadFile reject（Error 或非 2xx JSON 错误体 reo）进 catch 只 console.error，不发 fail、不写 FailMessage", async () => {
    const err = new Error("required prefix missing");
    h.uploadFileMock.mockRejectedValueOnce(err);
    const first = makeUploader();
    await expect(
      first.api.doUpload(new File(["x"], "note.txt"))
    ).resolves.toBeUndefined();
    expect(consoleErrSpy).toHaveBeenCalledWith("Upload Result Fail:", err);
    expect(first.emitSpy).not.toHaveBeenCalled();
    expect(first.api.FailMessage.value).toBeUndefined();
    expect(first.api.isUploading.value).toBe(false);

    // 真实 uploadFile 非 2xx / !reo.ok 时 reject 的是解析后的响应体（wn-server.ts:1497-1500）
    const rejectBody = { ok: false, msg: "e.upload.forbid" };
    h.uploadFileMock.mockRejectedValueOnce(rejectBody);
    const second = makeUploader();
    await expect(
      second.api.doUpload(new File(["x"], "note.txt"))
    ).resolves.toBeUndefined();
    expect(consoleErrSpy).toHaveBeenCalledWith("Upload Result Fail:", rejectBody);
    expect(second.emitSpy).not.toHaveBeenCalled();
    expect(second.api.FailMessage.value).toBeUndefined();
  });

  it("U7: abortUpload 中止当前上传：reject AbortError 被 catch 吞掉并 console.error，不发 fail/change，_file 清空", async () => {
    h.uploadFileMock.mockImplementation(
      (_file: File, opts: WnUploadFileOptions) =>
        new Promise((_resolve, reject) => {
          opts.signal?.addEventListener("abort", () => {
            reject(new DOMException("The upload was aborted", "AbortError"));
          });
        })
    );
    const { api, emitSpy } = makeUploader();
    const p = api.doUpload(new File(["x"], "note.txt"));
    expect(api.isUploading.value).toBe(true);
    api.abortUpload();
    await expect(p).resolves.toBeUndefined();
    expect(api.isUploading.value).toBe(false);
    expect(emitSpy).not.toHaveBeenCalled();
    expect(consoleErrSpy).toHaveBeenCalledTimes(1);
    expect(consoleErrSpy.mock.calls[0][0]).toBe("Upload Result Fail:");
  });

  it("U8 竞态回归（微任务立即 settle）：旧上传被取消 settle 不得清掉新上传的 _file / isUploading", async () => {
    let resolveB!: (v: unknown) => void;
    h.uploadFileMock.mockImplementation(
      (_file: File, opts: WnUploadFileOptions) =>
        new Promise((resolve, reject) => {
          opts.signal?.addEventListener("abort", () => {
            reject(new DOMException("The upload was aborted", "AbortError"));
          });
          if (_file.name === "b.txt") {
            resolveB = resolve;
          }
        })
    );
    const { api, emitSpy } = makeUploader();
    const fa = new File(["a"], "a.txt");
    const fb = new File(["b"], "b.txt");
    const pA = api.doUpload(fa);
    const pB = api.doUpload(fb);
    await flushMicrotasks();
    await pA;

    // B 仍在网络上传中，不能因 A 的 settle 被置成空闲
    expect(api.isUploading.value).toBe(true);
    expect(api.Text.value).toBe("b.txt");
    const optsB = h.uploadFileMock.mock.calls[1][1] as WnUploadFileOptions;
    const optsA = h.uploadFileMock.mock.calls[0][1] as WnUploadFileOptions;
    expect(optsA.signal?.aborted).toBe(true);
    expect(optsB.signal?.aborted).toBe(false);

    const objB = makeWnObj("oB", { nm: "b.txt" });
    resolveB({ ok: true, data: objB });
    await pB;
    expect(api.isUploading.value).toBe(false);
    expect(emitSpy).toHaveBeenCalledTimes(1);
    expect(emitSpy).toHaveBeenCalledWith("change", "id:oB");
  });

  it("U9 竞态回归（迟到 settle 且同一 File 引用连续上传两次）：旧实例不得清新实例 _file", async () => {
    const first = makeDeferred<unknown>();
    const second = makeDeferred<unknown>();
    let call = 0;
    h.uploadFileMock.mockImplementation(() => {
      call++;
      return call === 1 ? first.promise : second.promise;
    });
    const { api } = makeUploader();
    const f = new File(["same"], "same.txt");
    const p1 = api.doUpload(f);
    const p2 = api.doUpload(f);
    // 第一次迟到 reject（即使第一个 signal 已 aborted，mock 手动延迟 reject）
    first.reject(new Error("late failure of A"));
    await p1;
    expect(api.isUploading.value).toBe(true);
    expect(api.Text.value).toBe("same.txt");

    second.resolve({ ok: true, data: makeWnObj("oNew", { nm: "same.txt" }) });
    await p2;
    expect(api.isUploading.value).toBe(false);
  });

  it("C1: doChooseFile 成功只发 choose-file（payload 含 obj/value/objId.selfId），不发 change", async () => {
    const newObj = makeWnObj("home1:o9");
    const onOpenToChooseFile = vi.fn(async () => newObj);
    const { api, _obj, emitSpy } = makeUploader({ onOpenToChooseFile });
    await expect(api.doChooseFile()).resolves.toBeUndefined();
    expect(onOpenToChooseFile).toHaveBeenCalledWith(null);
    expect(toRaw(_obj.value)).toBe(newObj); // doChooseFile 直接赋引用、不经 __set_obj 克隆（ref 读回为代理）
    expect(emitSpy).toHaveBeenCalledTimes(1);
    expect(emitSpy).toHaveBeenCalledWith("choose-file", {
      obj: newObj,
      value: "id:home1:o9",
      objId: { homeId: "home1", selfId: "o9" },
    });

    // 无 homeId 两段式前缀时 objId 仅含 selfId
    const plainObj = makeWnObj("plain9");
    const second = makeUploader({
      onOpenToChooseFile: async () => plainObj,
    });
    await second.api.doChooseFile();
    expect(second.emitSpy).toHaveBeenCalledWith("choose-file", {
      obj: plainObj,
      value: "id:plain9",
      objId: { selfId: "plain9" },
    });
  });

  it("C2: doChooseFile 回调取消（null/undefined/void）或未配置回调时不发任何事件", async () => {
    const initial = makeWnObj("old1");
    for (const ret of [null, undefined, void 0]) {
      const u = makeUploader({
        onOpenToChooseFile: async () => ret,
      }, initial);
      await expect(u.api.doChooseFile()).resolves.toBeUndefined();
      expect(toRaw(u._obj.value)).toBe(initial);
      expect(u.emitSpy).not.toHaveBeenCalled();
    }
    const noCb = makeUploader();
    await noCb.api.doChooseFile();
    expect(noCb.emitSpy).not.toHaveBeenCalled();
  });

  it("C3: doChooseFile 在 valueType=path 且对象缺 ph/pid 时 reject（无 try/catch），_obj 已赋值且不发事件", async () => {
    const badPathObj = makeWnObj("o1"); // 无 ph/pid
    const u = makeUploader({
      valueType: "path",
      onOpenToChooseFile: async () => badPathObj,
    });
    await expect(u.api.doChooseFile()).rejects.toThrow("Fail to create WnObj Path");
    expect(toRaw(u._obj.value)).toBe(badPathObj);
    expect(u.emitSpy).not.toHaveBeenCalled();
  });

  it("L1: loadObj 空输入清 _obj/_base64_data；idPath 截取第 4 字符起并加 mountHome.id 前缀；缓存与 base64 加载", async () => {
    const mnt = makeWnObj("mnt001", { race: "DIR", nm: "attachments" });
    const loaded = makeWnObj("mnt001:child1", { thumb: "id:thumb1" });
    h.objsGet.mockResolvedValue(loaded);
    const initial = makeWnObj("old");
    const { api, _obj, _base64_data } = makeUploader(
      { valueType: "idPath", mountHome: mnt },
      initial
    );

    await api.loadObj(undefined);
    expect(_obj.value).toBeUndefined();
    expect(_base64_data.value).toBeUndefined();
    expect(h.objsGet).not.toHaveBeenCalled();

    await api.loadObj("id: child1 ");
    expect(h.objsGet).toHaveBeenCalledWith("mnt001:child1");
    expect(_obj.value).toEqual(loaded);
    expect(h.loadBase64Mock).toHaveBeenCalledWith("id:thumb1");
    expect(_base64_data.value).toBe("base64-thumb");

    // 缓存命中后换另一个 obj 再回来，不再 objs.get
    _obj.value = undefined;
    await api.loadObj("id:child1");
    expect(h.objsGet).toHaveBeenCalledTimes(1);
  });

  it("L2: loadObj path 模式用 objs.fetch；objs.get reject 时 loadObj 原样 reject（不吞错）", async () => {
    const fetched = makeWnObj("p1", { ph: "/a/b.txt" });
    h.objsFetch.mockResolvedValue(fetched);
    const { api, _obj } = makeUploader({ valueType: "path" });
    await api.loadObj("/a/b.txt");
    expect(h.objsFetch).toHaveBeenCalledWith("/a/b.txt");
    expect(_obj.value).toEqual(fetched);

    const boom = new Error("network down");
    h.objsGet.mockRejectedValue(boom);
    const idHook = makeUploader({ valueType: "id" });
    await expect(idHook.api.loadObj("missing")).rejects.toBe(boom);
  });
});

describe("useWnObjUploader W02-F04 / W03-F05 删除顺序与回调语义基线快照", () => {
  let consoleErrSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers();
    h.uploadFileMock.mockReset();
    h.execMock.mockReset();
    h.loadBase64Mock.mockReset();
    h.alertMock.mockReset();
    h.objsFetch.mockReset();
    h.objsGet.mockReset();
    consoleErrSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    consoleErrSpy.mockRestore();
  });

  it("R1 基线快照：canRemoveFile 默认先远端 rm（1 参调用）→ onRemoveFile → 200ms 后清本地并发 change(null)", async () => {
    const seq: string[] = [];
    h.execMock.mockImplementation(async () => {
      seq.push("rm");
      return "ok";
    });
    const initial = makeWnObj("o1");
    const onRemoveFile = vi.fn<
      (obj: WnObj, emit: WnObjUploaderEmitter) => Promise<boolean>
    >(async () => {
      seq.push("cb");
      return true;
    });
    const { api, _obj, _base64_data, emitSpy } = makeUploader(
      { onRemoveFile },
      initial
    );
    _base64_data.value = "abc";

    await expect(api.doRemoveFile()).resolves.toBeUndefined();
    expect(seq).toEqual(["rm", "cb"]);
    expect(h.execMock).toHaveBeenCalledTimes(1);
    expect(h.execMock).toHaveBeenCalledWith("rm 'id:o1'");
    expect(h.execMock.mock.calls[0]).toHaveLength(1);
    expect(onRemoveFile).toHaveBeenCalledTimes(1);
    expect(onRemoveFile.mock.calls[0][0]).toEqual(initial);
    expect(onRemoveFile.mock.calls[0][0]).not.toBe(initial); // { ..._obj.value } 浅拷贝快照
    expect(onRemoveFile.mock.calls[0][1]).toBe(emitSpy);

    // 200ms 未到：本地状态未清、change(null) 未发
    vi.advanceTimersByTime(199);
    expect(_obj.value).toEqual(initial);
    expect(emitSpy).not.toHaveBeenCalled();
    expect(api.Progress.value).toBe(1);

    vi.advanceTimersByTime(1);
    expect(_obj.value).toBeUndefined();
    expect(_base64_data.value).toBeUndefined();
    expect(api.FailMessage.value).toBeUndefined();
    expect(api.Progress.value).toBe(0);
    expect(emitSpy).toHaveBeenCalledTimes(1);
    expect(emitSpy).toHaveBeenCalledWith("change", null);
  });

  it("R2 基线快照：onRemoveFile 返回 false 不撤销已完成的远端 rm，只阻止本地清理且不 reset Progress、不发 change", async () => {
    const seq: string[] = [];
    h.execMock.mockImplementation(async () => {
      seq.push("rm");
      return { ok: true };
    });
    const initial = makeWnObj("o1");
    const onRemoveFile = vi.fn(async () => {
      seq.push("cb");
      return false;
    });
    const { api, _obj, emitSpy } = makeUploader({ onRemoveFile }, initial);
    await api.doRemoveFile();
    expect(seq).toEqual(["rm", "cb"]);
    vi.advanceTimersByTime(1000);
    expect(_obj.value).toEqual(initial);
    expect(emitSpy).not.toHaveBeenCalled();
    expect(api.Progress.value).toBe(1);
  });

  it("R3: canRemoveFile=false + onRemoveFile 返回 true：不跑远端 rm，回调 true 直接触发延迟本地清理（bunya 模式）", async () => {
    const initial = makeWnObj("o1");
    const onRemoveFile = vi.fn(async () => true);
    const { api, _obj, emitSpy } = makeUploader(
      { canRemoveFile: false, onRemoveFile },
      initial
    );
    await api.doRemoveFile();
    expect(h.execMock).not.toHaveBeenCalled();
    expect(onRemoveFile).toHaveBeenCalledTimes(1);
    expect(emitSpy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(_obj.value).toBeUndefined();
    expect(emitSpy).toHaveBeenCalledWith("change", null);
  });

  it("R4: canRemoveFile=false 且无 onRemoveFile（或回调返回 falsy）：del_ok 保持 false，不清理也不发 change", async () => {
    const initial = makeWnObj("o1");
    const noCb = makeUploader({ canRemoveFile: false }, initial);
    await noCb.api.doRemoveFile();
    vi.advanceTimersByTime(500);
    expect(h.execMock).not.toHaveBeenCalled();
    expect(noCb._obj.value).toEqual(initial);
    expect(noCb.emitSpy).not.toHaveBeenCalled();
    expect(noCb.api.Progress.value).toBe(0);

    const u = makeUploader(
      { canRemoveFile: false, onRemoveFile: async () => false },
      initial
    );
    await u.api.doRemoveFile();
    vi.advanceTimersByTime(500);
    expect(u._obj.value).toEqual(initial);
    expect(u.emitSpy).not.toHaveBeenCalled();
  });

  it("R5: onRemoveFile 抛错/reject 时 doRemoveFile reject 原错误，远端 rm 已执行但本地不清理不发 change", async () => {
    h.execMock.mockResolvedValue("ok");
    const err = new Error("business reject");
    const onRemoveFile = vi.fn(async () => {
      throw err;
    });
    const initial = makeWnObj("o1");
    const { api, _obj, emitSpy } = makeUploader({ onRemoveFile }, initial);
    await expect(api.doRemoveFile()).rejects.toBe(err);
    expect(h.execMock).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    expect(_obj.value).toEqual(initial);
    expect(emitSpy).not.toHaveBeenCalled();
    expect(api.Progress.value).toBe(1);
  });

  it("R6: 远端 rm reject 时 doRemoveFile reject，onRemoveFile 不调用，无本地清理", async () => {
    const err = new Error("http fail");
    h.execMock.mockRejectedValue(err);
    const onRemoveFile = vi.fn(async () => true);
    const initial = makeWnObj("o1");
    const { api, _obj, emitSpy } = makeUploader({ onRemoveFile }, initial);
    await expect(api.doRemoveFile()).rejects.toBe(err);
    expect(onRemoveFile).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(_obj.value).toEqual(initial);
    expect(emitSpy).not.toHaveBeenCalled();
  });

  it("R7: _obj 缺失或 _obj.id 为空时仅立即 emit('change', null)，不跑 rm/onRemoveFile/延迟定时器也不清 FailMessage", async () => {
    const noObj = makeUploader();
    await noObj.api.doRemoveFile();
    expect(h.execMock).not.toHaveBeenCalled();
    expect(noObj.emitSpy).toHaveBeenCalledTimes(1);
    expect(noObj.emitSpy).toHaveBeenCalledWith("change", null);
    expect(vi.getTimerCount()).toBe(0);

    // _obj 无 id：立即通知且保留既有 FailMessage 与 Progress
    const noIdObj = { nm: "noid" } as WnObj;
    const emptyId = makeUploader({}, noIdObj);
    await emptyId.api.doRemoveFile();
    expect(h.execMock).not.toHaveBeenCalled();
    expect(emptyId.emitSpy).toHaveBeenCalledWith("change", null);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("R8 opt-in strict 参数：默认与 {strict:false} 精确 1 参 legacy 调用；{strict:true} 传 ('rm...', { strict:true })", async () => {
    h.execMock.mockResolvedValue("ok");
    const def = makeUploader({}, makeWnObj("o1"));
    await def.api.doRemoveFile();
    expect(h.execMock.mock.calls[0]).toEqual(["rm 'id:o1'"]);

    const falsy = makeUploader({}, makeWnObj("o1"));
    await falsy.api.doRemoveFile({ strict: false });
    expect(h.execMock.mock.calls[1]).toEqual(["rm 'id:o1'"]);

    const strict = makeUploader({}, makeWnObj("o1"));
    await strict.api.doRemoveFile({ strict: true });
    expect(h.execMock.mock.calls[2]).toEqual(["rm 'id:o1'", { strict: true }]);

    // strict 下 onRemoveFile false 语义不变
    h.execMock.mockResolvedValueOnce("ok");
    const strictCbFalse = makeUploader(
      { onRemoveFile: async () => false },
      makeWnObj("o1")
    );
    await strictCbFalse.api.doRemoveFile({ strict: true });
    expect(h.execMock.mock.calls[3]).toEqual(["rm 'id:o1'", { strict: true }]);
    vi.advanceTimersByTime(500);
    expect(strictCbFalse.emitSpy).not.toHaveBeenCalled();
  });

  it("R9: 200ms 延迟清理窗口内重新 loadObj 新对象时，旧定时器仍按 legacy 清空并 emit change(null)", async () => {
    h.execMock.mockResolvedValue("ok");
    const u = makeUploader({ valueType: "path" }, makeWnObj("o1"));
    await u.api.doRemoveFile();
    const o2 = makeWnObj("o2", { ph: "/path/o2" });
    h.objsFetch.mockResolvedValue(o2);
    await u.api.loadObj("/path/o2");
    expect(u._obj.value?.id).toBe("o2");
    vi.advanceTimersByTime(200);
    expect(u._obj.value).toBeUndefined();
    expect(u.emitSpy).toHaveBeenLastCalledWith("change", null);
  });
});
