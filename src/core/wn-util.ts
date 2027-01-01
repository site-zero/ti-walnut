import { WnObj, WnObjContentFinger } from "@site0/ti-walnut";
import { appendPath, Iconable, IconInput, IconObj, Icons, Tmpl, Vars } from "@site0/tijs";
import _forEach from "lodash/forEach";
import _isArray from "lodash/isArray";
import _isNil from "lodash/isNil";
import _isPlainObject from "lodash/isPlainObject";

/**
 * 对命令行参数进行安全处理，移除所有单引号、双引号和分号，防止命令注入。
 *
 * @param arg 要进行安全处理的命令行参数字符串。
 * @returns 移除单引号、双引号和分号后的安全字符串。
 */
export function safeCmdArg(arg: string) {
  return arg.replaceAll(/['";]/g, "");
}

export function safeObjForCmdArg(input: any) {
  if (!input) return input;
  // 数组
  if (_isArray(input)) {
    let re = [] as any[];
    for (let li of input) {
      re.push(safeObjForCmdArg(li));
    }
    return re;
  }
  // 对象
  if (_isPlainObject(input)) {
    let re = {} as Vars;
    _forEach(input, (v, k) => {
      re[k] = safeObjForCmdArg(v);
    });
    return re;
  }
  // 其他的通通当作字符串
  return safeCmdArg(`${input}`);
}

/**
 * 获取 WnObj 的图标。
 *
 * @param obj WnObj 对象
 * @param dft 默认图标
 * @returns 归一化后的具体图标对象（IconObj）
 */
export function getWnObjIcon(obj?: WnObj, dft?: IconInput): IconObj {
  let _icon: Iconable | undefined;
  if (obj) {
    _icon = {
      tp: obj.tp,
      mime: obj.mime,
      race: obj.race,
      icon: obj.icon,
    };
  }
  return Icons.toIconObj(_icon, dft);
}

/**
 * 生成安全的 Walnut 路径。
 *
 * @param base 基础路径
 * @param subPath 子路径
 * @returns 安全的 Walnut 路径
 */
export function genWnPath(base: string, subPath?: string) {
  let re: string;
  // 采用基础路径
  if (!subPath) {
    re = base;
  }
  // 指定了绝对子路径
  else if (/^(id:|~\/|\/)/.test(subPath) || subPath == "~") {
    re = subPath;
  }
  // 拼合路径
  else {
    re = appendPath(base, subPath);
  }
  return safeCmdArg(re);
}

/**
 * 按 Walnut 环境变量展开完整路径，不查询 id: 对象或折叠 .. 路径段。
 *
 * @param ph 输入路径
 * @param vars 环境变量，包括 HOME 和 PWD
 * @param applyEnv 是否展开模板变量，默认为 true
 * @returns 展开后的路径，保留输入的目录尾斜杠
 */
export function normalizeFullPath(
  ph: string,
  vars: Vars,
  applyEnv = true
): string {
  if (!ph.trim()) return ph;

  const isForDir = ph.endsWith("/");
  const pwd = String(vars.PWD ?? "");
  // 对齐 Java Disks.appendPath：清理空白段与重复斜杠，并保留根目录。
  const joinPath = (base: string | undefined, subPath: string) => {
    const path = appendPath(base ?? "", subPath);
    const prefix = (base ?? subPath).startsWith("/") ? "/" : "";
    return (
      prefix +
      path.split("/").map((part) => part.trim()).filter(Boolean).join("/")
    );
  };

  if (!/^(\/|~|id:)/.test(ph)) {
    ph = joinPath(pwd, ph);
  }
  if (ph.startsWith("~/") || ph === "~") {
    const home = _isNil(vars.HOME) ? undefined : String(vars.HOME);
    ph = joinPath(home, ph.substring(1));
  } else if (ph.startsWith("./")) {
    ph = joinPath(pwd, ph.substring(1));
  }

  let re = applyEnv ? Tmpl.exec(ph, vars) : ph;
  if (re === ".") {
    re = pwd;
  } else if (re.endsWith("/.")) {
    re = re.substring(0, re.length - 2);
  }
  if (re.endsWith("id:")) {
    throw new Error(`Empty path 'id:' is not allowed: ${re}`);
  }
  return isForDir && !re.endsWith("/") ? re + "/" : re;
}

export function getObjContentFinger(obj: WnObj): WnObjContentFinger {
  let { id, len, sha1, mime, tp } = obj;
  return { id, len, sha1, mime, tp };
}

export function isObjContentEditable(obj: WnObj): boolean {
  if ("DIR" === obj.race) {
    return false;
  }
  let { mime = "" } = obj ?? {};
  return (
    /^text\//.test(mime) ||
    /^application\/(java|json5?|(x-)?javascript)/.test(mime)
  );
}

export type WnObjId = {
  homeId?: string;
  selfId: string;
};

export function parseObjId(id: string): WnObjId {
  let m = /^([^:]+):([^:]+)$/.exec(id);
  if (m) {
    return { homeId: m[1], selfId: m[2] };
  }
  return { selfId: id };
}

/**
 * 对于输入的路径，如果用的是单引号包裹，譬如 `'/path/to'`
 * 或者双引号包裹譬如 `"~/path/to"`，则会去掉包裹的引号。
 *
 * @param path 输入的路径
 * @returns 整理后的字符串
 */
export function unwrapObjPath(path: string): string {
  if (
    (path.startsWith("'") && path.endsWith("'")) ||
    (path.startsWith('"') && path.endsWith('"'))
  ) {
    return path.slice(1, -1);
  }
  return path;
}
