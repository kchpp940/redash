import { useCallback, useMemo } from "react";
import { useListDataSource, ListDataSourceOptions, UseListDataSourceResult } from "@/hooks/listDataSource";

export interface UseItemsListOptions<TItem = any> extends ListDataSourceOptions<TItem> {
  pageTitle?: string;
  currentPage?: string;
}

export interface UseItemsListResult<TItem = any> extends UseListDataSourceResult<TItem> {
  params: {
    currentPage?: string;
    pageTitle?: string;
    [key: string]: any;
  };
  isEmpty: boolean;
  totalItemsCount: number;
  pageItems: TItem[];
  searchTerm: string;
  selectedTags: string[];
  orderByField: string | null;
  orderByReverse: boolean;
  page: number;
  itemsPerPage: number;
  pageSizeOptions: number[];
}

export function useItemsList<TItem = any>(
  options: UseItemsListOptions<TItem>
): UseItemsListResult<TItem> {
  const { pageTitle, currentPage, ...listDataSourceOptions } = options;

  const listDataSource = useListDataSource<TItem>(listDataSourceOptions);

  const params = useMemo(
    () => ({
      currentPage,
      pageTitle,
    }),
    [currentPage, pageTitle]
  );

  return useMemo(
    () => ({
      ...listDataSource,
      params,
      isEmpty: listDataSource.isLoaded && listDataSource.items.length === 0,
      totalItemsCount: listDataSource.pagination.totalCount,
      pageItems: listDataSource.items,
      searchTerm: listDataSource.filters.searchTerm,
      selectedTags: listDataSource.filters.selectedTags,
      orderByField: listDataSource.sort.field,
      orderByReverse: listDataSource.sort.reverse,
      page: listDataSource.pagination.page,
      itemsPerPage: listDataSource.pagination.itemsPerPage,
    }),
    [listDataSource, params]
  );
}

export default useItemsList;
