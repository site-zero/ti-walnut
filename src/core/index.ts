import _get from "lodash/get";
import _set from "lodash/set";
import * as Wn from './wn';

//
// 为浏览器环境，做的引入索引
//

const G = globalThis;
if (!_get(G, 'Wn')) {
  _set(G, 'Wn', Wn);
}

export * from './wn';
