import React, { useCallback, useEffect, useMemo } from "react";
import cx from "classnames";

import routeWithUserSession from "@/components/ApplicationArea/routeWithUserSession";
import Link from "@/components/Link";
import PageHeader from "@/components/PageHeader";
import Paginator from "@/components/Paginator";
import DynamicComponent from "@/components/DynamicComponent";
import { QueryTagsControl } from "@/components/tags-control/TagsControl";
import SchedulePhrase from "@/components/queries/SchedulePhrase";

import useItemsListExtraActions from "@/components/items-list/hooks/useItemsListExtraActions";

import * as Sidebar from "@/components/items-list/components/Sidebar";
import ItemsTable, { Columns } from "@/components/items-list/components/ItemsTable";

import Layout from "@/components/layouts/ContentWithSidebar";

import { Query } from "@/services/query";
import { axios } from "@/services/axios";
import { clientConfig, currentUser } from "@/services/auth";
import routes from "@/services/routes";

import { useListDataSource } from "@/hooks/listDataSource";
import { useListUrlSync } from "@/hooks/useListUrlSync";

import QueriesListEmptyState from "./QueriesListEmptyState";

import "./queries-list.css";

const sidebarMenu = [
  {
    key: "all",
    href: "queries",
    title: "All Queries",
    icon: () => <Sidebar.MenuIcon icon="fa fa-code" />,
  },
  {
    key: "my",
    href: "queries/my",
    title: "My Queries",
    icon: () => <Sidebar.ProfileImage user={currentUser} />,
  },
  {
    key: "favorites",
    href: "queries/favorites",
    title: "Favorites",
    icon: () => <Sidebar.MenuIcon icon="fa fa-star" />,
  },
  {
    key: "archive",
    href: "queries/archive",
    title: "Archived",
    icon: () => <Sidebar.MenuIcon icon="fa fa-archive" />,
  },
];

const listColumns = [
  Columns.favorites({ className: "p-r-0" }),
  Columns.custom.sortable(
    (text, item) => (
      <React.Fragment>
        <Link className="table-main-title" href={"queries/" + item.id}>
          {item.name}
        </Link>
        <QueryTagsControl className="d-block" tags={item.tags} isDraft={item.is_draft} isArchived={item.is_archived} />
      </React.Fragment>
    ),
    {
      title: "Name",
      field: "name",
      width: null,
    }
  ),
  Columns.custom((text, item) => item.user.name, { title: "Created By", width: "1%" }),
  Columns.dateTime.sortable({ title: "Created At", field: "created_at", width: "1%" }),
  Columns.dateTime.sortable({
    title: "Last Executed At",
    field: "retrieved_at",
    orderByField: "executed_at",
    width: "1%",
  }),
  Columns.custom.sortable((text, item) => <SchedulePhrase schedule={item.schedule} isNew={item.isNew()} />, {
    title: "Refresh Schedule",
    field: "schedule",
    width: "1%",
  }),
];

function QueriesListExtraActions(props) {
  return <DynamicComponent name="QueriesList.Actions" {...props} />;
}

function createItemsListController(listDataSource, extraParams) {
  return {
    ...listDataSource,
    params: extraParams,
    pageItems: listDataSource.items,
    selectedTags: listDataSource.filters.selectedTags,
    updateSelectedTags: listDataSource.updateTags,
    searchTerm: listDataSource.filters.searchTerm,
    orderByField: listDataSource.sort.field || undefined,
    orderByReverse: listDataSource.sort.reverse,
    toggleSorting: listDataSource.toggleSort,
    setSorting: listDataSource.setSort,
    page: listDataSource.pagination.page,
    itemsPerPage: listDataSource.pagination.itemsPerPage,
    totalItemsCount: listDataSource.pagination.totalCount,
    updatePagination: ({ page, itemsPerPage }) => {
      if (page !== undefined) {
        listDataSource.updatePage(page);
      }
      if (itemsPerPage !== undefined) {
        listDataSource.updateItemsPerPage(itemsPerPage);
      }
    },
    handleError: (error) => {
      console.error("List error:", error);
    },
  };
}

