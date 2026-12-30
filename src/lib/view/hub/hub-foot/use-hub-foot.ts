import { GlobalStatusApi, SessionStore } from "@site0/ti-walnut";
import { CssUtils, TipsApi, useValuePipe, Util } from "@site0/tijs";
import _forEach from "lodash/forEach";
import _isFunction from "lodash/isFunction";
import _omit from "lodash/omit";
import { FootValueContext, useHubFootTips } from "./use-hub-foot-tips";
import {
  DisplayFootPart,
  DisplayFootPartItem,
  FootPart,
  FootPartItem,
  WnHubFootProps,
} from "./wn-hub-foot-types";

/**
 * @name useHutFoot
 * @description 根据传入的属性构建并返回用于显示的底部部件数组。
 *
 * @param {WnHubFootProps} props 底部部件的属性，包含各个部件的配置信息。
 * @param {HubView} _hub_view Hub视图的实例，提供全局数据和会话数据。
 * @param {ComTipsApi} _tip_api 提示信息API，用于管理提示信息。
 *
 * @returns {DisplayFootPart[]} 用于显示的底部部件数组。
 *
 * @example
 * ```typescript
 * const footParts = useHutFoot(props, hubView, tipApi);
 * ```
 *
 * @remarks
 * 该函数主要负责将配置的底部部件转换为可直接用于渲染的格式。
 * 它会遍历 `props.parts` 中的每个部件，并调用 `buildPart` 函数来构建单个部件的显示信息。
 * 在构建过程中，会根据部件的类型进行特殊处理，例如选区和视图类型。
 * 对于每个部件中的 `items`，会调用 `build_item` 函数来构建单个条目的显示信息，并进行值的解释和格式化。
 */
export function useHutFoot(
  props: WnHubFootProps,
  _gb_sta: GlobalStatusApi,
  session: SessionStore,
  _tip_api: TipsApi,
  _tip_ids: number[]
): DisplayFootPart[] {
  //-----------------------------------------------

  //-----------------------------------------------
  // 准备上下文，用来渲染值和提示信息
  let ctx: FootValueContext = {
    G: _gb_sta.Data.value ?? {},
    session: session.data ?? {},
  };
  //-----------------------------------------------
  // 清空旧的 tip 记录
  if (_tip_ids.length > 0) {
    _tip_api.removeTip(..._tip_ids);
    _tip_ids.splice(0, _tip_ids.length);
  }
  //-----------------------------------------------
  let makeTip = useHubFootTips(props);
  //-----------------------------------------------
  function build_item(
    item: FootPartItem,
    index: number,
    partKey: string
  ): DisplayFootPartItem {
    // 准备返回值
    let re = {
      index,
      itemKey: `${partKey}-item-${index}`,
      ..._omit(item, "tip", "icon"),
    } as DisplayFootPartItem;

    // 准备 Icon
    if (_isFunction(item.icon)) {
      re.icon = item.icon(ctx);
    }
    // 直接指定了 icon
    else if (item.icon) {
      re.icon = item.icon;
    }

    // 获取返回值
    if (re.value) {
      re.value = Util.explainObj(ctx, re.value);
      re.rawValue = re.value;
    }

    // 格式化显示值
    if (re.value) {
      const pipe = useValuePipe(item);
      re.value = pipe(re.value);
    }

    // 记入提示信息
    let tip = makeTip(item.tip, ctx, re.value, re.rawValue);
    if (tip) {
      re.tipId = _tip_api.addTip(tip);
      _tip_ids.push(re.tipId);
    }

    return re;
  }
  //-----------------------------------------------
  function buildPart(part: FootPart, index: number): DisplayFootPart {
    let displayPart = {
      index,
      uniqKey: `part-${index}`,
      type: part.type || "default",
      text: part.text,
      suffix: part.suffix,
      style: CssUtils.mergeStyles(
        { justifyContent: part.align, flex: part.flex },
        part.style
      ),
      items: [],
    } as DisplayFootPart;

    // 准备 Icon
    if (_isFunction(part.icon)) {
      displayPart.icon = part.icon();
    }
    // 直接指定了 icon
    else if (part.icon) {
      displayPart.icon = part.icon;
    }

    // 特殊处理：选区
    if ("selection" == displayPart.type) {
      let val = [_gb_sta.Data.value.selectedRows ?? 0].join("");
      displayPart.items.push({
        index: 0,
        itemKey: `${displayPart.uniqKey}-item-0`,
        type: "text",
        text: "i18n:wn-hub-foot-selected",
        value: val,
        rawValue: val,
        action: part.action,
      });
    }
    // 特殊处理：视图
    else if ("view" == displayPart.type) {
      let val = _gb_sta.Data.value.viewName ?? "---";
      displayPart.items.push({
        index: 0,
        itemKey: `${displayPart.uniqKey}-item-0`,
        type: "text",
        value: val,
        rawValue: val,
        action: part.action,
      });
    }
    // 通用处理
    if (part.items) {
      for (let i = 0; i < part.items.length; i++) {
        displayPart.items.push(
          build_item(part.items[i], i, displayPart.uniqKey)
        );
      }
    }

    return displayPart;
  } // buildPart
  //-----------------------------------------------
  // 准备构建返回值
  //-----------------------------------------------
  const parts: DisplayFootPart[] = [];
  _forEach(props.parts, (fp, index) => {
    parts.push(buildPart(fp, index));
  });
  return parts;
}
