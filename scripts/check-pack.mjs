import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import zlib from "node:zlib";

const require = createRequire(import.meta.url);
const ts = require("typescript");

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const norm = (p) => path.resolve(p).split(path.sep).join("/");

const BASELINE_EXPORTS_330 = ["AjaxResult", "AuthStoreApi", "AuthStoreOptions", "DataStoreActionStatus", "DataStoreLoadStatus", "DisplayFootPart", "DisplayFootPartItem", "DomainConfig", "EntityIdApi", "EntityIdOptions", "FootPart", "FootPartItem", "FootPartItemType", "FootPartType", "GalleryItem", "GalleryMode", "GallerySelectEmitInfo", "GetUrlForObjContentOptions", "GlobalStatus", "GlobalStatusApi", "GuiViewLayout", "GuiViewLayoutMode", "GuiViewMeasureApi", "JoinChange", "JoinSqlChangesSetup", "KeepTarget", "ListStoreConflicts", "LoadLazyContext", "LocalListEdit", "LocalListEditSetup", "LocalListMakeChangeOptions", "LocalListMakeDiffOptions", "LocalListUpdateItemOptions", "LocalMetaEdit", "LocalMetaEditSetup", "LocalMetaMakeChangeOptions", "LocalMetaMakeDiffOptions", "MakeMetaChangeOptions", "MakeMetaChangeParams", "MetaStoreConflicts", "ObjContentDiff", "ObjContentStoreFeature", "ObjDropToUploadApi", "ObjDropToUploadOptions", "ObjEditActions", "ObjEditFeatures", "ObjEditState", "ObjUploadItem", "OpenCmdRunnerOptions", "PatchMeta", "QueryFilter", "QuerySorter", "RdsBrowserActionHandleMark", "RdsBrowserApi", "RdsBrowserEmitter", "RdsBrowserExposeApi", "RdsBrowserMsgKey", "RdsBrowserProps", "RdsCreateNewItemContext", "RdsFixedMatch", "RdsListStoreApi", "RdsListStoreOptions", "RdsMetaStoreApi", "RdsMetaStoreOptions", "RdsQueryPrefixAppender", "RdsSimpleStoreApi", "RdsStoreDefination", "RedQueryPrefixSetup", "RefreshOptions", "ServerConfig", "SessionStore", "SideBarReloadOption", "SignInForm", "SqlDataVersionCheck", "SqlExecAction", "SqlExecFetchBack", "SqlExecOptions", "SqlExecPreError", "SqlExecResult", "SqlExecSetVar", "SqlLimit", "SqlMakeChangeResult", "SqlPager", "SqlPagerInput", "SqlQuery", "SqlResult", "SqlXApi", "StdListStoreApi", "StdListStoreOptions", "StdMetaStoreApi", "StdMetaStoreOptions", "ThingFeature", "UserInfo", "UserSession", "UserSessionApi", "UserSidebar", "Walnut", "WalnutServer", "WnApplication", "WnAssociation", "WnAssociationInput", "WnCmdRunner", "WnCmdRunnerEmitter", "WnCmdRunnerInfo", "WnCmdRunnerProps", "WnConflictView", "WnConflictViewInfo", "WnConflictViewProps", "WnDictSetup", "WnExecOptions", "WnFetchObjOptions", "WnGUIThemeOptions", "WnGenIdOptions", "WnGenIdsApi", "WnGetObjSetup", "WnHubAvatar", "WnHubAvatarInfo", "WnHubAvatarProps", "WnHubFoot", "WnHubFootEmitter", "WnHubFootInfo", "WnHubFootProps", "WnHubSession", "WnHubSessionEmitter", "WnHubSessionInfo", "WnHubSessionProps", "WnHubSideNav", "WnHubSideNavInfo", "WnHubSideNavProps", "WnHubSky", "WnHubSkyInfo", "WnHubSkyProps", "WnLazyProxy", "WnLazyProxyInfo", "WnLazyProxyProps", "WnLoadContentOptions", "WnLoadOptions", "WnLoginSetup", "WnMetaSaving", "WnObj", "WnObjBrowser", "WnObjBrowserEmitter", "WnObjBrowserInfo", "WnObjBrowserLoadMode", "WnObjBrowserProps", "WnObjBrowserSkyBar", "WnObjBrowserSkyBarEmitter", "WnObjBrowserSkyBarInfo", "WnObjBrowserSkyBarProps", "WnObjContentFinger", "WnObjCrumb", "WnObjCrumbEmitter", "WnObjCrumbInfo", "WnObjCrumbItem", "WnObjCrumbProps", "WnObjFeature", "WnObjGallery", "WnObjGalleryEmitter", "WnObjGalleryInfo", "WnObjGalleryProps", "WnObjId", "WnObjInfo", "WnObjInput", "WnObjInputType", "WnObjList", "WnObjListInfo", "WnObjListProps", "WnObjMeta", "WnObjMetaInfo", "WnObjMetaProps", "WnObjMultiUploadTiles", "WnObjMultiUploadTilesEmitter", "WnObjMultiUploadTilesInfo", "WnObjMultiUploadTilesProps", "WnObjPreivewInfo", "WnObjPreview", "WnObjPreviewInfo", "WnObjPreviewProps", "WnObjQueryOptions", "WnObjTable", "WnObjTableEmitter", "WnObjTableInfo", "WnObjTableProps", "WnObjThumb", "WnObjThumbInfo", "WnObjThumbProps", "WnObjTitle", "WnObjTitleEmitter", "WnObjTitleInfo", "WnObjTitleProps", "WnObjUploadBar", "WnObjUploadBarInfo", "WnObjUploadBarProps", "WnObjUploadSetup", "WnObjUploadTile", "WnObjUploadTileInfo", "WnObjUploadTileProps", "WnObjUploaderEmitter", "WnObjUploaderProps", "WnObjViewer", "WnObjViewerBlockRouter", "WnObjViewerEmitEventHandler", "WnObjViewerEmitEventName", "WnObjViewerEmitter", "WnObjViewerHandlerPayload", "WnObjViewerInfo", "WnObjViewerPartialChange", "WnObjViewerProps", "WnObjWall", "WnObjWallEmitter", "WnObjWallInfo", "WnObjWallItem", "WnObjWallProps", "WnObjWallSelectEmitInfo", "WnRace", "WnRdsBrowser", "WnRdsBrowserInfo", "WnRole", "WnSetupTheme", "WnSetupThemeEmitter", "WnSetupThemeInfo", "WnSetupThemeProps", "WnSignIn", "WnSignInAuthWay", "WnSignInInfo", "WnSignInMode", "WnSignInOTP", "WnSignInOTPApi", "WnSignInOTPEmitter", "WnSignInOTPInfo", "WnSignInOTPProps", "WnSlider", "WnSliderEditor", "WnSliderEditorInfo", "WnSliderEditorProps", "WnSliderEmitter", "WnSliderMedia", "WnUploadFileNameRender", "WnUploadFileOptions", "WnUploadFileProgress", "WnUploadMode", "WnUploadNameContext", "WnUploadNameOptions", "WnUploaderChooseFilePayload", "WnUserRace", "_auth_inner_api", "any_to_user_role_mapping", "append_current_user_role_mappings_as", "assertWnUserRace", "clear_current_user_role_mappings", "compactSqlChanges", "defineRdsSimpleStore", "defineSqlx", "dftGetErrMessageForInsertOrUpdate", "do_change_password", "genWnPath", "gen_user_role_mapping", "gen_wn_obj_title_tip_html", "getAvailableThemes", "getGlobalStatus", "getObjCodeType", "getObjContentFinger", "getObjDownloadName", "getObjPreviewInfo", "getQueryLimit", "getSqlStr", "getWnObjIcon", "get_domain_role", "get_domain_role_value", "get_user_role_grps", "get_user_roles", "installWalnutI18n", "isAjaxResult", "isGalleryMode", "isObjContentEditable", "isSqlExecFetchBack", "isSqlExecSetVar", "isWnObj", "isWnObjViewerEmitEventName", "isWnObjViewerPartialChange", "isWnRole", "isWnUserRace", "joinSqlChanges", "joinSqlChangesAndErrors", "loadTextPreviewContent", "normalizeFullPath", "openCmdRunner", "parseObjId", "patchMetaBy", "safeCmdArg", "safeObjForCmdArg", "setTicketToLocalStore", "sign_in_by_another_user", "toGalleryMode", "toWnObj", "toWnObjs", "toWnRole", "toWnRoles", "toWnUserRace", "to_user_role_grps", "tryAlertJoinChangeError", "unwrapObjPath", "updatePager", "updatePagerTotal", "useAuthResetPasswd", "useAuthStore", "useEntityIdStore", "useGlobalStatus", "useGuiViewMeasure", "useLocalListEdit", "useLocalMetaEdit", "useMakeMetaChange", "useObjContentStore", "useObjDropToUpload", "useRdsListStore", "useRdsMetaStore", "useRdsSimpleStore", "useSessionStore", "useSidebar", "useSqlx", "useStdListStore", "useStdMetaStore", "useThing", "useUploadName", "useWnGUITheme", "useWnGenIds", "useWnObj", "useWnObjUploader", "userObjEdit", "version"];
const EXPECTED_DEPENDENCIES = {"@types/crypto-js": "^4.1.2", "@types/lodash": "^4.17.18", "@types/node": "^22.7.9", "@types/sprintf-js": "^1.1.3", "diff": "^7.0.0", "highlight.js": "^11.11.1", "js-yaml": "^4.1.0", "json5": "^2.2.3", "lodash": "^4.17.21", "markdown-it": "^14.1.0", "markdown-it-front-matter": "^0.2.4", "sprintf-js": "^1.1.3", "vue": "3.5.21", "vue-router": "^4.5.1"};

const TRANSIENT_CODES = new Set(["ENOENT", "EPERM", "EACCES", "EBUSY", "ENOTEMPTY", "EEXIST", "EISDIR"]);
const sleepArray = new Int32Array(new SharedArrayBuffer(4));

function sleepSync(ms) {
  Atomics.wait(sleepArray, 0, 0, ms);
}

