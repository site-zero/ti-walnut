import { beforeEach, describe, expect, it, vi } from "vitest";

const { execMock } = vi.hoisted(() => ({
  execMock: vi.fn(),
}));

vi.mock("@site0/ti-walnut", () => ({
  Walnut: { exec: execMock },
  getQueryLimit: () => ({}),
}));

vi.mock("@site0/tijs", () => ({
  AlertError: vi.fn(),
}));

import { useSqlx } from "./use-sqlx";

describe("useSqlx.exec", () => {
  beforeEach(() => {
    execMock.mockReset();
  });

  it("uses as=json and passes a named Error through", async () => {
    const err: any = new Error("dvcheck failed");
    err.name = "e.cmd.sqlx_dvcheck.fail";
    execMock.mockRejectedValueOnce(err);

    const sqlx = useSqlx("__test_exec_json_error__");
    await expect(
      sqlx.exec({ sql: "consol.dvcheck", vars: { id: "x" } })
    ).rejects.toBe(err);

    expect(execMock).toHaveBeenCalledTimes(1);
    expect(execMock.mock.calls[0][1]).toMatchObject({ as: "json" });
  });

  it("returns a parsed object result", async () => {
    const result = { updateCount: 1 };
    execMock.mockResolvedValueOnce(result);

    const sqlx = useSqlx("__test_exec_json_result__");
    await expect(
      sqlx.exec({ sql: "consol.dvcheck", vars: { id: "x" } })
    ).resolves.toEqual(result);
  });
});
