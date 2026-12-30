import _isNumber from "lodash/isNumber";
import { SqlLimit, SqlPager, SqlQuery } from "@site0/ti-walnut";

export function updatePager(pager: SqlPager, update: Partial<SqlPager>) {
  let { pageNumber, pageSize, totalCount } = update;
  if (_isNumber(pageNumber)) {
    pager.pageNumber = pageNumber;
  }
  if (_isNumber(pageSize)) {
    pager.pageSize = pageSize;
  }
  if (_isNumber(totalCount)) {
    updatePagerTotal(pager, totalCount);
  }
}

export function getQueryLimit(query: SqlQuery): SqlLimit {
  if (_isNumber(query.limit) && query.limit > 0) {
    return {
      limit: query.limit,
      skip: query.skip ?? 0,
    };
  }
  if (query.pager) {
    return pagerToLimit(query.pager);
  }
  return {
    limit: 10,
    skip: 0,
  };
}

function pagerToLimit(pager: SqlPager): SqlLimit {
  return {
    limit: pager.pageSize,
    skip: Math.max(0, pager.pageSize * (pager.pageNumber - 1)),
  };
}

export function updatePagerTotal(pager: SqlPager, total: number) {
  pager.totalCount = total;
  pager.pageCount = Math.ceil(total / pager.pageSize);
}