function isTransient(err) {
  return Boolean(err && TRANSIENT_CODES.has(err.code));
}

function lstatOrNull(target) {
  try {
    return fs.lstatSync(target);
  } catch (err) {
    if (err && err.code === "ENOENT") return null;
    throw err;
  }
}

function removeDirSafe(target) {
  const input = path.resolve(target);
  if (input === path.parse(input).root) {
    throw new Error(`拒绝删除文件系统根目录: ${input}`);
  }

  for (let attempt = 0; attempt < 10; attempt++) {
    let st;
    try {
      st = fs.lstatSync(input);
    } catch (err) {
      if (err && err.code === "ENOENT") return;
      if (!isTransient(err) || attempt === 9) throw err;
      sleepSync(10 * (attempt + 1));
      continue;
    }

    if (st.isSymbolicLink()) {
      try {
        fs.unlinkSync(input);
        return;
      } catch (err) {
        if (err && err.code === "ENOENT") return;
        if (err && (err.code === "EISDIR" || err.code === "EPERM")) {
          const check = lstatOrNull(input);
          if (!check) return;
          if (check.isSymbolicLink()) {
            try {
              fs.rmdirSync(input);
              return;
            } catch (err2) {
              if (err2 && err2.code === "ENOENT") return;
            }
          }
        }
        if (!isTransient(err) || attempt === 9) throw err;
        sleepSync(10 * (attempt + 1));
        continue;
      }
    }

    if (!st.isDirectory()) {
      try {
        fs.unlinkSync(input);
        return;
      } catch (err) {
        if (err && err.code === "ENOENT") return;
        if (!isTransient(err) || attempt === 9) throw err;
        sleepSync(10 * (attempt + 1));
        continue;
      }
    }

    try {
      for (const name of fs.readdirSync(input)) {
        removeDirSafe(path.join(input, name));
      }
    } catch (err) {
      if (err && err.code === "ENOENT") continue;
      if (!isTransient(err) || attempt === 9) throw err;
      sleepSync(10 * (attempt + 1));
      continue;
    }

    const after = lstatOrNull(input);
    if (!after) return;
    if (after.isSymbolicLink() || !after.isDirectory()) {
      continue;
    }

    try {
      fs.rmdirSync(input);
      return;
    } catch (err) {
      if (err && err.code === "ENOENT") continue;
      if (!isTransient(err) || attempt === 9) throw err;
      sleepSync(10 * (attempt + 1));
    }
  }
}

function assertSafeRepoTarget(rootDir, relTarget) {
  if (typeof relTarget !== "string" || relTarget.trim() === "") {
    throw new Error("安全目标守卫需要非空相对路径参数");
  }
  if (path.isAbsolute(relTarget)) {
    throw new Error(`安全目标守卫拒绝绝对路径: ${relTarget}`);
  }
  const rootAbs = path.resolve(rootDir);
  const targetAbs = path.resolve(rootAbs, relTarget);
  const rel = path.relative(rootAbs, targetAbs);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`安全目标守卫要求目标在仓库内且非仓库根本身: ${relTarget}`);
  }
  const segments = rel.split(path.sep);
  if (segments.some((s) => s.toLowerCase() === "node_modules")) {
    throw new Error(`安全目标守卫禁止针对 node_modules 路径: ${relTarget}`);
  }

  let cur = rootAbs;
  for (const seg of segments.slice(0, -1)) {
    cur = path.join(cur, seg);
    const st = lstatOrNull(cur);
    if (!st) break;
    if (st.isSymbolicLink()) {
      throw new Error(`安全目标守卫发现父级目录是符号链接/junction，拒绝穿透: ${cur}`);
    }
  }
  return targetAbs;
}

function removeDirSafeVerified(target, maxPasses = 6) {
  const abs = path.resolve(target);
  for (let pass = 0; pass < maxPasses; pass++) {
    try {
      removeDirSafe(abs);
    } catch (err) {
      if (pass === maxPasses - 1) throw err;
    }
    const st = lstatOrNull(abs);
    if (!st) return;
    if (!st.isSymbolicLink() && st.isDirectory() && fs.readdirSync(abs).length === 0) {
      try {
        fs.rmdirSync(abs);
      } catch (err) {
        if (err && err.code === "ENOENT") return;
      }
      if (!lstatOrNull(abs)) return;
    }
    sleepSync(400);
  }
  const left = lstatOrNull(abs);
  if (left && !(left.isDirectory() && fs.readdirSync(abs).length === 0)) {
    throw new Error(`安全清理未能在有限轮次内删净: ${abs}`);
  }
}

function runPrecheck(root = repoRoot) {
  for (const name of ["types", "dist", ".tmp"]) {
    const targetAbs = assertSafeRepoTarget(root, name);
    const st = lstatOrNull(targetAbs);
    if (st && st.isSymbolicLink()) {
      throw new Error(`[precheck] 拒绝符号链接/junction: ${targetAbs}`);
    }
  }
  console.log("[precheck] OK");
}

function runCleanTypes(root = repoRoot) {
  const typesAbs = assertSafeRepoTarget(root, "types");
  removeDirSafe(typesAbs);
  console.log("[clean-types] OK");
}

