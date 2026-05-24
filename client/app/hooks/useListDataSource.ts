import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { debounce, isFunction, isString } from "lodash";

export type SortDirection = "asc" | "desc";

export type ListFilterType = "all" | "favorites" | "archive" | "my" | string;

export interface ListSortConfig {
  field: string | null;
  reverse: boolean;
}

export interface ListPaginationConfig {
  page: number;
  itemsPerPage: number;
  totalCount: number;
}

export interface ListFiltersConfig {
  searchTerm: string;
  selectedTags: string[];
  filterType: ListFilterType;
  isFavorite: boolean;
  isArchived: boolean;
}

export interface ListRequestParams {
  page?: number;
  page_size?: number;
  order?: string;
  q?: string;
  tags?: string[];
  [key: string]: any;
}

export interface ListDataSourceOptions<TItem = any, TApiResponse = any> {
  fetchFn: (params: ListRequestParams) => Promise<TApiResponse>;
  processItem?: (item: any, index: number) => TItem;
  processResponse?: (response: TApiResponse) => { results: any[]; count: number };
  isServerSidePagination?: boolean;
  isServerSideFTS?: boolean;
  sortByIteratees?: { [fieldName: string]: (a: TItem) => number | string };
  defaultSort?: ListSortConfig;
  defaultItemsPerPage?: number;
  extraParams?: Record<string, any>;
}

export interface ListDataSourceState<TItem = any> {
  items: TItem[];
  allItems: TItem[];
  isLoading: boolean;
  isLoaded: boolean;
  isEmpty: boolean;
  error: Error | null;
  pagination: ListPaginationConfig;
  sort: ListSortConfig;
  filters: ListFiltersConfig;
  pageSizeOptions: number[];
}

export interface ListDataSourceActions {
  fetchData: (changes?: Partial<ListRequestParams>) => Promise<void>;
  updateSearch: (searchTerm: string, options?: { isServerSideFTS?: boolean }) => Promise<void>;
  updateTags: (selectedTags: string[]) => Promise<void>;
  toggleSort: (field: string) => Promise<void>;
  setSort: (field: string, reverse: boolean) => Promise<void>;
  updatePage: (page: number) => Promise<void>;
  updateItemsPerPage: (itemsPerPage: number) => Promise<void>;
  updateFilterType: (filterType: ListFilterType) => Promise<void>;
  refresh: () => Promise<void>;
  reset: () => void;
}

export type UseListDataSourceResult<TItem = any> = ListDataSourceState<TItem> & ListDataSourceActions;

const ORDER_BY_REVERSE = "-";

function compileOrder(field: string | null, reverse: boolean): string | null {
  if (!field) {
    return null;
  }
  return reverse ? ORDER_BY_REVERSE + field : field;
}

function parseOrder(compiled: string): { field: string | null; reverse: boolean } {
  const reverse = compiled.startsWith(ORDER_BY_REVERSE);
  const field = reverse ? compiled.substring(1) : compiled;
  return { field: field !== "" ? field : null, reverse };
}

function getDefaultPageSizeOptions(): number[] {
  try {
    const { clientConfig } = require("@/services/auth");
    return clientConfig.pageSizeOptions || [10, 20, 50, 100];
  } catch {
    return [10, 20, 50, 100];
  }
}

function getDefaultPageSize(): number {
  try {
    const { clientConfig } = require("@/services/auth");
    return clientConfig.pageSize || 20;
  } catch {
    return 20;
  }
}

