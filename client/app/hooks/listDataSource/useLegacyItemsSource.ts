import { useCallback, useMemo } from "react";
import { useListDataSource, UseListDataSourceResult } from "@/hooks/listDataSource";

export interface LegacyItemsSourceOptions {
  getRequest?: (params: any, context: any) => any;
  doRequest: (request: any, context: any) => Promise<any>;
  processResults?: (results: any[], context: any) => any[];
  isPlainList?: boolean;
  sortByIteratees?: { [fieldName: string]: (a: any) => number | string };
  defaultState?: {
    page?: number;
    itemsPerPage?: number;
    orderByField?: string;
    orderByReverse?: boolean;
    searchTerm?: string;
    selectedTags?: string[];
  };
  getCallbackContext?: () => any;
  onBeforeUpdate?: (state: any, context: any) => Promise<void>;
  onAfterUpdate?: (state: any, context: any) => Promise<void>;
  onError?: (error: Error) => void;
}

export interface LegacyItemsSourceResult {
  state: {
    page: number;
    itemsPerPage: number;
    orderByField: string | null;
    orderByReverse: boolean;
    searchTerm: string;
    selectedTags: string[];
    totalCount: number;
    pageItems: any[];
    allItems: any[];
    params: { [key: string]: any };
  };
  isLoaded: boolean;
  isEmpty: boolean;
  isLoading: boolean;
  error: Error | null;
  updatePagination: (options: { page?: number; itemsPerPage?: number }) => Promise<void>;
  toggleSorting: (orderByField: string) => Promise<void>;
  setSorting: (orderByField: string, orderByReverse: boolean) => Promise<void>;
  updateSearch: (searchTerm: string, options?: { isServerSideFTS?: boolean }) => Promise<void>;
  updateSelectedTags: (selectedTags: string[]) => Promise<void>;
  update: () => Promise<void>;
  handleError: (error: Error) => void;
}

export function useLegacyItemsSource(options: LegacyItemsSourceOptions): LegacyItemsSourceResult {
  const {
    getRequest,
    doRequest,
    processResults,
    isPlainList = false,
    sortByIteratees,
    defaultState,
    getCallbackContext,
    onBeforeUpdate,
    onAfterUpdate,
    onError,
  } = options;

  const listDataSource = useListDataSource<any>({
    fetchFn: async (params) => {
      const context = getCallbackContext ? getCallbackContext() : {};

      if (onBeforeUpdate) {
        await onBeforeUpdate(params, context);
      }

      const request = getRequest ? getRequest(params, context) : params;
      const response = await doRequest(request, context);

      const results = Array.isArray(response)
        ? response
        : response?.results || [];
      const count = response?.count ?? results.length;

      if (onAfterUpdate) {
        await onAfterUpdate({ results, count }, context);
      }

      return { results, count };
    },
    processItem: (item, index) => {
      if (processResults) {
        const context = getCallbackContext ? getCallbackContext() : {};
        const processed = processResults([item], context);
        return processed[0] || item;
      }
      return item;
    },
    processResponse: (response) => ({
      results: Array.isArray(response) ? response : response?.results || [],
      count: response?.count || 0,
    }),
    isServerSidePagination: !isPlainList,
    isServerSideFTS: false,
    sortByIteratees,
    defaultSort: {
      field: defaultState?.orderByField || "created_at",
      reverse: defaultState?.orderByReverse !== false,
    },
    defaultItemsPerPage: defaultState?.itemsPerPage || 20,
  });

  const updatePagination = useCallback(
    async ({ page, itemsPerPage }: { page?: number; itemsPerPage?: number }) => {
      if (page !== undefined) {
        await listDataSource.updatePage(page);
      }
      if (itemsPerPage !== undefined) {
        await listDataSource.updateItemsPerPage(itemsPerPage);
      }
    },
    [listDataSource]
  );

  const toggleSorting = useCallback(
    async (orderByField: string) => {
      await listDataSource.toggleSort(orderByField);
    },
    [listDataSource]
  );

  const setSorting = useCallback(
    async (orderByField: string, orderByReverse: boolean) => {
      await listDataSource.setSort(orderByField, orderByReverse);
    },
    [listDataSource]
  );

  const updateSearch = useCallback(
    async (searchTerm: string, options?: { isServerSideFTS?: boolean }) => {
      await listDataSource.updateSearch(searchTerm, options);
    },
    [listDataSource]
  );

  const updateSelectedTags = useCallback(
    async (selectedTags: string[]) => {
      await listDataSource.updateTags(selectedTags);
    },
    [listDataSource]
  );

  const update = useCallback(async () => {
    await listDataSource.refresh();
  }, [listDataSource]);

  const handleError = useCallback(
    (error: Error) => {
      if (onError) {
        onError(error);
      }
    },
    [onError]
  );

  return {
    state: {
      page: listDataSource.pagination.page,
      itemsPerPage: listDataSource.pagination.itemsPerPage,
      orderByField: listDataSource.sort.field,
      orderByReverse: listDataSource.sort.reverse,
      searchTerm: listDataSource.filters.searchTerm,
      selectedTags: listDataSource.filters.selectedTags,
      totalCount: listDataSource.pagination.totalCount,
      pageItems: listDataSource.items,
      allItems: listDataSource.allItems,
      params: {},
    },
    isLoaded: listDataSource.isLoaded,
    isEmpty: listDataSource.isEmpty,
    isLoading: listDataSource.isLoading,
    error: listDataSource.error,
    updatePagination,
    toggleSorting,
    setSorting,
    updateSearch,
    updateSelectedTags,
    update,
    handleError,
  };
}

export default useLegacyItemsSource;
