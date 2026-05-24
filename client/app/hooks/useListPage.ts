import { useCallback, useEffect } from "react";
import location from "@/services/location";
import { useListDataSource, ListDataSourceOptions, UseListDataSourceResult, ListSortConfig } from "./useListDataSource";

export interface ListPageConfig<TItem = any> {
  endpoint: string;
  pageKey: string;
  defaultSort?: ListSortConfig;
  defaultItemsPerPage?: number;
  isServerSidePagination?: boolean;
  isServerSideFTS?: boolean;
  processItem?: (item: any, index: number) => TItem;
  sortByIteratees?: { [fieldName: string]: (a: TItem) => number | string };
}

export interface UseListPageResult<TItem = any> extends UseListDataSourceResult<TItem> {
  syncUrlState: () => void;
}

export function useListPage<TItem = any>(config: ListPageConfig<TItem>): UseListPageResult<TItem> {
  const {
    endpoint,
    pageKey,
    defaultSort,
    defaultItemsPerPage,
    isServerSidePagination = true,
    isServerSideFTS = false,
    processItem,
    sortByIteratees,
  } = config;

  const { axios } = require("@/services/axios") as { axios: import("axios").AxiosInstance };

  const listDataSource = useListDataSource<TItem>({
    fetchFn: (params) => axios.get(endpoint, { params }),
    processItem,
    processResponse: (response: any) => ({
      results: response?.results || [],
      count: response?.count || 0,
    }),
    isServerSidePagination,
    isServerSideFTS,
    sortByIteratees,
    defaultSort,
    defaultItemsPerPage,
    extraParams: { pageKey },
  });

  const syncUrlState = useCallback(() => {
    const params = location.search;
    const searchTerm = params.q || "";

    const defaultOrderBy =
      searchTerm !== "" ? "" : defaultSort ? `${defaultSort.reverse ? "-" : ""}${defaultSort.field || ""}` : "";

    location.setSearch(
      {
        page: listDataSource.pagination.page,
        page_size: listDataSource.pagination.itemsPerPage,
        order: listDataSource.sort.field
          ? listDataSource.sort.reverse
            ? `-${listDataSource.sort.field}`
            : listDataSource.sort.field
          : null,
        q: searchTerm !== "" ? searchTerm : null,
      },
      true
    );
  }, [listDataSource.pagination, listDataSource.sort, defaultSort]);

  useEffect(() => {
    const unlisten = location.listen(() => {
      const params = location.search;
      const searchTerm = params.q || "";

      if (searchTerm !== listDataSource.filters.searchTerm) {
        listDataSource.updateSearch(searchTerm);
      }
    });

    return () => unlisten();
  }, [listDataSource]);

  return {
    ...listDataSource,
    syncUrlState,
  };
}

export default useListPage;
