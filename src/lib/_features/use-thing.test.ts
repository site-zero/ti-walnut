import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ exec: vi.fn() }));

vi.mock("@site0/ti-walnut", () => ({ Walnut: { exec: h.exec } }));

import { useThing } from "./use-thing";

describe("useThing legacy 契约", () => {
  beforeEach(() => {
    h.exec.mockReset();
  });

  it("get 对 null 转 undefined 并拼接精确命令（去单引号）", async () => {
    h.exec.mockResolvedValueOnce(null);
    const res = await useThing("ts'1").get("a'b");
    expect(res).toBeUndefined();
    expect(h.exec.mock.calls[0][0]).toBe("thing ts1 get 'ab'  -cqn");
    expect(h.exec.mock.calls[0][1]).toEqual({ as: "json" });
  });

  it("get 对 undefined 转 undefined", async () => {
    h.exec.mockResolvedValueOnce(undefined);
    await expect(useThing("ts1").get("x")).resolves.toBeUndefined();
  });

  it("get 对空数组 [] 原样返回而不转 undefined", async () => {
    const empty: any[] = [];
    h.exec.mockResolvedValueOnce(empty);
    const r = await useThing("ts1").get("x");
    expect(r).toBe(empty);
    expect(Array.isArray(r)).toBe(true);
  });

  it("get 对正常对象原样透传", async () => {
    const obj = { id: "r1", title: "x" };
    h.exec.mockResolvedValueOnce(obj);
    expect(await useThing("ts1").get("x")).toBe(obj);
  });

  it("get 不吞 Walnut.exec 的 reject", async () => {
    const err = new Error("boom");
    h.exec.mockRejectedValueOnce(err);
    await expect(useThing("ts1").get("x")).rejects.toBe(err);
  });

  it("create 剔除 pid 与内置字段并处理空返回", async () => {
    h.exec.mockResolvedValueOnce({ id: "new" });
    h.exec.mockResolvedValueOnce(null);
    const things = useThing("ts1");
    const first = await things.create({
      id: "bad",
      pid: "p1",
      title: "N",
      race: "FILE",
      sha1: "s",
    } as any);
    expect(first).toEqual({ id: "new" });
    expect(h.exec.mock.calls[0][0]).toBe("thing ts1 create -fields -cqn");
    expect(h.exec.mock.calls[0][1].as).toBe("json");
    expect(JSON.parse(h.exec.mock.calls[0][1].input)).toEqual({ title: "N" });
    await expect(things.create({ title: "N2" })).resolves.toBeUndefined();
  });

  it("update 参数清洗与三类非对象返回边界", async () => {
    const things = useThing("ts1");
    await expect(things.update({ title: "x" })).rejects.toBe(
      "update thing need 'id' in meta!"
    );

    h.exec.mockResolvedValueOnce('{"id":"ab","title":"N"}');
    const ok = await things.update({ id: "a'b", title: "N", len: 5 });
    expect(ok).toEqual({ id: "ab", title: "N" });
    expect(h.exec.mock.calls[0][0]).toBe("thing ts1 update 'ab' -fields -cqn");
    expect(h.exec.mock.calls[0][1]).toEqual({
      as: "text",
      input: '{"title":"N"}',
    });

    h.exec.mockResolvedValueOnce("ok");
    h.exec.mockResolvedValueOnce(' { "id": "ab" } ');
    await expect(things.update({ id: "ab", title: "N" })).resolves.toBeUndefined();
    await expect(things.update({ id: "ab", title: "N" })).resolves.toBeUndefined();

    h.exec.mockResolvedValueOnce(undefined);
    h.exec.mockResolvedValueOnce(null);
    await expect(things.update({ id: "ab", title: "N" })).rejects.toBeInstanceOf(
      TypeError
    );
    await expect(things.update({ id: "ab", title: "N" })).rejects.toBeInstanceOf(
      TypeError
    );

    h.exec.mockResolvedValueOnce('{"title":"N",}');
    await expect(things.update({ id: "ab", title: "N" })).rejects.toBeInstanceOf(
      SyntaxError
    );
  });
});
