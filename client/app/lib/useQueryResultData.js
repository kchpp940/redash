import { useMemo } from "react";
import { get, invoke } from "lodash";
import { computeColumnProfiles } from "@redash/viz/lib";

function getQueryResultData(queryResult, queryResultStatus = null) {
  const columns = invoke(queryResult, "getColumns") || [];
  const rows = invoke(queryResult, "getData") || [];
  // Use query result id as part of the cache key so that different query executions
  // (or different queries with same column structure) are cached independently.
  const queryResultId = get(queryResult, "query_result.id", null);
  const cacheKey = queryResultId ? `qr:${queryResultId}` : undefined;
  return {
    status: queryResultStatus || invoke(queryResult, "getStatus") || null,
    columns,
    rows,
    filters: invoke(queryResult, "getFilters") || [],
    updatedAt: invoke(queryResult, "getUpdatedAt") || null,
    retrievedAt: get(queryResult, "query_result.retrieved_at", null),
    truncated: invoke(queryResult, "getTruncated") || null,
    log: invoke(queryResult, "getLog") || [],
    error: invoke(queryResult, "getError") || null,
    runtime: invoke(queryResult, "getRuntime") || null,
    metadata: get(queryResult, "query_result.data.metadata", {}),
    columnProfiles: computeColumnProfiles(columns, rows, { cacheKey }),
  };
}

export default function useQueryResultData(queryResult) {
  // make sure it re-executes when queryResult status changes
  const queryResultStatus = invoke(queryResult, "getStatus");
  return useMemo(() => getQueryResultData(queryResult, queryResultStatus), [queryResult, queryResultStatus]);
}
