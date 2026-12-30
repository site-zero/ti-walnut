import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isLegacyTransportResolved, wnRunCommand, WnCommandHttpError } from "./wn-run-command";

const { alertErrorMock, resetSessionMock, switchSessionMock, sessionData } = vi.hoisted(
  () => ({
    alertErrorMock: vi.fn(),
    resetSessionMock: vi.fn(),
    switchSessionMock: vi.fn(),
    sessionData: { env: { PWD: "/home/demo/work" } as Record<string, any> },
  })
);

vi.mock("@site0/ti-walnut", () => ({
  useSessionStore: () => ({
    data: sessionData,
    resetSession: resetSessionMock,
    switchSession: switchSessionMock,
  }),
}));

vi.mock("@site0/tijs", () => ({
  AlertError: alertErrorMock,
}));

function mockResponse(status: number, body: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      status,
      ok: status >= 200 && status < 300,
      statusText: "",
      text: async () => body,
    })
  );
}

function runCommand(cmd: string, options: Record<string, any> = {}) {
  return wnRunCommand("http://localhost/a/run/wn-term", {}, cmd, options);
}

describe("wnRunCommand", () => {
  beforeEach(() => {
    alertErrorMock.mockReset();
    alertErrorMock.mockImplementation(async (_title: string, _cmd: any, reason: any) => {
      throw reason;
    });
    resetSessionMock.mockReset();
    switchSessionMock.mockReset();
    sessionData.env = { PWD: "/home/demo/work" };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns parsed JSON for a successful JSON response", async () => {
    mockResponse(200, '{"ok":true,"data":{"id":"abc"}}');

    await expect(runCommand("o id:abc", { as: "json" })).resolves.toEqual({
      ok: true,
      data: { id: "abc" },
    });
    expect(alertErrorMock).not.toHaveBeenCalled();
  });

  it("returns text for a successful text response", async () => {
    mockResponse(200, "plain output");

    await expect(runCommand("echo hi", { as: "text" })).resolves.toBe(
      "plain output"
    );
    expect(alertErrorMock).not.toHaveBeenCalled();
  });

  it("reports one JSON parse error for an invalid successful JSON response", async () => {
    mockResponse(200, "not-json");

    await expect(runCommand("o id:abc", { as: "json" })).rejects.toThrow();
    expect(alertErrorMock).toHaveBeenCalledTimes(1);
    expect(alertErrorMock.mock.calls[0][0]).toBe("Fail To Parse JSON");
  });

  it("returns parsed JSON when a non-2xx response body is JSON", async () => {
    mockResponse(500, '{"ok":false,"errCode":"e.bean.mapping.invalid"}');

    await expect(runCommand("ooml ...", { as: "json" })).resolves.toEqual({
      ok: false,
      errCode: "e.bean.mapping.invalid",
    });
    expect(alertErrorMock).not.toHaveBeenCalled();
  });

  it("returns parsed JSON for a non-2xx JSON response without as=json", async () => {
    mockResponse(500, '{"ok":false}');

    await expect(runCommand("ooml ...")).resolves.toEqual({ ok: false });
    expect(alertErrorMock).not.toHaveBeenCalled();
  });

  it("reports the server text as plain text error for a non-2xx text response", async () => {
    const serverText =
      "org.nutz.castor.FailToCastObjectException: Fail to cast '13..5' to <java.lang.Double>";
    mockResponse(500, serverText);

    await expect(runCommand("ooml ...", { as: "json" })).rejects.toBe(
      serverText
    );
    expect(alertErrorMock).toHaveBeenCalledTimes(1);
    expect(alertErrorMock.mock.calls[0][0]).toBe("Fail To Process");
    expect(alertErrorMock.mock.calls[0][2]).toBe(serverText);
  });

  it("rebuilds a non-2xx e.xxx text as a named Error when as=json", async () => {
    const serverText =
      "e.cmd.sqlx_dvcheck.fail : com.site0.walnut.ext.data.sqlx.processor.SqlExecResult@45be9f2e\n";
    mockResponse(500, serverText);

    let err: any;
    try {
      await runCommand("sqlx ...", { as: "json" });
    } catch (e) {
      err = e;
    }

    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe("e.cmd.sqlx_dvcheck.fail");
    expect(err.code).toBe("e.cmd.sqlx_dvcheck.fail");
    expect(err.message).toBe(
      "com.site0.walnut.ext.data.sqlx.processor.SqlExecResult@45be9f2e"
    );
    expect(alertErrorMock).toHaveBeenCalledTimes(1);
    expect(alertErrorMock.mock.calls[0][0]).toBe("Fail To Process");
  });

  it("keeps a non-2xx e.xxx text as raw text when as=text", async () => {
    const serverText = "e.cmd.sqlx_dvcheck.fail : SqlExecResult@45be9f2e";
    mockResponse(500, serverText);

    await expect(runCommand("sqlx ...", { as: "text" })).rejects.toBe(
      serverText
    );
    expect(alertErrorMock.mock.calls[0][0]).toBe("Fail To Process");
  });

  it("clears the ticket and returns on 401", async () => {
    mockResponse(401, "unauthorized");
    const clearTicket = vi.fn();

    await expect(
      runCommand("o id:abc", { as: "json", clearTicket })
    ).resolves.toBeUndefined();
    expect(clearTicket).toHaveBeenCalledTimes(1);
    expect(alertErrorMock).not.toHaveBeenCalled();
    expect(resetSessionMock).toHaveBeenCalledTimes(1);
  });
});