function selfSourceCheck() {
  const selfPath = fileURLToPath(import.meta.url);
  const text = fs.readFileSync(selfPath, "utf8");
  assert.ok(!/r[m]Sync\s*\(/.test(text), "check-pack.mjs 禁止调用原生递归删除接口");
  assert.ok(!text.includes("rm" + " -rf"), "check-pack.mjs 禁止递归删除 shell 命令");
}

function resolveNpmCli() {
  const candidates = [
    process.env.npm_execpath,
    process.env.KIMI_DESKTOP_NPM_CLI,
    path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js"),
    path.join(path.dirname(process.execPath), "lib", "node_modules", "npm", "bin", "npm-cli.js"),
  ].filter(Boolean);
  for (const c of candidates) {
    if (String(c).endsWith(".js") && fs.existsSync(c)) return c;
  }
  throw new Error(`无法定位 npm-cli.js（已尝试: ${candidates.join(", ")}）`);
}

function makeChildEnv(scratchRoot) {
  const tmpDir = path.join(scratchRoot, "tmp");
  fs.mkdirSync(tmpDir, { recursive: true });
  const inherited = { ...process.env };
  // 父 npm 生命周期注入的 npm_* 会让嵌套 npm run 在 cmd 脚本链首步静默退出；清理后由子 npm 自行重建生命周期变量。
  for (const key of Object.keys(inherited)) {
    if (key.startsWith("npm_") || key === "npm_execpath") delete inherited[key];
  }
  return {
    ...inherited,
    ELECTRON_RUN_AS_NODE: "1",
    npm_config_audit: "false",
    npm_config_fund: "false",
    npm_config_update_notifier: "false",
    TEMP: tmpDir,
    TMP: tmpDir,
    ComSpec: process.env.ComSpec || "C:\\Windows\\System32\\cmd.exe",
    npm_config_script_shell: process.env.ComSpec || "C:\\Windows\\System32\\cmd.exe",
    PATH: process.env.PATH,
  };
}

function run(cmd, cmdArgs, cwd, label, env) {
  const res = spawnSync(cmd, cmdArgs, {
    cwd,
    encoding: "utf8",
    maxBuffer: 128 * 1024 * 1024,
    env: env || process.env,
  });
  const status = typeof res.status === "number" ? res.status : 1;
  const stdout = res.stdout || "";
  const stderr = res.stderr || "";
  console.log(`[cmd] ${label}: ${cmd} ${cmdArgs.map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(" ")}`);
  console.log(`[cmd] ${label}: exit=${status}`);
  if (status !== 0 || res.error) {
    console.error(`[cmd] ${label} 失败尾部输出:\n${stdout.slice(-5000)}\n${stderr.slice(-5000)}`);
    if (res.error) console.error(res.error);
  }
  return { status, stdout, stderr, error: res.error };
}

function mustPass(res, label) {
  assert.equal(res.status, 0, `${label} 失败（exit=${res.status}）`);
  return res;
}

function untarGz(tgzPath, destDir) {
  const destRoot = path.resolve(destDir);
  fs.mkdirSync(destRoot, { recursive: true });
  const buf = zlib.gunzipSync(fs.readFileSync(tgzPath));
  const files = new Set();
  let offset = 0;
  let paxPath = null;
  let longName = null;

  const readStr = (header, start, len) => {
    const slice = header.subarray(start, start + len);
    const end = slice.indexOf(0);
    return slice.subarray(0, end === -1 ? len : end).toString("utf8");
  };

  while (offset + 512 <= buf.length) {
    const header = buf.subarray(offset, offset + 512);
    if (header.every((b) => b === 0)) break;
    const size = parseInt(readStr(header, 124, 12).trim() || "0", 8);
    const typeFlag = String.fromCharCode(header[156]);
    const prefix = readStr(header, 345, 155);
    const rawName = (prefix ? `${prefix}/` : "") + readStr(header, 0, 100);
    const dataStart = offset + 512;
    const dataEnd = dataStart + size;
    const body = buf.subarray(dataStart, dataEnd);
    offset = dataStart + Math.ceil(size / 512) * 512;

    if (typeFlag === "x" || typeFlag === "g") {
      const text = body.toString("utf8");
      for (const line of text.split("\n")) {
        const idx = line.indexOf(" path=");
        if (typeFlag === "x" && idx >= 0) {
          paxPath = line.slice(idx + 6).replace(/\n$/, "");
        } else if (typeFlag === "x" && line.startsWith("path=")) {
          paxPath = line.slice(5).replace(/\n$/, "");
        }
      }
      if (typeFlag === "x" && !paxPath) {
        const m = text.match(/(?:^|\n)\d+ path=([^\n]+)\n/);
        if (m) paxPath = m[1];
      }
      continue;
    }
    if (typeFlag === "L") {
      longName = body.toString("utf8").replace(/\0+$/, "").replace(/\n$/, "");
      continue;
    }

    assert.ok(typeFlag !== "1" && typeFlag !== "2", `tarball 不允许包含链接条目: ${rawName} (type=${typeFlag})`);
    let entryName = paxPath || longName || rawName;
    paxPath = null;
    longName = null;
    const parts = entryName.split("/").filter((s) => s !== "" && s !== ".");
    if (parts[0] === "package") parts.shift();
    if (parts.length === 0) continue;
    const relOut = parts.join("/");
    assert.ok(!parts.includes(".."), `tar 路径包含 .. 越界: ${entryName}`);
    const outAbs = path.resolve(destRoot, relOut);
    const relToRoot = path.relative(destRoot, outAbs);
    assert.ok(relToRoot && !relToRoot.startsWith("..") && !path.isAbsolute(relToRoot), `tar 路径越界: ${entryName}`);

    if (typeFlag === "5" || entryName.endsWith("/")) {
      fs.mkdirSync(outAbs, { recursive: true });
    } else if (typeFlag === "0" || typeFlag === "\0" || typeFlag === "" || typeFlag === "7") {
      fs.mkdirSync(path.dirname(outAbs), { recursive: true });
      fs.writeFileSync(outAbs, body);
      files.add(relOut);
    } else {
      throw new Error(`不支持的 tar 条目类型 ${typeFlag}: ${entryName}`);
    }
  }
  return files;
}

function globToRegExp(pattern) {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`);
}

function collectExportsTargets(node, trail = []) {
  if (typeof node === "string") return [{ trail, target: node }];
  if (!node || typeof node !== "object") return [];
  return Object.entries(node).flatMap(([k, v]) => collectExportsTargets(v, [...trail, k]));
}

function stripDotSlash(p) {
  return p.replace(/^\.\//, "").replace(/\/+$/, "");
}

function assertUmdWrapper(umdText) {
  const head = umdText.slice(0, 1000);
  assert.ok(head.includes(".TiWalnut={}"), `UMD 包装器头未挂载到 window.TiWalnut: ${head.slice(0, 200)}`);
  assert.ok(!head.includes(".Ti={}"), "UMD 包装器头含 .Ti={}，会覆盖 TiJS 全局");
  assert.ok(umdText.includes("@site0/tijs"), "UMD 外部依赖说明符缺少 @site0/tijs");
  return true;
}

function assertExportsContract(pkg, P) {
  const has = (rel) => P.has(rel);
  assert.equal(pkg.main, "./dist/ti-walnut.umd.cjs", "main 字符串不符");
  assert.equal(pkg.module, "./dist/ti-walnut.js", "module 字符串不符");
  assert.equal(pkg.types, "./types/index.d.ts", "顶层 types 字段不符");
  assert.ok(has(stripDotSlash(pkg.main)) && !pkg.main.endsWith(".d.ts"), "main 目标缺失或是声明文件");
  assert.ok(has(stripDotSlash(pkg.module)) && !pkg.module.endsWith(".d.ts"), "module 目标缺失或是声明文件");
  assert.ok(has(stripDotSlash(pkg.types)), "types 目标不在包内");

  const rootExp = pkg.exports["."];
  assert.deepEqual(Object.keys(rootExp), ["types", "import", "require", "default"]);
  assert.equal(rootExp.import, "./dist/ti-walnut.es.js");
  assert.equal(rootExp.default, "./dist/ti-walnut.es.js");
  assert.equal(rootExp.require, pkg.main);
  assert.equal(rootExp.types, "./types/index.d.ts");
  assert.ok(rootExp.types.endsWith(".d.ts") && has(stripDotSlash(rootExp.types)));
  for (const cond of ["import", "require", "default"]) {
    const t = rootExp[cond];
    assert.ok(!t.endsWith(".d.ts") && has(stripDotSlash(t)), `exports['.'].${cond} 目标异常: ${t}`);
  }

  const wildcardStats = [];
  for (const { trail, target } of collectExportsTargets(pkg.exports)) {
    assert.ok(typeof target === "string" && target.startsWith("./"), `exports 目标须以 ./ 开头: ${trail.join(".")} -> ${target}`);
    assert.ok(!target.split("/").includes(".."), `exports 目标不得包含 ..: ${target}`);
    const clean = stripDotSlash(target);
    if (clean.includes("*")) {
      const re = globToRegExp(clean);
      const matches = [...P].filter((f) => re.test(f));
      assert.ok(matches.length > 0, `exports 通配目标 0 匹配: ${trail.join(".")} -> ${target}`);
      wildcardStats.push({ pattern: target, matches: matches.length });
    } else {
      assert.ok(has(clean), `exports 非通配目标不在包内: ${trail.join(".")} -> ${target}`);
    }
  }
  return wildcardStats;
}

function assertPackageExports(pkg, P, unpackedDir) {
  const wildcardStats = assertExportsContract(pkg, P);
  const required = [
    "types/index.d.ts",
    "types/_types/index.d.ts",
    "types/core/index.d.ts",
    "types/lib/index.d.ts",
    "types/lib/view/obj/obj-meta/WnObjMeta.vue.d.ts",
    "dist/ti-walnut.es.js",
    "dist/ti-walnut.js",
    "dist/ti-walnut.umd.js",
    "dist/ti-walnut.umd.cjs",
    "dist/style.css",
    "dist/runtime/index.es.js",
    "dist/meta/index.es.js",
    "types/runtime/index.d.ts",
    "types/meta/index.d.ts",
  ];
  for (const rel of required) {
    assert.ok(P.has(rel), `缺少必需文件: ${rel}`);
    const abs = path.join(unpackedDir, rel);
    assert.ok(fs.existsSync(abs) && fs.statSync(abs).size > 0, `必需文件不存在或为空: ${rel}`);
  }

  const styleCss = fs.readFileSync(path.join(unpackedDir, "dist/style.css"), "utf8");
  assert.ok(styleCss.includes(".wn-obj-table"), "dist/style.css 缺少 .wn-obj-table 组件样式");
  const metaJsText = fs.readFileSync(path.join(unpackedDir, "dist/meta/index.es.js"), "utf8");
  assert.ok(!metaJsText.includes(".vue"), "dist/meta/index.es.js 不应引用任何 .vue 组件模块");
  const umdJs = fs.readFileSync(path.join(unpackedDir, "dist/ti-walnut.umd.js"));
  const umdCjs = fs.readFileSync(path.join(unpackedDir, "dist/ti-walnut.umd.cjs"));
  assert.ok(Buffer.compare(umdJs, umdCjs) === 0, "ti-walnut.umd.cjs 与 ti-walnut.umd.js 字节不一致");
  const shimBuf = fs.readFileSync(path.join(unpackedDir, "dist/ti-walnut.js"));
  assert.ok(shimBuf.toString("utf8").includes("./ti-walnut.es.js"), "ti-walnut.js 转发壳未指向 ti-walnut.es.js");
  assert.ok(shimBuf.length < 200, `ti-walnut.js 转发壳体积异常: ${shimBuf.length}`);
  assertUmdWrapper(umdJs.toString("utf8"));

  for (const prefix of ["src/", "scripts/", "doc/", "memo/"]) {
    assert.equal([...P].filter((f) => f.startsWith(prefix)).length, 0, `包内禁止包含 ${prefix}`);
  }
  assert.equal([...P].filter((f) => f.endsWith(".tgz") || f.endsWith(".tsbuildinfo")).length, 0, "包内禁止 .tgz/.tsbuildinfo");
  assert.ok(!P.has("index.d.ts"), "根物理 index.d.ts 不应进入发布包");
  assert.equal([...P].filter((f) => f.startsWith("types/") && !f.endsWith(".d.ts")).length, 0, "types/ 下只能有 .d.ts");
  assert.equal([...P].filter((f) => f.startsWith("types/") && (/\.test\.d\.ts$/.test(f) || f.includes("__tests__/"))).length, 0, "types/ 不应包含测试声明");
  assert.equal([...P].filter((f) => /^dist\/index\.d-/.test(f)).length, 0, "不应残留 dist/index.d-* 入口 chunk");
  return wildcardStats;
}

function moduleSpecifiersDetailed(text, fileName, scriptKind) {
  const sf = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, scriptKind);
  const specs = [];
  function visit(node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      specs.push({ kind: "importExport", spec: node.moduleSpecifier.text });
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
      specs.push({ kind: "dynamicImport", spec: node.arguments[0].text });
    } else if (ts.isImportTypeNode(node)) {
      const arg = node.argument;
      if (ts.isLiteralTypeNode(arg) && ts.isStringLiteral(arg.literal)) {
        specs.push({ kind: "importType", spec: arg.literal.text });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  return specs;
}

function checkDeclarationClosure(unpackedDir, P, pkg) {
  const unpackedNorm = norm(unpackedDir);
  const allowedAbs = new Set([...P].map((rel) => norm(path.join(unpackedDir, rel))));
  assert.ok(allowedAbs.has(norm(path.join(unpackedDir, "package.json"))), "P 必须包含 package.json");
  const allowedDirs = new Set([unpackedNorm]);
  for (const abs of allowedAbs) {
    let cur = path.dirname(abs).split(path.sep).join("/");
    while (cur.startsWith(unpackedNorm)) {
      allowedDirs.add(cur);
      if (cur === unpackedNorm) break;
      cur = path.dirname(cur).split(path.sep).join("/");
    }
  }

  const host = {
    fileExists: (f) => allowedAbs.has(norm(f)),
    readFile: (f) => (allowedAbs.has(norm(f)) ? fs.readFileSync(norm(f), "utf8") : undefined),
    directoryExists: (d) => allowedDirs.has(norm(d)),
    getCurrentDirectory: () => unpackedNorm,
    getCanonicalFileName: (f) => f,
    getNewLine: () => "\n",
    realpath: (p) => norm(p),
    useCaseSensitiveFileNames: true,
  };
  const tsResolveOpts = {
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ESNext,
    resolveJsonModule: true,
  };

  const brokenEdges = [];
  const externalRoots = new Set();
  let dtsCount = 0;
  let importExportEdges = 0;
  let importTypeEdges = 0;
  let dynamicImportEdges = 0;
  let relativeEdges = 0;

  for (const rel of [...P].sort()) {
    if (!rel.startsWith("types/") || !rel.endsWith(".d.ts")) continue;
    dtsCount += 1;
    const absFile = path.join(unpackedDir, rel);
    const specs = moduleSpecifiersDetailed(fs.readFileSync(absFile, "utf8"), absFile, ts.ScriptKind.TS);
    for (const { kind, spec } of specs) {
      if (spec === "@site0/ti-walnut") {
        if (!P.has("types/index.d.ts")) brokenEdges.push(`${rel}: 自引用 @site0/ti-walnut 但 types/index.d.ts 缺失`);
        continue;
      }
      if (spec.startsWith(".")) {
        relativeEdges += 1;
        if (kind === "importType") importTypeEdges += 1;
        else if (kind === "dynamicImport") dynamicImportEdges += 1;
        else importExportEdges += 1;
        const resolved = ts.resolveModuleName(spec, absFile, tsResolveOpts, host).resolvedModule;
        if (!resolved) {
          brokenEdges.push(`${rel}: 未解析 ${spec}`);
          continue;
        }
        const targetNorm = norm(resolved.resolvedFileName);
        const targetRel = path.relative(path.resolve(unpackedDir), targetNorm).split(path.sep).join("/");
        if (!P.has(targetRel) || !targetRel.startsWith("types/") || !targetNorm.startsWith(unpackedNorm + "/")) {
          brokenEdges.push(`${rel}: ${spec} 解析越界/不在 types/: ${targetRel}`);
        }
      } else {
        const parts = spec.split("/");
        externalRoots.add(spec.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0]);
      }
    }
  }

  assert.equal(brokenEdges.length, 0, `声明闭包断链 ${brokenEdges.length} 处:\n${brokenEdges.slice(0, 20).join("\n")}`);
  return {
    dtsCount,
    relativeEdges,
    importExportEdges,
    importTypeEdges,
    dynamicImportEdges,
    brokenCount: brokenEdges.length,
    externalRoots: [...externalRoots].sort(),
  };
}

function checkTypeExports(unpackedDir, baseline) {
  assert.ok(Array.isArray(baseline) && baseline.length >= 330, "导出基线长度须 >= 330");
  const entry = path.join(unpackedDir, "types/index.d.ts");
  const program = ts.createProgram([entry], {
    target: ts.ScriptTarget.ES2021,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    skipLibCheck: true,
  });
  const checker = program.getTypeChecker();
  const sf = program.getSourceFile(entry);
  const sym = checker.getSymbolAtLocation(sf);
  const current = checker.getExportsOfModule(sym).map((s) => s.getName()).sort();
  const currentSet = new Set(current);
  const missing = baseline.filter((n) => !currentSet.has(n));
  assert.deepEqual(missing, [], `公共类型导出减少: ${missing.slice(0, 20).join(",")}`);
  assert.ok(current.length >= baseline.length, `当前类型导出数 ${current.length} 小于基线 ${baseline.length}`);
  return { baselineCount: baseline.length, currentCount: current.length, missingCount: missing.length };
}

function checkJsClosure(unpackedDir, P) {
  const bareSpecs = new Set();
  const brokenJs = [];
  let jsCount = 0;
  for (const rel of [...P].sort()) {
    if (!/^dist\/.*\.(js|mjs|cjs)$/.test(rel)) continue;
    jsCount += 1;
    const text = fs.readFileSync(path.join(unpackedDir, rel), "utf8");
    assert.ok(!text.includes("#assets/") && !text.includes("src/assets/"), `${rel} 含 #assets/ 或 src/assets/ 字符串`);
    const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS);
    const specs = [];
    function visit(node) {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
        specs.push(node.moduleSpecifier.text);
      } else if (ts.isCallExpression(node)) {
        const isImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
        const isRequire = ts.isIdentifier(node.expression) && node.expression.text === "require";
        if ((isImport || isRequire) && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
          specs.push(node.arguments[0].text);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(sf);
    for (const spec of specs) {
      if (spec.startsWith(".")) {
        const base = path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec));
        const candidates = [base, `${base}.js`, `${base}.mjs`, `${base}.cjs`, `${base}/index.js`];
        if (!candidates.some((c) => P.has(c))) brokenJs.push(`${rel} -> ${spec}`);
      } else {
        bareSpecs.add(spec);
        const okTi = spec === "@site0/tijs" || spec.startsWith("@site0/tijs/");
        const okVue = spec === "vue" || spec.startsWith("vue/");
        assert.ok(okTi || okVue, `发布 JS 出现非白名单 bare 依赖: ${rel} -> ${spec}`);
      }
    }
  }
  assert.equal(brokenJs.length, 0, `JS 闭包断链:\n${brokenJs.slice(0, 20).join("\n")}`);
  return { jsCount, brokenCount: brokenJs.length, bareSpecifiers: [...bareSpecs].sort() };
}