export function useListDataSource<TItem = any, TApiResponse = any>(
  options: ListDataSourceOptions<TItem, TApiResponse>
): UseListDataSourceResult<TItem> {
  const {
    fetchFn,
    processItem,
    processResponse,
    isServerSidePagination = true,
    isServerSideFTS = false,
    sortByIteratees,
    defaultSort,
    defaultItemsPerPage,
    extraParams = {},
  } = options;

  const optionsRef = useRef(options);
  optionsRef.current = options;

  const [pagination, setPagination] = useState<ListPaginationConfig>({
    page: 1,
    itemsPerPage: defaultItemsPerPage || getDefaultPageSize(),
    totalCount: 0,
  });

  const [sort, setSort] = useState<ListSortConfig>({
    field: defaultSort?.field || "created_at",
    reverse: defaultSort?.reverse !== false,
  });

  const [filters, setFilters] = useState<ListFiltersConfig>({
    searchTerm: "",
    selectedTags: [],
    filterType: "all",
    isFavorite: false,
    isArchived: false,
  });

  const [items, setItems] = useState<TItem[]>([]);
  const [allItems, setAllItems] = useState<TItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const fetchTokenRef = useRef(0);
  const savedSortFieldRef = useRef<string | null>(defaultSort?.field || "created_at");
  const allItemsCacheRef = useRef<TItem[]>([]);

  const pageSizeOptions = useMemo(() => getDefaultPageSizeOptions(), []);

  const buildRequestParams = useCallback(
    (overrides: Partial<ListRequestParams> = {}): ListRequestParams => {
      const params: ListRequestParams = {
        ...extraParams,
      };

      if (isServerSidePagination) {
        params.page = pagination.page;
        params.page_size = pagination.itemsPerPage;
      }

      if (isServerSidePagination) {
        params.order = compileOrder(sort.field, sort.reverse) || undefined;
      }

      if (isString(filters.searchTerm) && filters.searchTerm !== "") {
        params.q = filters.searchTerm;
      }

      if (filters.selectedTags.length > 0) {
        params.tags = filters.selectedTags;
      }

      return { ...params, ...overrides };
    },
    [pagination, sort, filters, isServerSidePagination, extraParams]
  );

  const sortItems = useCallback(
    (itemsToSort: TItem[]): TItem[] => {
      if (!sort.field) {
        return itemsToSort;
      }

      const customIteratee = sortByIteratees && sortByIteratees[sort.field];

      let sorted = [...itemsToSort];

      if (customIteratee) {
        sorted = sorted.sort((a, b) => {
          const valueA = customIteratee(a);
          const valueB = customIteratee(b);
          if (valueA < valueB) return -1;
          if (valueA > valueB) return 1;
          return 0;
        });
      } else {
        sorted = sorted.sort((a: any, b: any) => {
          const valueA = a[sort.field!];
          const valueB = b[sort.field!];
          if (valueA == null) return 1;
          if (valueB == null) return -1;
          if (valueA < valueB) return -1;
          if (valueA > valueB) return 1;
          return 0;
        });
      }

      if (sort.reverse) {
        sorted.reverse();
      }

      return sorted;
    },
    [sort, sortByIteratees]
  );

  const paginateItems = useCallback(
    (itemsToPaginate: TItem[]): TItem[] => {
      const first = pagination.itemsPerPage * (pagination.page - 1);
      const last = first + pagination.itemsPerPage;
      return itemsToPaginate.slice(first, last);
    },
    [pagination]
  );

  const processItems = useCallback(
    (results: any[]): TItem[] => {
      if (isFunction(processItem)) {
        return results.map((item, index) => processItem!(item, index));
      }
      return results as TItem[];
    },
    [processItem]
  );

  const fetchData = useCallback(
    async (changes: Partial<ListRequestParams> = {}) => {
      const fetchToken = ++fetchTokenRef.current;
      setIsLoading(true);
      setError(null);

      try {
        const params = buildRequestParams(changes);
        const response = await fetchFn(params);

        if (fetchToken !== fetchTokenRef.current) {
          return;
        }

        let results: any[];
        let count: number;

        if (isFunction(processResponse)) {
          const processed = processResponse(response);
          results = processed.results;
          count = processed.count;
        } else if (Array.isArray(response)) {
          results = response;
          count = response.length;
        } else if (response && Array.isArray((response as any).results)) {
          results = (response as any).results;
          count = (response as any).count ?? results.length;
        } else {
          results = [];
          count = 0;
        }

        const processedItems = processItems(results);

        if (isServerSidePagination) {
          setItems(processedItems);
          setAllItems([]);
          setPagination((prev) => ({ ...prev, totalCount: count }));
        } else {
          allItemsCacheRef.current = processedItems;
          const sorted = sortItems(processedItems);
          setAllItems(sorted);
          setItems(paginateItems(sorted));
          setPagination((prev) => ({ ...prev, totalCount: sorted.length }));
        }

        setIsLoaded(true);
      } catch (err) {
        if (fetchToken !== fetchTokenRef.current) {
          return;
        }
        setError(err as Error);
        setIsLoaded(true);
      } finally {
        if (fetchToken === fetchTokenRef.current) {
          setIsLoading(false);
        }
      }
    },
    [fetchFn, buildRequestParams, processResponse, processItems, sortItems, paginateItems, isServerSidePagination]
  );

  const debouncedFetch = useMemo(
    () =>
      debounce(async (searchTerm: string, options?: { isServerSideFTS?: boolean }) => {
        setFilters((prev) => {
          const newFilters = { ...prev, searchTerm };

          if (searchTerm === "" || !options?.isServerSideFTS) {
            setSort((prevSort) => ({ ...prevSort, field: savedSortFieldRef.current }));
          } else {
            setSort((prevSort) => ({ ...prevSort, field: null }));
          }

          return newFilters;
        });

        setPagination((prev) => ({ ...prev, page: 1 }));
        await fetchData();
      }, 200),
    [fetchData]
  );

  const updateSearch = useCallback(
    async (searchTerm: string, options?: { isServerSideFTS?: boolean }) => {
      await debouncedFetch(searchTerm, options);
    },
    [debouncedFetch]
  );

  const updateTags = useCallback(
    async (selectedTags: string[]) => {
      setFilters((prev) => ({ ...prev, selectedTags }));
      setPagination((prev) => ({ ...prev, page: 1 }));
      await fetchData();
    },
    [fetchData]
  );

  const toggleSort = useCallback(
    async (field: string) => {
      if (!isString(field) || field === "") {
        return;
      }

      setSort((prev) => {
        let newField: string | null = field;
        let newReverse = false;

        if (field === prev.field) {
          newField = prev.field;
          newReverse = !prev.reverse;
        }

        savedSortFieldRef.current = newField;

        return { field: newField, reverse: newReverse };
      });

      await fetchData();
    },
    [fetchData]
  );

  const setSortState = useCallback(
    async (field: string, reverse: boolean) => {
      setSort((prev) => ({ ...prev, field, reverse }));
      savedSortFieldRef.current = field;
      await fetchData();
    },
    [fetchData]
  );

  const updatePage = useCallback(
    async (page: number) => {
      if (isServerSidePagination) {
        setPagination((prev) => ({ ...prev, page: Math.max(1, page) }));
        await fetchData();
      } else {
        setPagination((prev) => ({ ...prev, page: Math.max(1, page) }));
        setItems(paginateItems(allItemsCacheRef.current));
      }
    },
    [fetchData, paginateItems, isServerSidePagination]
  );

  const updateItemsPerPage = useCallback(
    async (itemsPerPage: number) => {
      setPagination((prev) => ({ ...prev, itemsPerPage: Math.max(1, itemsPerPage), page: 1 }));
      if (isServerSidePagination) {
        await fetchData();
      } else {
        setItems(paginateItems(allItemsCacheRef.current));
      }
    },
    [fetchData, paginateItems, isServerSidePagination]
  );

  const updateFilterType = useCallback(
    async (filterType: ListFilterType) => {
      setFilters((prev) => ({
        ...prev,
        filterType,
        isFavorite: filterType === "favorites",
        isArchived: filterType === "archive",
      }));
      setPagination((prev) => ({ ...prev, page: 1 }));
      await fetchData();
    },
    [fetchData]
  );

  const refresh = useCallback(async () => {
    await fetchData();
  }, [fetchData]);

  const reset = useCallback(() => {
    setPagination({
      page: 1,
      itemsPerPage: defaultItemsPerPage || getDefaultPageSize(),
      totalCount: 0,
    });
    setSort({
      field: defaultSort?.field || "created_at",
      reverse: defaultSort?.reverse !== false,
    });
    setFilters({
      searchTerm: "",
      selectedTags: [],
      filterType: "all",
      isFavorite: false,
      isArchived: false,
    });
    setItems([]);
    setAllItems([]);
    setIsLoaded(false);
    setError(null);
  }, [defaultSort, defaultItemsPerPage]);

  useEffect(() => {
    fetchData();
    return () => {
      debouncedFetch.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    items,
    allItems,
    isLoading,
    isLoaded,
    isEmpty: isLoaded && items.length === 0,
    error,
    pagination,
    sort,
    filters,
    pageSizeOptions,
    fetchData,
    updateSearch,
    updateTags,
    toggleSort,
    setSort: setSortState,
    updatePage,
    updateItemsPerPage,
    updateFilterType,
    refresh,
    reset,
  };
}

export default useListDataSource;
