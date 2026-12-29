import { spawnSync } from "node:child_process";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const testDir = path.dirname(fileURLToPath(import.meta.url));
const checkerPath = path.resolve(testDir, "..", "..", "..", "scripts", "check-docs.mjs");
const repoRoot = path.resolve(testDir, "..", "..", "..");

// 所有临时 fixture 只用纯文件与普通目录合成，绝不复制 node_modules 或创建链接。
const tempWorkspaces: string[] = [];

afterEach(() => {
  for (const dir of tempWorkspaces.splice(0)) {
    if (!existsSafe(dir)) continue;
    const st = lstatSync(dir);
    if (st.isSymbolicLink() || !st.isDirectory()) continue;
    rmSync(dir, { recursive: true, force: true });
  }
});

function existsSafe(p: string): boolean {
  try {
    lstatSync(p);
    return true;
  } catch {
    return false;
  }
}

type RunResult = { status: number | null; out: string; err: string; error?: Error };

function runChecker(root: string, extraArgs: string[] = []): RunResult {
  const env = { ...process.env };
  delete env.TIJS_ROOT;
  const r = spawnSync(process.execPath, [checkerPath, "--root", root, ...extraArgs], {
    encoding: "utf-8",
    env,
    timeout: 30_000,
    maxBuffer: 16 * 1024 * 1024,
  });
  return {
    status: r.status,
    out: r.stdout || "",
    err: r.stderr || "",
    error: r.error,
  };
}

function expectFail(r: RunResult, needle: string, extraNeedle?: string) {
  expect(r.error, `checker spawn error: ${String(r.error)}`).toBeUndefined();
  expect(r.status, `期望非 0 退出码。\nstdout:\n${r.out}\nstderr:\n${r.err}`).not.toBe(0);
  expect(r.err).toContain(needle);
  if (extraNeedle !== undefined) expect(r.err).toContain(extraNeedle);
}

type Fixture = { wsDir: string; root: string; tijsDir: string };

