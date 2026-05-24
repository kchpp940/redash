import { useEffect, useRef } from "react";
import location from "@/services/location";
import { compileOrder, parseOrder } from "./useListDataSource";

export interface ListUrlSyncOptions {
  page: number;
  pageSize: number;
  orderField: string | null;
  orderReverse: boolean;
  searchTerm: string;
  onSyncFromUrl: (params: {
    page?: number;
    pageSize?: number;
    orderField?: string | null;
    orderReverse?: boolean;
    searchTerm?: string;
  }) => void;
}

export function useListUrlSync({
  page,
  pageSize,
  orderField,
  orderReverse,
  searchTerm,
  onSyncFromUrl,
}: ListUrlSyncOptions) {
  const isInitialSyncRef = useRef(true);
  const previousLocationRef = useRef<string>("");

  useEffect(() => {
    if (isInitialSyncRef.current) {
      isInitialSyncRef.current = false;
      return;
    }

    try {
      location.setSearch(
        {
          page,
          page_size: pageSize,
          order: compileOrder(orderField, orderReverse),
          q: searchTerm !== "" ? searchTerm : null,
        },
        true
      );
    } catch {
      // ignore
    }
  }, [page, pageSize, orderField, orderReverse, searchTerm]);

  useEffect(() => {
    const unlistenLocationChanges = location.listen((currentLocation, action) => {
      if (action === "PUSH") {
        const currentUrl = currentLocation.url;
        if (currentUrl === previousLocationRef.current) {
          return;
        }
        previousLocationRef.current = currentUrl;

        const params = currentLocation.search;
        const syncParams: {
          page?: number;
          pageSize?: number;
          orderField?: string | null;
          orderReverse?: boolean;
          searchTerm?: string;
        } = {};

        if (params.page) {
          const parsedPage = parseInt(params.page, 10);
          if (!isNaN(parsedPage) && parsedPage !== page) {
            syncParams.page = parsedPage;
          }
        }

        if (params.page_size) {
          const parsedPageSize = parseInt(params.page_size, 10);
          if (!isNaN(parsedPageSize) && parsedPageSize !== pageSize) {
            syncParams.pageSize = parsedPageSize;
          }
        }

        if (params.order) {
          const parsed = parseOrder(params.order);
          if (parsed.field !== orderField || parsed.reverse !== orderReverse) {
            syncParams.orderField = parsed.field;
            syncParams.orderReverse = parsed.reverse;
          }
        }

        const urlSearchTerm = params.q || "";
        if (urlSearchTerm !== searchTerm) {
          syncParams.searchTerm = urlSearchTerm;
        }

        if (Object.keys(syncParams).length > 0) {
          onSyncFromUrl(syncParams);
        }
      }
    });

    return () => {
      unlistenLocationChanges();
    };
  }, [page, pageSize, orderField, orderReverse, searchTerm, onSyncFromUrl]);
}

export default useListUrlSync;
