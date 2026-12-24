import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { wnRunCommand } from "./wn-run-command";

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