function makeFixture(): Fixture {
  const wsDir = mkdtempSync(path.join(os.tmpdir(), "w-gov-docs-fx-"));
  tempWorkspaces.push(wsDir);
  const root = path.join(wsDir, "ti-walnut");
  const tijsDir = path.join(wsDir, "tijs");

  const wRepo = (rel: string, content: string) => {
    const abs = path.join(root, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, content, "utf-8");
  };
  const wWs = (rel: string, content: string) => {
    const abs = path.join(wsDir, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, content, "utf-8");
  };

  const docs = [
    { key: "WnAlpha", group: "action", dir: "src/lib/action/alpha/", file: "action/alpha/wn-alpha-index.ts", docRel: "30.components/action/wn-alpha.md", race: "TILE", kws: ["WnAlpha", "alpha", "示例组件", "测试甲", "demo", "one"] },
    { key: "WnBeta", group: "action", dir: "src/lib/action/beta/", file: "action/beta/wn-beta-index.ts", docRel: "30.components/action/wn-beta.md", race: "TILE", kws: ["WnBeta", "beta", "示例组件", "测试乙", "demo", "two"] },
    { key: "WnGamma", group: "view", dir: "src/lib/view/gamma/", file: "view/gamma/wn-gamma-index.ts", docRel: "30.components/view/wn-gamma.md", race: "VIEW", kws: ["WnGamma", "gamma", "示例组件", "测试丙", "demo", "three"] },
  ];

  wRepo(
    "src/lib/index.ts",
    [
      'import { tiPutComponents } from "@site0/tijs";',
      'import _com_set_action from "./action/";',
      'import _com_set_view from "./view/";',
      "tiPutComponents(_com_set_action);",
      "tiPutComponents(_com_set_view);",
      "// 兼容别名对象不参与规范组件计数",
      "tiPutComponents({ WnAlias: {} });",
      "",
    ].join("\n")
  );
  wRepo(
    "src/lib/action/index.ts",
    [
      'import { TiComSet } from "@site0/tijs";',
      'import { WnAlphaInfo } from "./alpha/wn-alpha-index";',
      'import { WnBetaInfo } from "./beta/wn-beta-index";',
      "export default {",
      "  // 注释不应干扰解析",
      "  WnAlpha: WnAlphaInfo,",
      "  WnBeta: WnBetaInfo,",
      "} as TiComSet;",
      "",
    ].join("\n")
  );
  wRepo(
    "src/lib/view/index.ts",
    [
      'import { TiComSet } from "@site0/tijs";',
      'import { WnGammaInfo } from "./gamma/wn-gamma-index";',
      "export default {",
      "  WnGamma: WnGammaInfo,",
      "} as TiComSet;",
      "",
    ].join("\n")
  );

  for (const d of docs) {
    wRepo(
      `src/lib/${d.file}`,
      [
        `const COM_TYPE = "${d.key}";`,
        `const ${d.key}Info = {`,
        "  name: COM_TYPE,",
        `  race: "${d.race}",`,
        `  install: (app: any) => { app.component(COM_TYPE, ${d.key}); },`,
        "};",
        `const ${d.key} = {};`,
        `export { ${d.key}, ${d.key}Info };`,
        "",
      ].join("\n")
    );
    const crossLine =
      d.key === "WnAlpha"
        ? "通用机制见 `tijs/doc/reference/10.concepts/01-component-model.md`。\n"
        : "";
    wRepo(
      `doc/reference/${d.docRel}`,
      [
        "---",
        `title: ${d.key} 示例`,
        `keywords: [${d.kws.join(", ")}]`,
        "status: draft",
        "---",
        "",
        `# ${d.key} 示例`,
        "",
        `${d.key} 是测试夹具组件。`,
        crossLine,
      ].join("\n")
    );
  }

  const compLinks = docs.map((d) => `- [${d.key}](${d.docRel.replace("30.components/", "")})：示例组件。`).join("\n");
  wRepo(
    "doc/reference/30.components/README.md",
    [
      "---",
      "title: 组件总目录",
      "keywords: [组件, components, demo, 测试, 组件目录, 3]",
      "status: done",
      "---",
      "",
      "# 组件总目录",
      "",
      "本页是默认注册组件的唯一全量清单，共 **3 个**（2 组默认 TiComSet：action 2、view 1）。",
      "",
      compLinks,
      "",
    ].join("\n")
  );

  const cleanCompIndexLines = docs.map(
    (d) => `- [${d.key}](${d.docRel})：示例组件；关键词：${d.kws.join(", ")}`
  );
  wRepo(
    "doc/reference/INDEX.md",
    [
      "---",
      "title: 索引",
      "keywords: [INDEX, 索引, demo, 目录, 测试]",
      "status: done",
      "---",
      "",
      "# 索引",
      "",
      "- [组件总目录](30.components/README.md)：当前 3 个默认注册组件的唯一全量清单。",
      "- [参考手册](README.md)：入口。",
      ...cleanCompIndexLines,
      "",
    ].join("\n")
  );
  wRepo(
    "doc/reference/SOURCEMAP.md",
    [
      "---",
      "title: 对照",
      "keywords: [SOURCEMAP, 对照, demo, 路径, 测试]",
      "status: done",
      "---",
      "",
      "# 对照",
      "",
      "| 源码路径 | 文档 |",
      "| --- | --- |",
      ...docs.map((d) => `| \`${d.dir}\` | [${d.key}](${d.docRel}) |`),
      "",
    ].join("\n")
  );
  wRepo(
    "doc/reference/README.md",
    [
      "---",
      "title: 参考手册",
      "keywords: [参考手册, reference, demo, 测试, 导航]",
      "status: done",
      "---",
      "",
      "# 参考手册",
      "",
      "| 组件 | 当前 3 个注册组件的分类手册 | [组件](30.components/README.md) |",
      "",
    ].join("\n")
  );
  wRepo(
    "README.md",
    "# Fixture\n\n- **components**：示例库等 3 个注册组件。\n"
  );

  wWs("tijs/package.json", '{"name":"@site0/tijs"}\n');
  wWs("tijs/doc/reference/10.concepts/01-component-model.md", "# TiJS 组件模型\n");

  return { wsDir, root, tijsDir };
}