describe("wnRunCommand strict channel & legacy snapshots", () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => {
    unhandled.push(reason);
  };

  beforeEach(() => {
    alertErrorMock.mockReset();
    alertErrorMock.mockImplementation(async (_title: string, _cmd: any, reason: any) => {
      throw reason;
    });
    resetSessionMock.mockReset();
    switchSessionMock.mockReset();
    sessionData.env = { PWD: "/home/demo/work" };
    unhandled.length = 0;
    process.on("unhandledRejection", onUnhandled);
  });

  afterEach(async () => {
    await new Promise((r) => setTimeout(r, 20));
    process.off("unhandledRejection", onUnhandled);
    vi.unstubAllGlobals();
    expect(unhandled).toEqual([]);
  });

  it("S1: strict rejects non-2xx JSON with WnCommandHttpError for as=json and as=text", async () => {
    const raw = '{"ok":false,"errCode":"e.bean.mapping.invalid"}';
    for (const as of ["json", "text"] as const) {
      mockResponse(500, raw);
      let caught: any;
      await expect(
        runCommand("ooml ...", { as, strict: true }).catch((e) => {
          caught = e;
          throw e;
        })
      ).rejects.toBeInstanceOf(WnCommandHttpError);
      expect(caught.status).toBe(500);
      expect(caught.rawBody).toBe(raw);
      expect(caught.body).toEqual({
        ok: false,
        errCode: "e.bean.mapping.invalid",
      });
      expect(caught.legacyTransportResolved).toBe(true);
      expect(isLegacyTransportResolved(caught)).toBe(true);
    }
    expect(alertErrorMock).not.toHaveBeenCalled();
  });

  it("S2: strict rejects e.xxx text as named Error without legacyTransportResolved", async () => {
    const serverText =
      "e.cmd.sqlx_dvcheck.fail : reason here\n";
    mockResponse(500, serverText);
    const err: any = await runCommand("sqlx ...", {
      as: "json",
      strict: true,
    }).catch((e) => e);

    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe("e.cmd.sqlx_dvcheck.fail");
    expect(err.code).toBe("e.cmd.sqlx_dvcheck.fail");
    expect(err.status).toBe(500);
    expect(err.rawBody).toBe(serverText);
    expect(err.alerted).toBe(true);
    expect(err.legacyTransportResolved).toBeUndefined();
    expect(isLegacyTransportResolved(err)).toBe(false);
    expect(alertErrorMock).toHaveBeenCalledTimes(1);
    expect(alertErrorMock.mock.calls[0][0]).toBe("Fail To Process");
  });

  it("S3: strict rejects non-2xx plain text as Error with status/rawBody and legacyTransportResolved unset", async () => {
    const raw = "org.nutz.castor.FailToCastObjectException: bad";
    for (const as of ["json", "text"] as const) {
      mockResponse(500, raw);
      const err: any = await runCommand("ooml ...", { as, strict: true }).catch(
        (e) => e
      );
      expect(err).toBeInstanceOf(Error);
      expect(err.status).toBe(500);
      expect(err.rawBody).toBe(raw);
      expect(err.alerted).toBe(true);
      expect(err.legacyTransportResolved).toBeUndefined();
      expect(isLegacyTransportResolved(err)).toBe(false);
    }
    expect(alertErrorMock).toHaveBeenCalledTimes(2);
  });

  it("S4: strict rejects HTTP 401 with status=401 and legacyTransportResolved=true after clearTicket", async () => {
    mockResponse(401, "unauthorized");
    const clearTicket = vi.fn();
    const err: any = await runCommand("o id:abc", {
      as: "json",
      strict: true,
      clearTicket,
    }).catch((e) => e);

    expect(err).toBeInstanceOf(WnCommandHttpError);
    expect(err.status).toBe(401);
    expect(err.legacyTransportResolved).toBe(true);
    expect(isLegacyTransportResolved(err)).toBe(true);
    expect(clearTicket).toHaveBeenCalledTimes(1);
    expect(alertErrorMock).not.toHaveBeenCalled();
    expect(resetSessionMock).toHaveBeenCalledTimes(1);
  });

  it("S5: strict 200 resolves JSON; default bearAbort abort rejects marked; network error rejects original reason", async () => {
    mockResponse(200, '{"ok":true}');
    await expect(
      runCommand("o id:1", { as: "json", strict: true })
    ).resolves.toEqual({ ok: true });

    // 默认 bearAbort：legacy resolved undefined，strict reject 且带标记
    const abortReason: any = new Error("The operation was aborted");
    abortReason.name = "AbortError";
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(abortReason));
    await expect(
      runCommand("o id:1", { as: "json" })
    ).resolves.toBeUndefined();
    const abortErr: any = await runCommand("o id:1", {
      as: "json",
      strict: true,
    }).catch((e) => e);
    expect(abortErr).toBeDefined();
    expect(abortErr.name).toBe("AbortError");
    expect(abortErr.isAbort).toBe(true);
    expect(abortErr.legacyTransportResolved).toBe(true);

    // bearAbort:false：legacy 也 reject 原 reason
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(abortReason));
    await expect(
      runCommand("o id:1", { as: "json", bearAbort: false })
    ).rejects.toBe(abortReason);

    // 网络异常：legacy 与 strict 均 reject 原 reason，且无 legacyTransportResolved
    const netErr = new Error("socket hang up");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(netErr));
    const legacyNet: any = await runCommand("o id:1", { as: "json" }).catch(
      (e) => e
    );
    expect(legacyNet).toBe(netErr);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(netErr));
    const strictNet: any = await runCommand("o id:1", {
      as: "json",
      strict: true,
    }).catch((e) => e);
    expect(strictNet).toBe(netErr);
    expect(isLegacyTransportResolved(strictNet)).toBe(false);
  });

  it("S6: strict network error stays rejecting even when AlertError rejects with another value", async () => {
    const netErr = new Error("network down");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(netErr));
    alertErrorMock.mockRejectedValueOnce(new Error("modal close reason"));

    const caught: any = await runCommand("o id:1", { strict: true }).catch(
      (e) => e
    );
    expect(caught).toBe(netErr);
  });
});