function QueriesList({ currentPage = "all", orderByField = "created_at", pageTitle = "Queries" }) {
  const getEndpoint = useCallback(() => {
    switch (currentPage) {
      case "my":
        return "api/queries/my";
      case "favorites":
        return "api/queries/favorites";
      case "archive":
        return "api/queries/archive";
      default:
        return "api/queries";
    }
  }, [currentPage]);

  const listDataSource = useListDataSource({
    fetchFn: (params) => axios.get(getEndpoint(), { params }),
    processItem: (item) => new Query(item),
    processResponse: (response) => ({
      results: response?.results || [],
      count: response?.count || 0,
    }),
    isServerSidePagination: true,
    isServerSideFTS: !clientConfig.multiByteSearchEnabled,
    defaultSort: {
      field: orderByField || "created_at",
      reverse: true,
    },
    extraParams: { pageKey: currentPage },
  });

  const controller = useMemo(
    () =>
      createItemsListController(listDataSource, {
        currentPage,
        pageTitle,
      }),
    [listDataSource, currentPage, pageTitle]
  );

  const updateSearch = useCallback(
    (searchTerm) => {
      listDataSource.updateSearch(searchTerm, { isServerSideFTS: !clientConfig.multiByteSearchEnabled });
    },
    [listDataSource]
  );

  const handleSyncFromUrl = useCallback(
    (params) => {
      if (params.searchTerm !== undefined) {
        listDataSource.updateSearch(params.searchTerm, { isServerSideFTS: !clientConfig.multiByteSearchEnabled });
      }
      if (params.orderField !== undefined || params.orderReverse !== undefined) {
        const field = params.orderField !== undefined ? params.orderField : listDataSource.sort.field;
        const reverse = params.orderReverse !== undefined ? params.orderReverse : listDataSource.sort.reverse;
        if (field) {
          listDataSource.setSort(field, reverse);
        }
      }
      if (params.page !== undefined) {
        listDataSource.updatePage(params.page);
      }
      if (params.pageSize !== undefined) {
        listDataSource.updateItemsPerPage(params.pageSize);
      }
    },
    [listDataSource]
  );

  useListUrlSync({
    page: listDataSource.pagination.page,
    pageSize: listDataSource.pagination.itemsPerPage,
    orderField: listDataSource.sort.field,
    orderReverse: listDataSource.sort.reverse,
    searchTerm: listDataSource.filters.searchTerm,
    onSyncFromUrl: handleSyncFromUrl,
  });

  let usedListColumns = listColumns;
  if (currentPage === "favorites") {
    usedListColumns = [
      ...usedListColumns,
      Columns.dateTime.sortable({ title: "Starred At", field: "starred_at", width: "1%" }),
    ];
  }

  const {
    areExtraActionsAvailable,
    listColumns: tableColumns,
    Component: ExtraActionsComponent,
    selectedItems,
  } = useItemsListExtraActions(controller, usedListColumns, QueriesListExtraActions);

  return (
    <div className="page-queries-list">
      <div className="container">
        <PageHeader
          title={pageTitle}
          actions={
            currentUser.hasPermission("create_query") ? (
              <Link.Button block type="primary" href="queries/new">
                <i className="fa fa-plus m-r-5" aria-hidden="true" />
                New Query
              </Link.Button>
            ) : null
          }
        />
        <Layout>
          <Layout.Sidebar className="m-b-0">
            <Sidebar.SearchInput
              placeholder="Search Queries..."
              label="Search queries"
              value={listDataSource.filters.searchTerm}
              onChange={updateSearch}
            />
            <Sidebar.Menu items={sidebarMenu} selected={currentPage} />
            <Sidebar.Tags url="api/queries/tags" onChange={listDataSource.updateTags} showUnselectAll />
          </Layout.Sidebar>
          <Layout.Content>
            {listDataSource.isLoaded && listDataSource.isEmpty ? (
              <QueriesListEmptyState
                page={currentPage}
                searchTerm={listDataSource.filters.searchTerm}
                selectedTags={listDataSource.filters.selectedTags}
              />
            ) : (
              <React.Fragment>
                <div className={cx({ "m-b-10": areExtraActionsAvailable })}>
                  <ExtraActionsComponent selectedItems={selectedItems} />
                </div>
                <div className="bg-white tiled table-responsive">
                  <ItemsTable
                    items={listDataSource.items}
                    loading={!listDataSource.isLoaded}
                    columns={tableColumns}
                    orderByField={listDataSource.sort.field || undefined}
                    orderByReverse={listDataSource.sort.reverse}
                    toggleSorting={listDataSource.toggleSort}
                    setSorting={listDataSource.setSort}
                  />
                  <Paginator
                    showPageSizeSelect
                    totalCount={listDataSource.pagination.totalCount}
                    pageSize={listDataSource.pagination.itemsPerPage}
                    onPageSizeChange={(itemsPerPage) => listDataSource.updateItemsPerPage(itemsPerPage)}
                    page={listDataSource.pagination.page}
                    onChange={(page) => listDataSource.updatePage(page)}
                  />
                </div>
              </React.Fragment>
            )}
          </Layout.Content>
        </Layout>
      </div>
    </div>
  );
}

routes.register(
  "Queries.List",
  routeWithUserSession({
    path: "/queries",
    title: "Queries",
    render: (pageProps) => <QueriesList {...pageProps} currentPage="all" pageTitle="Queries" />,
  })
);
routes.register(
  "Queries.Favorites",
  routeWithUserSession({
    path: "/queries/favorites",
    title: "Favorite Queries",
    render: (pageProps) => (
      <QueriesList {...pageProps} currentPage="favorites" orderByField="starred_at" pageTitle="Favorite Queries" />
    ),
  })
);
routes.register(
  "Queries.Archived",
  routeWithUserSession({
    path: "/queries/archive",
    title: "Archived Queries",
    render: (pageProps) => <QueriesList {...pageProps} currentPage="archive" pageTitle="Archived Queries" />,
  })
);
routes.register(
  "Queries.My",
  routeWithUserSession({
    path: "/queries/my",
    title: "My Queries",
    render: (pageProps) => <QueriesList {...pageProps} currentPage="my" pageTitle="My Queries" />,
  })
);

export default QueriesList;