function checkVersionAndDeps(pkg) {
  const gitRes = spawnSync("git", ["show", "HEAD:package.json"], { cwd: repoRoot, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  let comparedToHead = false;
  if (gitRes.status === 0) {
    try {
      const headPkg = JSON.parse(gitRes.stdout);
      assert.equal(pkg.version, headPkg.version, "version 与 HEAD package.json 不一致（执行者不得改 version；规划者须先提交 bump 再跑 pack:check）");
      assert.deepEqual(pkg.dependencies, headPkg.dependencies, "dependencies 与 HEAD 不一致");
      assert.deepEqual(pkg.peerDependencies ?? null, headPkg.peerDependencies ?? null, "peerDependencies 与 HEAD 不一致（未新增 peer）");
      assert.equal(pkg.engines ?? null, headPkg.engines ?? null, "engines 与 HEAD 不一致（未新增 engines）");
      comparedToHead = true;
    } catch (err) {
      if (err instanceof SyntaxError) {
        console.warn("[pack:check] 无法 JSON.parse HEAD:package.json，回退内嵌依赖基线");
      } else {
        throw err;
      }
    }
  } else {
    console.warn("[pack:check] git show HEAD:package.json 不可用，回退内嵌依赖基线断言");
  }
  if (!comparedToHead) {
    assert.deepEqual(pkg.dependencies, EXPECTED_DEPENDENCIES);
    assert.equal(pkg.peerDependencies ?? null, null);
    assert.ok(typeof pkg.version === "string" && pkg.version.length > 0);
  }
  assert.equal(pkg.dependencies["@site0/tijs"], undefined, "dependencies 不得声明 @site0/tijs");
  assert.equal(pkg.peerDependencies?.["@site0/tijs"], undefined, "peerDependencies 不得声明 @site0/tijs");
  assert.equal(pkg.peerDependencies ?? null, null, "不新增 peerDependencies");
  assert.equal(pkg.engines ?? null, null, "不新增 engines");
  for (const field of ["dependencies", "devDependencies"]) {
    const serialized = JSON.stringify(pkg[field] || {});
    assert.ok(!serialized.includes("file:") && !serialized.includes("link:"), `${field} 不得含 file:/link:`);
  }
  return { version: pkg.version, comparedToHead };
}

function runLstatSelfTest(scratchRoot) {
  const base = path.join(scratchRoot, "safe-selftest");
  const target = path.join(base, "target");
  const tree = path.join(base, "tree-to-delete");
  fs.mkdirSync(path.join(target, "nested"), { recursive: true });
  fs.mkdirSync(tree, { recursive: true });
  fs.writeFileSync(path.join(target, "sentinel.txt"), "sentinel-ok", "utf8");
  fs.writeFileSync(path.join(target, "nested/keep.txt"), "keep-ok", "utf8");
  fs.symlinkSync(target, path.join(tree, "sub-link"), "junction");
  removeDirSafe(tree);
  assert.ok(!fs.existsSync(tree), "链接树应已删除");
  assert.equal(fs.readFileSync(path.join(target, "sentinel.txt"), "utf8"), "sentinel-ok", "junction 目标哨兵被穿透!");
  assert.equal(fs.readFileSync(path.join(target, "nested/keep.txt"), "utf8"), "keep-ok", "junction 目标嵌套文件被穿透!");
  removeDirSafe(target);
  assert.ok(!fs.existsSync(target), "普通目标目录应已删除");

  assert.throws(() => assertSafeRepoTarget(repoRoot, ".."));
  assert.throws(() => assertSafeRepoTarget(repoRoot, path.resolve(repoRoot, "dist")));
  assert.throws(() => assertSafeRepoTarget(repoRoot, "."));
  assert.throws(() => assertSafeRepoTarget(repoRoot, "node_modules/foo"));
  return { junctionSentinelPreserved: true, guardRejections: 4 };
}

function extractFenceBlock(markdown, headingRegex, fenceLang, occurrence = 1) {
  const lines = markdown.split(/\r?\n/);
  let startIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (headingRegex.test(lines[i])) {
      startIdx = i;
      break;
    }
  }
  if (startIdx < 0) throw new Error(`未找到匹配标题: ${headingRegex}`);
  const hashes = (lines[startIdx].match(/^#+/) || ["##"])[0];
  const level = hashes.length;
  const stopRe = new RegExp("^#{1," + level + "}\\s");
  let endIdx = lines.length;
  for (let i = startIdx + 1; i < lines.length; i++) {
    if (stopRe.test(lines[i])) {
      endIdx = i;
      break;
    }
  }
  const section = lines.slice(startIdx + 1, endIdx);
  const F = String.fromCharCode(96, 96, 96);
  const blocks = [];
  let cur = null;
  for (const line of section) {
    if (cur === null) {
      if (line.trim() === F + fenceLang) cur = [];
    } else if (line.trim() === F) {
      blocks.push(cur.join("\n"));
      cur = null;
    } else {
      cur.push(line);
    }
  }
  if (blocks.length < occurrence) {
    throw new Error(`标题 ${headingRegex} 下 ${fenceLang} 代码块不足 ${occurrence} 个（实际 ${blocks.length}）`);
  }
  return blocks[occurrence - 1];
}

function writeFileEnsured(rootDir, rel, content) {
  const abs = path.join(rootDir, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, "utf8");
}

function happyDomGlobalHelperJs() {
  return [
    'function installDom(win) {',
    '  const pairs = {',
    '    window: win, self: win, document: win.document, navigator: win.navigator, location: win.location,',
    '    getComputedStyle: win.getComputedStyle.bind(win),',
    '  };',
    '  for (const [k, v] of Object.entries(pairs)) {',
    '    if (v !== undefined) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });',
    '  }',
    '  for (const k of Object.getOwnPropertyNames(win)) {',
    '    if (!/^[A-Z]/.test(k)) continue;',
    '    if (k === "Promise" || k === "Object" || k === "Array" || k === "JSON") continue;',
    '    try {',
    '      const v = win[k];',
    '      if (v !== undefined && globalThis[k] === undefined) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });',
    '      else if (v !== undefined && /^HTML|^SVG/.test(k)) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });',
    '    } catch {}',
    '  }',
    '  for (const k of ["Element", "HTMLElement", "SVGElement", "Node", "Event", "CustomEvent", "MouseEvent", "KeyboardEvent", "MutationObserver", "DocumentFragment", "DOMParser", "XMLSerializer", "NodeFilter", "Text"]) {',
    '    if (win[k] !== undefined) Object.defineProperty(globalThis, k, { value: win[k], configurable: true, writable: true });',
    '  }',
    '  try { Object.defineProperty(globalThis, "localStorage", { value: win.localStorage, configurable: true }); } catch {}',
    '  try { Object.defineProperty(globalThis, "sessionStorage", { value: win.sessionStorage, configurable: true }); } catch {}',
    '  if (!globalThis.requestAnimationFrame) globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 16);',
    '  if (!globalThis.cancelAnimationFrame) globalThis.cancelAnimationFrame = (id) => clearTimeout(id);',
    '  if (!globalThis.ResizeObserver) globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };',
    '  if (!globalThis.matchMedia) globalThis.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });',
    '  const s = win.document.createElement("script");',
    '  s.setAttribute("src", "http://localhost/assets/consumer-entry.js");',
    '  win.document.head.appendChild(s);',
    '}',
  ].join("\n");
}

function runCrossLibE2E({ tiTgzPath, scratchRoot, packResult, childEnv }) {
  assert.ok(path.isAbsolute(tiTgzPath) && fs.existsSync(tiTgzPath), `TiJS tarball 必须存在且为绝对路径: ${tiTgzPath}`);

  // (1) TiJS tarball 入场校验
  const tiUnpack = path.join(scratchRoot, "tijs-unpack");
  const tiP = untarGz(tiTgzPath, tiUnpack);
  const tiPkg = JSON.parse(fs.readFileSync(path.join(tiUnpack, "package.json"), "utf8"));
  assert.equal(tiPkg.name, "@site0/tijs", "TiJS tarball name 错误");
  const tiRootImport = tiPkg.exports?.["."]?.import;
  assert.ok(typeof tiRootImport === "string" && !tiRootImport.endsWith(".d.ts"), "TiJS tarball exports['.'].import 指向 .d.ts（旧版坏 TiJS）");
  for (const key of ["./sass/_all.scss", "./sass/app.scss"]) {
    assert.ok(tiPkg.exports[key], `TiJS exports 缺少 ${key}`);
    const targets = collectExportsTargets(tiPkg.exports[key]).map((t) => t.target);
    assert.ok(targets.length > 0, `TiJS exports ${key} 无叶子目标`);
    for (const t of targets) {
      const clean = stripDotSlash(t);
      assert.ok(tiP.has(clean), `TiJS exports ${key} 目标不在包内: ${t}`);
      assert.ok(fs.existsSync(path.join(tiUnpack, clean)), `TiJS Sass 映射目标不存在: ${clean}`);
    }
  }
  const tiTarballVersion = tiPkg.version;
  const wnPkg = packResult.pkg;
  const wnInfo = packResult.info;

  // (2) 干净 consumer 安装与单一 Vue 断言
  const consumer = path.join(scratchRoot, "consumer");
  fs.mkdirSync(consumer, { recursive: true });
  const pickDev = (name) => {
    assert.ok(wnPkg.devDependencies?.[name], `Walnut devDependencies 缺少 ${name}`);
    return wnPkg.devDependencies[name];
  };
  const consumerPkg = {
    name: "w-pkg-clean-consumer",
    private: true,
    version: "0.0.0",
    type: "module",
    dependencies: {
      vue: wnPkg.dependencies.vue,
      "vue-router": wnPkg.dependencies["vue-router"],
    },
    devDependencies: {
      vite: pickDev("vite"),
      "@vitejs/plugin-vue": pickDev("@vitejs/plugin-vue"),
      typescript: pickDev("typescript"),
      "vue-tsc": pickDev("vue-tsc"),
      sass: pickDev("sass"),
      "happy-dom": tiPkg.devDependencies?.["happy-dom"] || "^21.0.4",
      "@types/leaflet": tiPkg.devDependencies?.["@types/leaflet"] || "^1.9.17",
    },
  };
  fs.writeFileSync(path.join(consumer, "package.json"), JSON.stringify(consumerPkg, null, 2) + "\n", "utf8");
  const installRes = mustPass(
    runNpm(consumer, [
      "install",
      "--no-save",
      "--package-lock=false",
      "--prefer-online",
      "--no-audit",
      "--no-fund",
      "--ignore-scripts",
      tiTgzPath,
      packResult.tgzPath,
    ], consumer, "consumer npm install 双 tarball", childEnv),
    "consumer npm install 双 tarball",
  );
  void installRes;
  const tiModDir = path.join(consumer, "node_modules/@site0/tijs");
  const wnModDir = path.join(consumer, "node_modules/@site0/ti-walnut");
  for (const [label, dir] of [["@site0/tijs", tiModDir], ["@site0/ti-walnut", wnModDir]]) {
    const st = fs.lstatSync(dir);
    assert.ok(st.isDirectory() && !st.isSymbolicLink(), `${label} 必须是真实普通目录而非符号链接`);
  }
  const tiInstalledVersion = JSON.parse(fs.readFileSync(path.join(tiModDir, "package.json"), "utf8")).version;
  const wnInstalledVersion = JSON.parse(fs.readFileSync(path.join(wnModDir, "package.json"), "utf8")).version;
  assert.equal(tiInstalledVersion, tiTarballVersion, "安装的 TiJS 版本与 tarball 不符");
  assert.equal(wnInstalledVersion, wnInfo.version, "安装的 Walnut 版本与 tarball 不符");
  const writtenConsumerPkg = fs.readFileSync(path.join(consumer, "package.json"), "utf8");
  assert.ok(!writtenConsumerPkg.includes("file:"), "临时 consumer package.json 不得含 file:");

  const rootVueVersion = JSON.parse(fs.readFileSync(path.join(consumer, "node_modules/vue/package.json"), "utf8")).version;
  assert.equal(rootVueVersion, wnPkg.dependencies.vue, "根 vue 版本未对齐 Walnut dependencies.vue");
  const nestedTiVue = path.join(consumer, "node_modules/@site0/tijs/node_modules/vue");
  const nestedWnVue = path.join(consumer, "node_modules/@site0/ti-walnut/node_modules/vue");
  assert.ok(!fs.existsSync(nestedTiVue), "TiJS 下存在嵌套 vue");
  assert.ok(!fs.existsSync(nestedWnVue), "Walnut 下存在嵌套 vue");
  const lsVue = mustPass(runNpm(consumer, ["ls", "vue", "--all"], consumer, "npm ls vue", childEnv), "npm ls vue");
  console.log(`[npm ls vue]\n${lsVue.stdout}`);

  // (3) Node 原生入口解析（无 DOM）
  const esmResolve = mustPass(run(process.execPath, [
    "--input-type=module",
    "-e",
    'const r = import.meta.resolve("@site0/ti-walnut"); console.log("RESOLVED_IMPORT=" + r); if (!r.replace(/\\\\/g, "/").endsWith("/dist/ti-walnut.es.js") || r.endsWith(".d.ts")) process.exit(1);',
  ], consumer, "Node import.meta.resolve", childEnv), "Node import.meta.resolve");
  const cjsResolve = mustPass(run(process.execPath, [
    "-e",
    'const fs = require("fs"); const r = require.resolve("@site0/ti-walnut"); console.log("RESOLVED_REQUIRE=" + r); if (!r.replace(/\\\\/g, "/").endsWith("/dist/ti-walnut.umd.cjs") || !fs.existsSync(r)) process.exit(1);',
  ], consumer, "Node require.resolve", childEnv), "Node require.resolve");
  const resolvedImportLine = esmResolve.stdout.split(/\r?\n/).find((l) => l.startsWith("RESOLVED_IMPORT=")) || "";
  const resolvedRequireLine = cjsResolve.stdout.split(/\r?\n/).find((l) => l.startsWith("RESOLVED_REQUIRE=")) || "";

  // (4) B2 硬验收：从仓库文档原样抽取
  const gsPath = path.join(repoRoot, "doc/reference/00.start-here/01-getting-started.md");
  const readmePath = path.join(repoRoot, "README.md");
  const gsText = fs.readFileSync(gsPath, "utf8");
  const readmeText = fs.readFileSync(readmePath, "utf8");
  const variantOnline = extractFenceBlock(gsText, /^## 初始化应用/, "ts", 1);
  const readmeMain = extractFenceBlock(readmeText, /^## 快速接入/, "ts", 1);
  assert.equal(variantOnline, readmeMain, "根 README 与 01-getting-started.md 的联网 main.ts 必须逐字相等");
  const variantOffline = extractFenceBlock(gsText, /^### 无后端本地 smoke/, "ts", 1);
  assert.ok(!/Walnut\.init\s*\(/.test(variantOffline) && !/import\s*\{[^}]*\bWalnut\b/.test(variantOffline), "离线 smoke main.ts 不得导入或调用 Walnut.init");
  const appVue = extractFenceBlock(gsText, /^### 无后端本地 smoke/, "xml", 1);
  const styleScss = extractFenceBlock(gsText, /^## 引入样式/, "scss", 1);

  writeFileEnsured(consumer, "src/App.vue", appVue + "\n");
  writeFileEnsured(consumer, "src/style.scss", styleScss + "\n");
  writeFileEnsured(consumer, "src/vite-env.d.ts", '/// <reference types="vite/client" />\n');
  writeFileEnsured(consumer, "src/deep-types.ts", [
    'import type { WnObj, WnObjBrowserProps } from "@site0/ti-walnut";',
    'import type { WnObj as WnObjFromIndex } from "@site0/ti-walnut/index.d.ts";',
    'import type { WnObj as WnObjDeep } from "@site0/ti-walnut/types/_types/wn-types";',
    'import type { WnObj as WnObjDeepDts } from "@site0/ti-walnut/types/_types/wn-types.d.ts";',
    'import { Walnut as WalnutEs } from "@site0/ti-walnut/dist/ti-walnut.es.js";',
    'import { Walnut as WalnutModule } from "@site0/ti-walnut/dist/ti-walnut.js";',
    'type IsAny<T> = 0 extends 1 & T ? true : false;',
    'const checkNotAny: IsAny<WnObj> extends true ? never : true = true;',
    'export type DeepTypesCheck = [WnObj, WnObjBrowserProps, WnObjFromIndex, WnObjDeep, WnObjDeepDts, IsAny<WnObj>];',
    'export const deepRuntime = { checkNotAny, WalnutEs, WalnutModule };',
    '',
  ].join("\n"));
  writeFileEnsured(consumer, "src/external-samples.ts", [
    'import { Walnut, useWnObj, useSessionStore } from "@site0/ti-walnut";',
    'import type { WnObj, WnObjBrowserProps, WnObjViewerProps, WnObjTableProps, WnObjMetaProps } from "@site0/ti-walnut";',
    'export const externalSampleRuntime = { Walnut, useWnObj, useSessionStore };',
    'export type ExternalSampleTypes = [WnObj, WnObjBrowserProps, WnObjViewerProps, WnObjTableProps, WnObjMetaProps];',
    '',
  ].join("\n"));
  writeFileEnsured(consumer, "vite.config.mjs", 'import vue from "@vitejs/plugin-vue";\nexport default { plugins: [vue()] };\n');
  writeFileEnsured(consumer, "index.html", '<!doctype html>\n<html>\n  <head><meta charset="utf-8" /><title>W-PKG consumer</title></head>\n  <body><div id="app"></div><script type="module" src="/src/main.ts"></script></body>\n</html>\n');

  const tsBase = {
    target: "ES2020",
    module: "ESNext",
    moduleResolution: "bundler",
    strict: true,
    noEmit: true,
    jsx: "preserve",
    allowImportingTsExtensions: true,
    isolatedModules: true,
    resolveJsonModule: true,
    noUnusedLocals: true,
    typeRoots: ["./node_modules/@types"],
    lib: ["ES2020", "DOM", "DOM.Iterable"],
  };
  writeFileEnsured(consumer, "tsconfig.strict.json", JSON.stringify({
    compilerOptions: { ...tsBase, skipLibCheck: false },
    include: ["src/**/*.ts", "src/**/*.tsx", "src/**/*.vue", "src/vite-env.d.ts"],
  }, null, 2) + "\n");
  writeFileEnsured(consumer, "tsconfig.skiplib.json", JSON.stringify({
    compilerOptions: { ...tsBase, skipLibCheck: true },
    include: ["src/**/*.ts", "src/**/*.tsx", "src/**/*.vue", "src/vite-env.d.ts"],
  }, null, 2) + "\n");
  writeFileEnsured(consumer, "tsconfig.pure.json", JSON.stringify({
    compilerOptions: { ...tsBase, skipLibCheck: false },
    include: [],
    files: ["src/deep-types.ts", "src/external-samples.ts"],
  }, null, 2) + "\n");

  const vueTscBin = path.join(consumer, "node_modules/vue-tsc/bin/vue-tsc.js");
  const viteBin = path.join(consumer, "node_modules/vite/bin/vite.js");
  const tscBin = path.join(consumer, "node_modules/typescript/bin/tsc");

  const variantResults = {};
  for (const [name, code] of [["online", variantOnline], ["offline", variantOffline]]) {
    writeFileEnsured(consumer, "src/main.ts", code + "\n");
    const r1 = mustPass(run(process.execPath, [vueTscBin, "--noEmit", "-p", "tsconfig.strict.json"], consumer, `${name} vue-tsc skipLibCheck=false`, childEnv), `${name} vue-tsc skipLibCheck=false`);
    const r2 = mustPass(run(process.execPath, [vueTscBin, "--noEmit", "-p", "tsconfig.skiplib.json"], consumer, `${name} vue-tsc skipLibCheck=true`, childEnv), `${name} vue-tsc skipLibCheck=true`);
    const r3 = mustPass(run(process.execPath, [viteBin, "build"], consumer, `${name} default vite build`, childEnv), `${name} default vite build`);
    const distDir = path.join(consumer, "dist");
    const indexHtml = fs.readFileSync(path.join(distDir, "index.html"), "utf8");
    assert.ok(indexHtml.length > 0, `${name} vite build index.html 为空`);
    const assetsDir = path.join(distDir, "assets");
    const assetFiles = fs.readdirSync(assetsDir);
    assert.ok(assetFiles.length > 0, `${name} vite build assets 为空`);
    variantResults[name] = {
      strictExit: r1.status,
      skipLibExit: r2.status,
      viteBuildExit: r3.status,
      distAssetCount: assetFiles.length,
    };
  }
  const pureTsc = mustPass(run(process.execPath, [tscBin, "--noEmit", "-p", "tsconfig.pure.json"], consumer, "pure TS tsc --noEmit", childEnv), "pure TS tsc --noEmit");

  // (5) 离线 smoke 构建产物真实挂载 + 负向对照 + Walnut.init 拒绝边界
  const builtHtml = fs.readFileSync(path.join(consumer, "dist/index.html"), "utf8");
  const scriptMatch = builtHtml.match(/<script[^>]+src=["']([^"']+)["']/);
  assert.ok(scriptMatch, "无法从 dist/index.html 解析入口 JS");
  const entryAbs = path.resolve(path.join(consumer, "dist"), scriptMatch[1].replace(/^\//, ""));
  assert.ok(fs.existsSync(entryAbs), `构建入口 JS 不存在: ${entryAbs}`);

  const domHelper = happyDomGlobalHelperJs();
  writeFileEnsured(consumer, "offline-built-smoke.mjs", [
    'import assert from "node:assert/strict";',
    'import fs from "node:fs";',
    'import { Window } from "happy-dom";',
    'import { pathToFileURL } from "node:url";',
    domHelper,
    'const win = new Window({ url: "http://localhost/" });',
    'installDom(win);',
    'win.document.body.innerHTML = \'<div id="app"></div>\';',
    'const ti = await import("@site0/tijs");',
    'let negFieldThrew = false, negColThrew = false;',
    'try { ti.useObjFields().getField("obj.nm"); } catch { negFieldThrew = true; }',
    'try { ti.useObjColumns().getColumn("obj.nm"); } catch { negColThrew = true; }',
    'assert.ok(negFieldThrew, "负向对照：未 init 前 getField(obj.nm) 应抛错");',
    'assert.ok(negColThrew, "负向对照：未 init 前 getColumn(obj.nm) 应抛错");',
    'ti.init_ti_std_fields(); ti.init_ti_std_columns();',
    'ti.useObjFields().getField("obj.nm"); ti.useObjColumns().getColumn("obj.nm");',
    'const errors = [];',
    'const origError = console.error;',
    'console.error = (...args) => { errors.push(args.map(String).join(" ")); origError(...args); };',
    'let fetchCalls = 0;',
    'globalThis.fetch = () => { fetchCalls += 1; return Promise.reject(new TypeError("OFFLINE_SMOKE_NO_NETWORK")); };',
    'win.fetch = globalThis.fetch;',
    'await import(pathToFileURL(process.argv[2]).href);',
    'await new Promise((r) => setTimeout(r, 100));',
    'const html = win.document.getElementById("app").innerHTML;',
    'const bad = ["Fail to found field", "Fail to found column", "Failed to resolve component", "missing template or render function"];',
    'const badErrs = errors.filter((m) => bad.some((b) => m.includes(b)));',
    'assert.ok(html.length > 500, "离线挂载 innerHTML 过短: " + html.length);',
    'assert.ok(html.includes("wn-obj-table"), "离线挂载缺少 .wn-obj-table");',
    'assert.ok(html.includes("readme.md"), "离线挂载缺少 readme.md");',
    'assert.equal(fetchCalls, 0, "离线 smoke 发生了 fetch 调用");',
    'assert.equal(badErrs.length, 0, "离线 smoke 出现致命 console.error: " + badErrs.slice(0, 5).join(" | "));',
    'const summary = { htmlLen: html.length, hasTable: true, hasName: true, fetchCalls, badErrCount: badErrs.length, negFieldThrew, negColThrew };',
    'console.log("OFFLINE_SMOKE_OK " + JSON.stringify(summary));',
    'fs.writeFileSync("offline-smoke-result.json", JSON.stringify(summary));',
    '',
  ].join("\n"));
  mustPass(run(process.execPath, ["offline-built-smoke.mjs", entryAbs], consumer, "离线构建产物挂载 smoke", childEnv), "离线构建产物挂载 smoke");
  const offlineSmokeResult = JSON.parse(fs.readFileSync(path.join(consumer, "offline-smoke-result.json"), "utf8"));

  writeFileEnsured(consumer, "init-offline-reject.mjs", [
    'import assert from "node:assert/strict";',
    'import { Window } from "happy-dom";',
    domHelper,
    'const win = new Window({ url: "http://localhost/" });',
    'installDom(win);',
    'let fetchCalls = 0;',
    'globalThis.fetch = (u) => { fetchCalls += 1; return Promise.reject(new TypeError("SIMULATED_OFFLINE_FETCH_REJECT: " + String(u))); };',
    'win.fetch = globalThis.fetch;',
    'const { Walnut } = await import("@site0/ti-walnut");',
    'let mounted = false, rejected = false, rejectMsg = "";',
    'await Walnut.init({ protocal: "http", host: "localhost", port: 8080, apiPrefix: "/api", lang: "zh_cn" })',
    '  .then(() => { mounted = true; })',
    '  .catch((e) => { rejected = true; rejectMsg = String((e && e.message) || e); });',
    'assert.ok(rejected, "fetch 拒绝时 Walnut.init 应 reject");',
    'assert.equal(mounted, false, "Walnut.init reject 后 .then 挂载不应执行");',
    'assert.ok(fetchCalls >= 1, "Walnut.init 应发起登录配置 fetch");',
    'const summary = { rejected, mounted, fetchCalls, rejectMsg };',
    'console.log("INIT_REJECT_BOUNDARY_OK " + JSON.stringify(summary));',
    '',
  ].join("\n"));
  const initRejectRes = mustPass(run(process.execPath, ["init-offline-reject.mjs"], consumer, "Walnut.init 离线 reject 边界", childEnv), "Walnut.init 离线 reject 边界");
  const initRejectSummary = JSON.parse(initRejectRes.stdout.split(/\r?\n/).find((l) => l.startsWith("INIT_REJECT_BOUNDARY_OK ")).slice("INIT_REJECT_BOUNDARY_OK ".length));

  // (6) ESM / CJS 分进程冒烟与 17 字段/列完整性
  const metaFieldKeys = ["obj.nm", "obj.title", "obj.race", "obj.tp", "obj.mime", "obj.len", "obj.sha1", "obj.ct", "obj.lm", "obj.expi", "obj.id", "obj.d0", "obj.d1", "obj.c", "obj.m", "obj.g", "obj.md"];
  const columnKeys = ["obj.nm-title-icon", "obj.nm", "obj.title", "obj.d0", "obj.d1", "obj.id", "obj.race", "obj.tp", "obj.mime", "obj.len", "obj.sha1", "obj.c", "obj.m", "obj.g", "obj.md", "obj.ct", "obj.lm"];
  writeFileEnsured(consumer, "esm-smoke.mjs", [
    'import assert from "node:assert/strict";',
    'import fs from "node:fs";',
    'import { Window } from "happy-dom";',
    domHelper,
    'const win = new Window({ url: "http://localhost/" });',
    'installDom(win);',
    'const mod = await import("@site0/ti-walnut");',
    'const sub = await import("@site0/ti-walnut/dist/ti-walnut.js");',
    'assert.strictEqual(mod.Walnut, sub.Walnut, "根 ESM 与 dist/ti-walnut.js 未共享 Walnut 实例");',
    'assert.ok(!("default" in mod), "根 ESM 不应伪造 JS default 导出");',
    'for (const k of ["Walnut", "WnObjBrowser", "WnLazyProxy"]) assert.ok(mod[k], "ESM 缺少导出 " + k);',
    'const ti = await import("@site0/tijs");',
    'ti.init_ti_std_fields(); ti.init_ti_std_columns();',
    'const fieldKeys = ' + JSON.stringify(metaFieldKeys) + ';',
    'const colKeys = ' + JSON.stringify(columnKeys) + ';',
    'for (const k of fieldKeys) assert.ok(ti.useObjFields().getField(k), "getField 缺失 " + k);',
    'for (const k of colKeys) assert.ok(ti.useObjColumns().getColumn(k), "getColumn 缺失 " + k);',
    'const keys = Object.keys(mod).sort();',
    'fs.writeFileSync("esm-keys.json", JSON.stringify(keys));',
    'console.log("ESM_SMOKE_OK " + JSON.stringify({ keyCount: keys.length, fieldCount: fieldKeys.length, columnCount: colKeys.length, sharedEsInstance: true }));',
    '',
  ].join("\n"));
  const esmRes = mustPass(run(process.execPath, ["esm-smoke.mjs"], consumer, "ESM 分进程 smoke", childEnv), "ESM 分进程 smoke");
  const esmSummary = JSON.parse(esmRes.stdout.split(/\r?\n/).find((l) => l.startsWith("ESM_SMOKE_OK ")).slice("ESM_SMOKE_OK ".length));
  const esmKeys = JSON.parse(fs.readFileSync(path.join(consumer, "esm-keys.json"), "utf8"));

  writeFileEnsured(consumer, "cjs-smoke.cjs", [
    'const assert = require("node:assert/strict");',
    'const fs = require("node:fs");',
    'const { Window } = require("happy-dom");',
    domHelper,
    'const win = new Window({ url: "http://localhost/" });',
    'installDom(win);',
    'const resolved = require.resolve("@site0/ti-walnut");',
    'assert.ok(resolved.replace(/\\\\/g, "/").endsWith("/dist/ti-walnut.umd.cjs"), "CJS resolve 未指向 umd.cjs: " + resolved);',
    'const cjs = require("@site0/ti-walnut");',
    'for (const k of ["Walnut", "WnObjBrowser", "WnLazyProxy"]) assert.ok(cjs[k], "CJS 缺少导出 " + k);',
    'const keys = Object.keys(cjs).sort();',
    'fs.writeFileSync("cjs-keys.json", JSON.stringify(keys));',
    'console.log("CJS_SMOKE_OK " + JSON.stringify({ keyCount: keys.length, resolved }));',
    '',
  ].join("\n"));
  const cjsRes = mustPass(run(process.execPath, ["cjs-smoke.cjs"], consumer, "CJS 独立进程 smoke", childEnv), "CJS 独立进程 smoke");
  const cjsSummary = JSON.parse(cjsRes.stdout.split(/\r?\n/).find((l) => l.startsWith("CJS_SMOKE_OK ")).slice("CJS_SMOKE_OK ".length));
  const cjsKeys = JSON.parse(fs.readFileSync(path.join(consumer, "cjs-keys.json"), "utf8"));
  assert.deepEqual(cjsKeys, esmKeys, "CJS 与 ESM 键集合不一致（分进程各自加载）");

  // (7) B1 UMD <script> 浏览器全局链测试
  writeFileEnsured(consumer, "umd-global-test.mjs", [
    'import assert from "node:assert/strict";',
    'import fs from "node:fs";',
    'import path from "node:path";',
    'import vm from "node:vm";',
    'import { Window } from "happy-dom";',
    'const cwd = process.cwd();',
    'const win = new Window({ url: "http://localhost/" });',
    'for (const u of ["http://localhost/assets/vue.global.prod.js", "http://localhost/assets/tijs.umd.js", "http://localhost/assets/ti-walnut.umd.js"]) {',
    '  const s = win.document.createElement("script"); s.setAttribute("src", u); win.document.head.appendChild(s);',
    '}',
    'const ctx = vm.createContext(win);',
    'win.window = win; win.self = win;',
    'const vueGlobal = path.join(cwd, "node_modules/vue/dist/vue.global.prod.js");',
    'vm.runInContext(fs.readFileSync(vueGlobal, "utf8"), ctx, { filename: vueGlobal });',
    'win.vue = win.Vue;',
    'const tiUmd = path.join(cwd, "node_modules/@site0/tijs/dist/tijs.umd.js");',
    'vm.runInContext(fs.readFileSync(tiUmd, "utf8"), ctx, { filename: tiUmd });',
    'win.vue = win.Vue;',
    'const tijsBefore = win.Ti;',
    'const tiKeysBefore = Object.keys(win.Ti).sort();',
    'const tiPutBefore = win.Ti.tiPutComponents;',
    'assert.ok(tijsBefore && typeof tijsBefore === "object");',
    'assert.equal(typeof tiPutBefore, "function");',
    'assert.ok(tiKeysBefore.length > 0);',
    'const wnUmd = path.join(cwd, "node_modules/@site0/ti-walnut/dist/ti-walnut.umd.js");',
    'let wnUmdThrew = null;',
    'try { vm.runInContext(fs.readFileSync(wnUmd, "utf8"), ctx, { filename: wnUmd }); } catch (e) { wnUmdThrew = String((e && e.stack) || e); }',
    'assert.equal(wnUmdThrew, null, "Walnut UMD 在 <script> 链中抛错: " + wnUmdThrew);',
    'assert.strictEqual(win.Ti, tijsBefore, "window.Ti 引用被覆盖!");',
    'assert.deepStrictEqual(Object.keys(win.Ti).sort(), tiKeysBefore, "window.Ti 导出键集合变化!");',
    'assert.strictEqual(win.Ti.tiPutComponents, tiPutBefore, "window.Ti.tiPutComponents 引用变化!");',
    'assert.ok(win.TiWalnut && typeof win.TiWalnut === "object");',
    'for (const k of ["Walnut", "WnObjBrowser", "WnLazyProxy"]) assert.ok(win.TiWalnut[k], "window.TiWalnut 缺少 " + k);',
    'const esmKeys = JSON.parse(fs.readFileSync(path.join(cwd, "esm-keys.json"), "utf8"));',
    'const wnGlobalKeys = Object.keys(win.TiWalnut).sort();',
    'assert.deepStrictEqual(wnGlobalKeys, esmKeys, "window.TiWalnut 键与 ESM 键集合不相等");',
    'const summary = { wnUmdThrew, tiRefPreserved: win.Ti === tijsBefore, tiKeysBefore: tiKeysBefore.length, tiKeysAfter: Object.keys(win.Ti).length, tiWalnutKeysCount: wnGlobalKeys.length, esmKeysCount: esmKeys.length };',
    'fs.writeFileSync("umd-global-result.json", JSON.stringify(summary));',
    'console.log("UMD_GLOBAL_SCRIPT_OK " + JSON.stringify(summary));',
    '',
  ].join("\n"));
  mustPass(run(process.execPath, ["umd-global-test.mjs"], consumer, "UMD <script> 全局链测试", childEnv), "UMD <script> 全局链测试");
  const umdResult = JSON.parse(fs.readFileSync(path.join(consumer, "umd-global-result.json"), "utf8"));

  // (8) Sass pkg: 编译探针
  writeFileEnsured(consumer, "sass-probe.mjs", [
    'import assert from "node:assert/strict";',
    'import * as sass from "sass";',
    'import { NodePackageImporter } from "sass";',
    'const importer = new NodePackageImporter(process.cwd());',
    'const css = sass.compileString(\'@use "pkg:@site0/tijs/sass/_all.scss" as *; @use "pkg:@site0/tijs/sass/app.scss"; .probe-sz { width: SZ(4); }\', { importers: [importer], style: "expanded" }).css;',
    'assert(css.includes(":root"), "组合 Sass 缺少 :root");',
    'assert(css.includes(".probe-sz"), "组合 Sass 缺少 .probe-sz");',
    'sass.compileString(\'@use "pkg:@site0/tijs/sass/_all.scss" as *; .a { width: SZ(1); }\', { importers: [importer] });',
    'sass.compileString(\'@use "pkg:@site0/tijs/sass/app.scss";\', { importers: [importer] });',
    'sass.compileString(\'@use "pkg:@site0/tijs/style.scss";\', { importers: [importer] });',
    'sass.compileString(\'@use "pkg:@site0/tijs/scss" as *; .b { width: SZ(2); }\', { importers: [importer] });',
    'sass.compileString(\'@use "pkg:@site0/tijs/src/assets/style/_all.scss" as *; .c { width: SZ(3); }\', { importers: [importer] });',
    'sass.compileString(\'@use "pkg:@site0/tijs/sass/color/dark.scss";\', { importers: [importer] });',
    'console.log("SASS_PROBE_OK");',
    '',
  ].join("\n"));
  mustPass(run(process.execPath, ["sass-probe.mjs"], consumer, "Sass pkg: 编译探针", childEnv), "Sass pkg: 编译探针");

  return {
    tiTarballVersion,
    wnTarballVersion: wnInfo.version,
    wnInstalledVersion,
    rootVueVersion,
    nestedVueExists: false,
    resolvedImport: resolvedImportLine.replace("RESOLVED_IMPORT=", ""),
    resolvedRequire: resolvedRequireLine.replace("RESOLVED_REQUIRE=", ""),
    docsMainIdentical: variantOnline === readmeMain,
    variants: variantResults,
    pureTscExit: pureTsc.status,
    offlineSmoke: offlineSmokeResult,
    initReject: initRejectSummary,
    esm: { ...esmSummary, keys: esmKeys },
    cjs: { ...cjsSummary, keysEqualEsm: true },
    umd: umdResult,
    sassOk: true,
  };
}

function runNpm(cwd, npmArgs, label, env) {
  const npmCli = resolveNpmCli();
  return run(process.execPath, [npmCli, ...npmArgs], cwd, label, env);
}

function runDefaultPackCheck({ skipBuild, baselinePath, scratchRoot, childEnv }) {
  runPrecheck(repoRoot);
  const selfTestStats = runLstatSelfTest(scratchRoot);
  selfSourceCheck();
  console.log(`[pack:check] lstat 沙箱自测通过: ${JSON.stringify(selfTestStats)}`);

  if (!skipBuild) {
    const shellPath = process.env.ComSpec || "C:\\Windows\\System32\\cmd.exe";
    mustPass(runNpm(repoRoot, ["--script-shell=" + shellPath, "run", "build"], repoRoot, "pack:check 内 npm run build", childEnv), "pack:check 内 npm run build");
  } else {
    console.log("[pack:check] --skip-build 指定，跳过 npm run build，仍重新 npm pack");
  }

  const packDir = path.join(scratchRoot, "pack");
  fs.mkdirSync(packDir, { recursive: true });
  const packRes = mustPass(
    runNpm(repoRoot, ["pack", "--pack-destination", packDir, "--ignore-scripts", "--json"], repoRoot, "npm pack --json", childEnv),
    "npm pack --json",
  );
  const start = packRes.stdout.indexOf("[");
  assert.ok(start >= 0, "npm pack stdout 未包含 JSON 数组");
  const parsed = JSON.parse(packRes.stdout.slice(start));
  assert.ok(Array.isArray(parsed) && parsed.length === 1, "npm pack 应返回单包数组");
  const info = parsed[0];
  const P = new Set(info.files.map((f) => f.path.replace(/\\/g, "/")));
  const tgzPath = path.isAbsolute(info.filename) ? info.filename : path.join(packDir, info.filename);
  assert.ok(fs.existsSync(tgzPath), `tarball 不存在: ${tgzPath}`);

  const unpackedDir = path.join(scratchRoot, "unpacked");
  const extractedFiles = untarGz(tgzPath, unpackedDir);
  assert.deepEqual([...extractedFiles].sort(), [...P].sort(), "纯 Node 解包文件集合与 npm pack files 不完全相等");

  const pkg = JSON.parse(fs.readFileSync(path.join(unpackedDir, "package.json"), "utf8"));
  const wildcardStats = assertPackageExports(pkg, P, unpackedDir);
  console.log(`[pack:check] exports/文件/UMD 包装器断言通过；entryCount=${P.size}，通配=${JSON.stringify(wildcardStats)}`);

  const closureStats = checkDeclarationClosure(unpackedDir, P, pkg);
  console.log(`[pack:check] 声明闭包通过: ${JSON.stringify(closureStats)}`);

  let baseline = BASELINE_EXPORTS_330;
  assert.equal(BASELINE_EXPORTS_330.length, 330, "内嵌基线长度恒为 330");
  if (baselinePath) {
    const ext = JSON.parse(fs.readFileSync(path.resolve(baselinePath), "utf8"));
    baseline = ext["ti-walnut"]?.rootExports || ext.rootExports;
    assert.ok(Array.isArray(baseline) && baseline.length >= 330, "--baseline-exports 的 rootExports 长度须 >= 330");
  }
  const typeExportStats = checkTypeExports(unpackedDir, baseline);
  console.log(`[pack:check] 公共类型导出通过: ${JSON.stringify(typeExportStats)}`);

  const jsStats = checkJsClosure(unpackedDir, P);
  console.log(`[pack:check] JS 闭包与 CSS 断言通过: ${JSON.stringify(jsStats)}`);

  const versionStats = checkVersionAndDeps(pkg);
  console.log(`[pack:check] 版本/依赖/环境断言通过: ${JSON.stringify(versionStats)}`);

  const rootTgz = fs.readdirSync(repoRoot).filter((f) => f.endsWith(".tgz"));
  assert.deepEqual(rootTgz, [], `仓库根不得残留 .tgz: ${rootTgz.join(",")}`);

  return { info, P, tgzPath, pkg, closureStats, typeExportStats, jsStats, wildcardStats, versionStats, selfTestStats };
}

function isMainModule() {
  if (!process.argv[1]) return false;
  const self = fileURLToPath(import.meta.url);
  const entry = path.resolve(process.argv[1]);
  return process.platform === "win32" ? self.toLowerCase() === entry.toLowerCase() : self === entry;
}

if (isMainModule()) {
  const cliArgs = process.argv.slice(2);
  const mode = cliArgs[0];
  if (mode === "--precheck") {
    try {
      runPrecheck(repoRoot);
      process.exit(0);
    } catch (err) {
      console.error(`[precheck] FAILED: ${err && err.stack ? err.stack : String(err)}`);
      process.exit(1);
    }
  } else if (mode === "--clean-types") {
    try {
      runCleanTypes(repoRoot);
      process.exit(0);
    } catch (err) {
      console.error(`[clean-types] FAILED: ${err && err.stack ? err.stack : String(err)}`);
      process.exit(1);
    }
  }

  const argValue = (flag) => {
    const i = cliArgs.indexOf(flag);
    return i >= 0 ? cliArgs[i + 1] : undefined;
  };
  const skipBuild = cliArgs.includes("--skip-build");
  const keepWork = cliArgs.includes("--keep-work");
  const tiTgz = argValue("--tijs-tarball");
  const baselinePath = argValue("--baseline-exports");

  const tmpParent = path.join(repoRoot, ".tmp");
  const tmpSt = lstatOrNull(tmpParent);
  if (tmpSt && tmpSt.isSymbolicLink()) {
    console.error(`[pack:check] 拒绝链接类型的 .tmp 目录: ${tmpParent}`);
    process.exit(1);
  }
  fs.mkdirSync(tmpParent, { recursive: true });
  assert.ok(!lstatOrNull(tmpParent).isSymbolicLink());
  const scratchRoot = path.join(tmpParent, `w-pkg-check-pack-${process.pid}-${Math.random().toString(36).slice(2, 8)}`);
  fs.mkdirSync(path.join(scratchRoot, "tmp"), { recursive: true });
  const childEnv = makeChildEnv(scratchRoot);

  let exitCode = 0;
  try {
    const packResult = runDefaultPackCheck({ skipBuild, baselinePath, scratchRoot, childEnv });
    console.log(`PACK_CHECK_OK ${JSON.stringify({ entryCount: packResult.P.size, version: packResult.pkg.version, typeExports: packResult.typeExportStats.currentCount, relativeEdges: packResult.closureStats.relativeEdges, brokenEdges: packResult.closureStats.brokenCount })}`);
    if (tiTgz) {
      const e2eSummary = runCrossLibE2E({
        tiTgzPath: path.resolve(tiTgz),
        scratchRoot,
        packResult,
        childEnv,
      });
      fs.writeFileSync(path.join(scratchRoot, "e2e-summary.json"), JSON.stringify(e2eSummary, null, 2), "utf8");
      console.log(`E2E_CROSS_LIB_OK ${JSON.stringify(e2eSummary)}`);
    }
  } catch (err) {
    console.error(`[check-pack] FAILED: ${err && err.stack ? err.stack : String(err)}`);
    exitCode = 1;
  } finally {
    try {
      if (keepWork) {
        console.log(`[check-pack] --keep-work 保留临时目录: ${scratchRoot}`);
      } else {
        removeDirSafeVerified(scratchRoot, 8);
      }
    } catch (cleanupErr) {
      console.error(`[check-pack] 临时目录清理失败: ${cleanupErr && cleanupErr.stack ? cleanupErr.stack : String(cleanupErr)}`);
      if (exitCode === 0) exitCode = 1;
    }
  }
  process.exit(exitCode);
}

export {
  assertExportsContract,
  assertPackageExports,
  assertSafeRepoTarget,
  assertUmdWrapper,
  extractFenceBlock,
  norm,
  removeDirSafe,
};