describe("wnRunCommand alertError:false 静默开关", () => {
  beforeEach(() => {
    alertErrorMock.mockReset();
    alertErrorMock.mockImplementation(async (_title: string, _cmd: any, reason: any) => {
      throw reason;
    });
    resetSessionMock.mockReset();
    switchSessionMock.mockReset();
    sessionData.env = { PWD: "/home/demo/work" };
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("legacy 非 2xx 纯文本仍 reject 原文但不弹 AlertError", async () => {
    const serverText = "e.cmd.not_found : o abccc";
    mockResponse(500, serverText);

    await expect(
      runCommand("o abccc", { as: "text", alertError: false })
    ).rejects.toBe(serverText);
    expect(alertErrorMock).not.toHaveBeenCalled();
  });

  it("legacy 网络异常仍 reject 原错误但不弹 AlertError", async () => {
    const netErr = new Error("socket hang up");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(netErr));

    await expect(
      runCommand("o id:1", { as: "text", alertError: false })
    ).rejects.toBe(netErr);
    expect(alertErrorMock).not.toHaveBeenCalled();
  });

  it("strict 非 2xx e.xxx 与纯文本仍 reject 但不弹窗且不标记 alerted", async () => {
    const eText = "e.cmd.no_such : reason here\n";
    mockResponse(500, eText);
    const logicErr: any = await runCommand("o abccc", {
      as: "json",
      strict: true,
      alertError: false,
    }).catch((e) => e);
    expect(logicErr).toBeInstanceOf(Error);
    expect(logicErr.name).toBe("e.cmd.no_such");
    expect(logicErr.status).toBe(500);
    expect(logicErr.rawBody).toBe(eText);
    expect(logicErr.alerted).toBeUndefined();
    expect(alertErrorMock).not.toHaveBeenCalled();

    const plainText = "org.nutz.castor.FailToCastObjectException: bad";
    mockResponse(500, plainText);
    const textErr: any = await runCommand("o abccc", {
      as: "json",
      strict: true,
      alertError: false,
    }).catch((e) => e);
    expect(textErr).toBeInstanceOf(WnCommandHttpError);
    expect(textErr.rawBody).toBe(plainText);
    expect(textErr.alerted).toBeUndefined();
    expect(alertErrorMock).not.toHaveBeenCalled();
  });

  it("strict 网络异常仍 reject 原 reason 但不弹 AlertError", async () => {
    const netErr = new Error("network down");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(netErr));

    const caught: any = await runCommand("o id:1", {
      as: "json",
      strict: true,
      alertError: false,
    }).catch((e) => e);
    expect(caught).toBe(netErr);
    expect(alertErrorMock).not.toHaveBeenCalled();
  });

  it("200 非法 JSON 仍 reject SyntaxError 但不弹 AlertError", async () => {
    mockResponse(200, "not-json");

    const err: any = await runCommand("o id:1", {
      as: "json",
      alertError: false,
    }).catch((e) => e);
    expect(err).toBeInstanceOf(SyntaxError);
    expect(alertErrorMock).not.toHaveBeenCalled();
  });

  it("默认缺省仍弹 AlertError（开关默认 true）", async () => {
    const serverText = "e.cmd.not_found : o abccc";
    mockResponse(500, serverText);

    await expect(runCommand("o abccc", { as: "text" })).rejects.toBe(
      serverText
    );
    expect(alertErrorMock).toHaveBeenCalledTimes(1);
  });
});