function replaceOnce(root: string, rel: string, before: string, after: string) {
  const p = path.join(root, rel);
  const text = readFileSync(p, "utf-8");
  expect(text.split(before).length - 1, `${rel} 应唯一匹配 ${before}`).toBe(1);
  writeFileSync(p, text.replace(before, after), "utf-8");
}

describe("scripts/check-docs.mjs 反向扫描、跨库路径与故障注入自测", () => {
  it("正例：最小 fixture 通过（相邻 tijs 自动定位、别名不计数、跨库目标存在）", () => {
    const fx = makeFixture();
    const r = runChecker(fx.root);
    expect(r.error).toBeUndefined();
    expect(r.status, `stderr:\n${r.err}`).toBe(0);
    expect(r.out).toContain("组件反向核对通过：2 组 3 个（action 2、view 1）");
    expect(r.out).toContain("文档检查通过：7 篇");
  });

  it("故障注入：删掉一篇已注册组件的文档文件", () => {
    const fx = makeFixture();
    unlinkSync(path.join(fx.root, "doc/reference/30.components/action/wn-beta.md"));
    expectFail(runChecker(fx.root), "WnBeta: 组件文档不存在", "wn-beta.md");
  });

  it("故障注入：30.components/README.md 漏链某组件", () => {
    const fx = makeFixture();
    replaceOnce(fx.root, "doc/reference/30.components/README.md", "- [WnGamma](view/wn-gamma.md)：示例组件。\n", "");
    expectFail(runChecker(fx.root), "WnGamma: 组件文档未在 30.components/README.md 列出", "wn-gamma.md");
  });

  it("故障注入：INDEX.md 漏登记某组件", () => {
    const fx = makeFixture();
    const p = path.join(fx.root, "doc/reference/INDEX.md");
    const lines = readFileSync(p, "utf-8").split("\n").filter((l) => !l.includes("](30.components/action/wn-beta.md)"));
    writeFileSync(p, lines.join("\n"), "utf-8");
    expectFail(runChecker(fx.root), "WnBeta: 组件文档未收录到 INDEX.md", "wn-beta.md");
  });

  it("故障注入：SOURCEMAP.md 漏映射某组件源码目录", () => {
    const fx = makeFixture();
    const p = path.join(fx.root, "doc/reference/SOURCEMAP.md");
    const lines = readFileSync(p, "utf-8").split("\n").filter((l) => !l.includes("`src/lib/action/beta/`"));
    writeFileSync(p, lines.join("\n"), "utf-8");
    expectFail(runChecker(fx.root), "WnBeta: SOURCEMAP.md 未找到唯一组件目录映射", "src/lib/action/beta/");
  });

  it("故障注入：新增未被默认注册映射的幽灵组件页（即使已进 INDEX）", () => {
    const fx = makeFixture();
    writeFileSync(
      path.join(fx.root, "doc/reference/30.components/view/wn-ghost.md"),
      "---\ntitle: WnGhost\nkeywords: [WnGhost, ghost, 幽灵, 测试, demo]\nstatus: draft\n---\n\n# WnGhost\n\nWnGhost\n",
      "utf-8"
    );
    const ip = path.join(fx.root, "doc/reference/INDEX.md");
    writeFileSync(
      ip,
      readFileSync(ip, "utf-8") + "- [WnGhost](30.components/view/wn-ghost.md)：幽灵；关键词：WnGhost, ghost, 幽灵, 测试, demo\n",
      "utf-8"
    );
    expectFail(runChecker(fx.root), "wn-ghost.md", "疑似幽灵页");
  });

  it("故障注入：组件 README 组件总数与源码不符", () => {
    const fx = makeFixture();
    replaceOnce(fx.root, "doc/reference/30.components/README.md", "共 **3 个**", "共 **4 个**");
    expectFail(runChecker(fx.root), "组件总数不符", "文档写 4");
  });

  it("故障注入：组件 README 分组计数与源码不符", () => {
    const fx = makeFixture();
    replaceOnce(fx.root, "doc/reference/30.components/README.md", "action 2、view 1", "action 1、view 2");
    expectFail(runChecker(fx.root), "分组 action 数量不符", "源码默认 TiComSet 为 2");
  });

  it("故障注入：INDEX.md 的 keywords 未照抄 front-matter", () => {
    const fx = makeFixture();
    replaceOnce(fx.root, "doc/reference/INDEX.md", "关键词：WnGamma, gamma", "关键词：WnGamma, wrong-kw");
    expectFail(runChecker(fx.root), "keywords 与 front-matter 不一致", "wn-gamma.md");
  });

  it("故障注入：跨库路径写成 Markdown 链接（即使相对目标存在）", () => {
    const fx = makeFixture();
    const p = path.join(fx.root, "doc/reference/30.components/view/wn-gamma.md");
    writeFileSync(
      p,
      readFileSync(p, "utf-8") + "\n错误写法：[组件模型](../../../../tijs/doc/reference/10.concepts/01-component-model.md)\n",
      "utf-8"
    );
    expectFail(runChecker(fx.root), "不得写成 Markdown 链接", "tijs/doc/reference");
  });

  it("故障注入：跨库纯文本路径带 ./ 或 ../ 前缀", () => {
    const fx = makeFixture();
    const p = path.join(fx.root, "doc/reference/30.components/view/wn-gamma.md");
    writeFileSync(
      p,
      readFileSync(p, "utf-8") + "\n错误写法一：`./tijs/doc/reference/10.concepts/01-component-model.md`\n错误写法二：`../tijs/doc/reference/10.concepts/01-component-model.md`\n",
      "utf-8"
    );
    const r = runChecker(fx.root);
    expectFail(r, "跨库路径格式错误", "./tijs/doc/reference");
    expect(r.err).toContain("../tijs/doc/reference");
  });

  it("故障注入：跨库路径格式正确但 TiJS 目标文件不存在", () => {
    const fx = makeFixture();
    const p = path.join(fx.root, "doc/reference/30.components/view/wn-gamma.md");
    writeFileSync(p, readFileSync(p, "utf-8") + "\n`tijs/doc/reference/10.concepts/no-such-doc.md`\n", "utf-8");
    expectFail(runChecker(fx.root), "跨库路径目标不存在", "no-such-doc.md");
  });

  it("显式指定不可用 --tijs-root 时必须报错而非静默跳过", () => {
    const fx = makeFixture();
    const bad = path.join(fx.wsDir, "not-tijs");
    expectFail(runChecker(fx.root, ["--tijs-root", bad]), "指定的 TiJS 文档根不可用", bad);
  });

  it("--skip-cross-lib-exists 仅跳过存在性且明示，格式违规仍失败", () => {
    const fx = makeFixture();
    const p = path.join(fx.root, "doc/reference/30.components/view/wn-gamma.md");
    writeFileSync(p, readFileSync(p, "utf-8") + "\n`tijs/doc/reference/10.concepts/no-such-doc.md`\n", "utf-8");
    const ok = runChecker(fx.root, ["--skip-cross-lib-exists"]);
    expect(ok.status, ok.err).toBe(0);
    expect(ok.out).toContain("已显式传 --skip-cross-lib-exists");

    writeFileSync(p, readFileSync(p, "utf-8") + "\n`./tijs/doc/reference/10.concepts/a.md`\n", "utf-8");
    expectFail(runChecker(fx.root, ["--skip-cross-lib-exists"]), "跨库路径格式错误");
  });

  it("真实仓库正例：当前仓库 scripts/check-docs.mjs 对 6 组 28 个通过", () => {
    const r = runChecker(repoRoot);
    expect(r.status, `stdout:\n${r.out}\nstderr:\n${r.err}`).toBe(0);
    expect(r.out).toContain("组件反向核对通过：6 组 28 个");
    expect(r.out).toContain("文档检查通过：");
  });
});
