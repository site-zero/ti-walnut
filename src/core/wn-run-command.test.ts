import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isLegacyTransportResolved, wnRunCommand, WnCommandHttpError } from "./wn-run-command";

const { alertErrorMock } = vi.hoisted(() => ({
  alertErrorMock: vi.fn(),
}));

vi.mock("@site0/ti-walnut", () => ({
  useSessionStore: () => ({
    data: { env: { PWD: "/home/demo/work" } },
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