describe("wnRunCommand W-SERVER 401 与宏契约", () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => {
    unhandled.push(reason);
  };

  beforeEach(() => {
    alertErrorMock.mockReset();
    alertErrorMock.mockImplementation(async (_t: string, _c: any, r: any) => {
      throw r;
    });
    resetSessionMock.mockReset();
    resetSessionMock.mockImplementation(() => {});
    switchSessionMock.mockReset();
    sessionData.env = { PWD: "/home/demo/work" };
    unhandled.length = 0;
    process.on("unhandledRejection", onUnhandled);
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(async () => {
    await new Promise((r) => setTimeout(r, 20));
    process.removeListener("unhandledRejection", onUnhandled);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    expect(unhandled).toEqual([]);
  });

  it("RC-1: 401 legacy clearTicket 抛错仍执行 resetSession 并 resolved undefined，不弹窗不 reload", async () => {
    mockResponse(401, "<html>401</html>");
    const reloadSpy = vi.fn();
    vi.stubGlobal("window", { location: { reload: reloadSpy } });
    const clearTicket = vi.fn(() => {
      throw new Error("user clearTicket boom");
    });

    await expect(
      runCommand("o id:1", { as: "json", clearTicket })
    ).resolves.toBeUndefined();
    expect(clearTicket).toHaveBeenCalledTimes(1);
    expect(resetSessionMock).toHaveBeenCalledTimes(1);
    expect(alertErrorMock).not.toHaveBeenCalled();
    expect(reloadSpy).not.toHaveBeenCalled();
  });

  it("RC-2: 401 strict resetSession 抛错仍 reject WnCommandHttpError(401, legacyTransportResolved)", async () => {
    mockResponse(401, "<html>401</html>");
    resetSessionMock.mockImplementationOnce(() => {
      throw new Error("resetSession boom");
    });

    const err: any = await runCommand("o id:1", {
      as: "json",
      strict: true,
    }).catch((e) => e);
    expect(err).toBeInstanceOf(WnCommandHttpError);
    expect(err.status).toBe(401);
    expect(err.legacyTransportResolved).toBe(true);
    expect(alertErrorMock).not.toHaveBeenCalled();
  });

  it("RC-3: change_session 默认同步 kickoff 但不等 switchSession 完成即 resolved 文本", async () => {
    let release!: () => void;
    const deferred = new Promise<void>((res) => {
      release = res;
    });
    switchSessionMock.mockReturnValueOnce(deferred);
    mockResponse(
      200,
      'hello\n<mos>:MACRO:change_session\n{"seid":"s2","exit":true,"old_seid":"s1"}'
    );

    const p = runCommand("cmd", { as: "text", mos: "<mos>" });
    const ret = await p;
    expect(ret).toBe("hello");
    expect(switchSessionMock).toHaveBeenCalledTimes(1);
    expect(switchSessionMock).toHaveBeenCalledWith("s2", true, "s1");
    release();
  });

  it("RC-4: change_session 默认模式 handler reject 不产生游离 unhandledRejection 且 exec 按 legacy resolved", async () => {
    const consoleErr = vi.spyOn(console, "error").mockImplementation(() => {});
    switchSessionMock.mockRejectedValueOnce(new Error("chse boom"));
    mockResponse(
      200,
      'hello\n<mos>:MACRO:change_session\n{"seid":"s2","exit":false,"old_seid":"s1"}'
    );

    await expect(runCommand("cmd", { as: "text", mos: "<mos>" })).resolves.toBe(
      "hello"
    );
    await new Promise((r) => setTimeout(r, 20));
    expect(unhandled).toEqual([]);
    expect(consoleErr).toHaveBeenCalled();

    // 非法 JSON5 body 的 handler 异常同样被安全接住
    switchSessionMock.mockClear();
    consoleErr.mockClear();
    mockResponse(200, "hello\n<mos>:MACRO:change_session\n{not-valid");
    await expect(runCommand("cmd", { as: "text", mos: "<mos>" })).resolves.toBe(
      "hello"
    );
    await new Promise((r) => setTimeout(r, 20));
    expect(unhandled).toEqual([]);
    expect(consoleErr).toHaveBeenCalled();
  });

  it("RC-5: change_session 无 seid 时默认与 awaitChangeSession:true 均同步 resetSession 且不调 switchSession", async () => {
    mockResponse(200, "bye\n<mos>:MACRO:change_session\n{}");
    await expect(runCommand("cmd", { as: "text", mos: "<mos>" })).resolves.toBe(
      "bye"
    );
    expect(resetSessionMock).toHaveBeenCalledTimes(1);
    expect(switchSessionMock).not.toHaveBeenCalled();

    mockResponse(200, "bye\n<mos>:MACRO:change_session\n{}");
    await expect(
      runCommand("cmd", { as: "text", mos: "<mos>", awaitChangeSession: true })
    ).resolves.toBe("bye");
    expect(resetSessionMock).toHaveBeenCalledTimes(2);
    expect(switchSessionMock).not.toHaveBeenCalled();
  });

  it("RC-6: change_session awaitChangeSession:true 等 switchSession 完成才 resolved，reject 时向上 reject", async () => {
    let release!: () => void;
    const deferred = new Promise<void>((res) => {
      release = res;
    });
    switchSessionMock.mockReturnValueOnce(deferred);
    mockResponse(
      200,
      'hello\n<mos>:MACRO:change_session\n{"seid":"s2","exit":true,"old_seid":"s1"}'
    );

    let settled = false;
    const p = runCommand("cmd", {
      as: "text",
      mos: "<mos>",
      awaitChangeSession: true,
    }).then((v) => {
      settled = true;
      return v;
    });

    await new Promise((r) => setTimeout(r, 20));
    expect(settled).toBe(false);
    expect(switchSessionMock).toHaveBeenCalledTimes(1);
    release();
    await expect(p).resolves.toBe("hello");

    // opt-in 下 switchSession reject 向上抛（as:text 非 2xx? 此处 200 -> 外层 catch 网络分支 legacy await AlertError 后 throw reason）
    const failErr = new Error("switch failed");
    switchSessionMock.mockRejectedValueOnce(failErr);
    mockResponse(
      200,
      'hello\n<mos>:MACRO:change_session\n{"seid":"s2"}'
    );
    await expect(
      runCommand("cmd", {
        as: "text",
        mos: "<mos>",
        awaitChangeSession: true,
      })
    ).rejects.toBe(failErr);
  });

  it("RC-7: update_envs 默认同步生效且非 2xx 也先处理宏（锁现状）", async () => {
    mockResponse(
      500,
      'err-text\n<mos>:MACRO:update_envs\n{"PWD":"/new","HOME":"/h"}'
    );
    await expect(
      runCommand("cmd", { as: "text", mos: "<mos>" })
    ).rejects.toBe("err-text");
    expect(sessionData.env).toEqual({ PWD: "/new", HOME: "/h" });
    expect(alertErrorMock).toHaveBeenCalledTimes(1);
    expect(alertErrorMock.mock.calls[0][0]).toBe("Fail To Process");
  });

  it("RC-8: 非 2xx JSON5（单引号/尾逗号）legacy resolved 解析对象，strict reject WnCommandHttpError 带 body 与 rawBody", async () => {
    const raw = "{ok:false, msg:'x',}";
    mockResponse(500, raw);
    await expect(runCommand("cmd", { as: "json" })).resolves.toEqual({
      ok: false,
      msg: "x",
    });
    expect(alertErrorMock).not.toHaveBeenCalled();

    mockResponse(500, raw);
    const err: any = await runCommand("cmd", { as: "json", strict: true }).catch(
      (e) => e
    );
    expect(err).toBeInstanceOf(WnCommandHttpError);
    expect(err.body).toEqual({ ok: false, msg: "x" });
    expect(err.rawBody).toBe(raw);
    expect(err.legacyTransportResolved).toBe(true);
  });

  it("RC-9: 200 as:json 收到 e.* 文本时 legacy 与 strict 均弹 Fail To Parse JSON 后 reject SyntaxError", async () => {
    for (const strict of [false, true]) {
      alertErrorMock.mockClear();
      mockResponse(200, "e.cmd.xxx : reason");
      const err: any = await runCommand("cmd", {
        as: "json",
        strict,
      }).catch((e) => e);
      expect(err).toBeInstanceOf(SyntaxError);
      expect(err.name).toBe("SyntaxError");
      expect(alertErrorMock).toHaveBeenCalledTimes(1);
      expect(alertErrorMock.mock.calls[0][0]).toBe("Fail To Parse JSON");
    }
  });
});
