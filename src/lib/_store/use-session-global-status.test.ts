import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  walnutMock: {
    saveTicketToLocal: vi.fn(),
    signInToDomain: vi.fn(),
    fetchMySession: vi.fn(),
  },
  alertMock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@site0/ti-walnut", async () => {
  const gl = await import("../_features/use-global-status");
  return {
    toWnRoles: (r: any) => r || {},
    toWnUserRace: (r: any) => r || "USER",
    getGlobalStatus: gl.getGlobalStatus,
    useGlobalStatus: gl.useGlobalStatus,
  };
});
vi.mock("../../core", () => ({ Walnut: h.walnutMock }));
vi.mock("@site0/tijs", () => ({
  Alert: h.alertMock,
  toGender: (g: any) => g,
  Util: { appendPath: (...ps: string[]) => ps.filter(Boolean).join("/") },
}));

import { getGlobalStatus } from "../_features/use-global-status";
import { useSessionStore } from "./use-session.store";

describe("useSessionStore 与全局运行状态联动", () => {
  beforeEach(() => {
    h.walnutMock.saveTicketToLocal.mockReset();
    h.walnutMock.signInToDomain.mockReset();
    h.walnutMock.fetchMySession.mockReset();
    getGlobalStatus().resetData();
  });

  it("signIn 不触发真实 resetData 且 processing 覆盖 afterOk 时序", async () => {
    const gl = getGlobalStatus();
    gl.setData({ loading: true, appName: "KeepApp" });
    const session = useSessionStore();
    session.data.ticket = undefined;
    h.walnutMock.signInToDomain.mockResolvedValueOnce({
      ok: true,
      data: {
        ticket: "t1",
        me: { loginName: "bob", login: 1 },
        expi: 2,
        envs: {},
      },
    });
    let observedInAfterOk = "";
    let observedTicketInAfterOk: string | undefined;
    const ret = await session.signIn(
      { username: "bob", password: "p" },
      async () => {
        observedInAfterOk = String(gl.Data.value.processing);
        observedTicketInAfterOk = session.data.ticket;
      }
    );
    expect(ret).toBeUndefined();
    expect(observedInAfterOk).toBe("正在执行登录");
    expect(observedTicketInAfterOk).toBe("t1");
    expect(gl.Data.value.loading).toBe(true);
    expect(gl.Data.value.appName).toBe("KeepApp");
    expect(gl.Data.value.processing).toBe(false);
    expect(session.data.ticket).toBe("t1");
    expect(session.data.errCode).toBeUndefined();
  });

  it("reload 失败完整 resetSession 且不 autoReset 其他全局字段", async () => {
    const gl = getGlobalStatus();
    gl.setData({ loading: true, saving: true, appName: "KeepApp" });
    const session = useSessionStore();
    session.data.ticket = "old";
    session.data.loginName = "old";
    h.walnutMock.fetchMySession.mockResolvedValueOnce({ ok: false });
    const afterOk = vi.fn(async () => {});
    await session.reload(afterOk);
    expect(afterOk).not.toHaveBeenCalled();
    expect(session.data.ticket).toBeUndefined();
    expect(session.data.loginName).toBeUndefined();
    expect(h.walnutMock.saveTicketToLocal).toHaveBeenCalledWith(undefined);
    expect(gl.Data.value.loading).toBe(true);
    expect(gl.Data.value.saving).toBe(true);
    expect(gl.Data.value.appName).toBe("KeepApp");
    expect(gl.Data.value.appLoading).toBe(false);
  });
});
