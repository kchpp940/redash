import React, { useCallback, useMemo } from "react";
import cx from "classnames";

import Button from "antd/lib/button";
import routeWithUserSession from "@/components/ApplicationArea/routeWithUserSession";
import Link from "@/components/Link";
import PageHeader from "@/components/PageHeader";
import Paginator from "@/components/Paginator";
import DynamicComponent from "@/components/DynamicComponent";
import { DashboardTagsControl } from "@/components/tags-control/TagsControl";
import * as Sidebar from "@/components/items-list/components/Sidebar";
import ItemsTable, { Columns } from "@/components/items-list/components/ItemsTable";
import useItemsListExtraActions from "@/components/items-list/hooks/useItemsListExtraActions";
import CreateDashboardDialog from "@/components/dashboards/CreateDashboardDialog";
import Layout from "@/components/layouts/ContentWithSidebar";

import { Dashboard } from "@/services/dashboard";
import { axios } from "@/services/axios";
import { currentUser } from "@/services/auth";
import routes from "@/services/routes";

import { useListDataSource } from "@/hooks/listDataSource";
import { useListUrlSync } from "@/hooks/useListUrlSync";

import DashboardListEmptyState from "./components/DashboardListEmptyState";

import "./dashboard-list.css";

const sidebarMenu = [
  {
    key: "all",
    href: "dashboards",
    title: "All Dashboards",
    icon: () => <Sidebar.MenuIcon icon="zmdi zmdi-view-quilt" />,
  },
  {
    key: "my",
    href: "dashboards/my",
    title: "My Dashboards",
    icon: () => <Sidebar.ProfileImage user={currentUser} />,
  },
  {
    key: "favorites",
    href: "dashboards/favorites",
    title: "Favorites",
    icon: () => <Sidebar.MenuIcon icon="fa fa-star" />,
  },
];

const listColumns = [
  Columns.favorites({ className: "p-r-0" }),
  Columns.custom.sortable(
    (text, item) => (
      <React.Fragment>
        <Link className="table-main-title" href={item.url} data-test={`DashboardId${item.id}`}>
          {item.name}
        </Link>
        <DashboardTagsControl
          className="d-block"
          tags={item.tags}
          isDraft={item.is_draft}
          isArchived={item.is_archived}
        />
      </React.Fragment>
    ),
    {
      title: "Name",
      field: "name",
      width: null,
    }
  ),
  Columns.custom((text, item) => item.user.name, { title: "Created By", width: "1%" }),
  Columns.dateTime.sortable({
    title: "Created At",
    field: "created_at",
    width: "1%",
  }),
];

function DashboardListExtraActions(props) {
  return <DynamicComponent name="DashboardList.Actions" {...props} />;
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

function DashboardList({
  currentPage = "all",
  orderByField = "created_at",
  pageTitle = "Dashboards",
}) {
  const getEndpoint = useCallback(() => {
    switch (currentPage) {
      case "my":
        return "api/dashboards/my";
      case "favorites":
        return "api/dashboards/favorites";
      default:
        return "api/dashboards";
    }
  }, [currentPage]);

  const listDataSource = useListDataSource({
    fetchFn: (params) => axios.get(getEndpoint(), { params }),
    processItem: (item) => new Dashboard(item),
    processResponse: (response) => ({
      results: response?.results || [],
      count: response?.count || 0,
    }),
    isServerSidePagination: true,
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

  const handleSyncFromUrl = useCallback(
    (params) => {
      if (params.searchTerm !== undefined) {
        listDataSource.updateSearch(params.searchTerm);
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
  } = useItemsListExtraActions(controller, usedListColumns, DashboardListExtraActions);

  return (
    <div className="page-dashboard-list">
      <div className="container">
        <PageHeader
          title={pageTitle}
          actions={
            currentUser.hasPermission("create_dashboard") ? (
              <Button block type="primary" onClick={() => CreateDashboardDialog.showModal()}>
                <i className="fa fa-plus m-r-5" aria-hidden="true" />
                New Dashboard
              </Button>
            ) : null
          }
        />
        <Layout>
          <Layout.Sidebar className="m-b-0">
            <Sidebar.SearchInput
              placeholder="Search Dashboards..."
              label="Search dashboards"
              value={listDataSource.filters.searchTerm}
              onChange={listDataSource.updateSearch}
            />
            <Sidebar.Menu items={sidebarMenu} selected={currentPage} />
            <Sidebar.Tags url="api/dashboards/tags" onChange={listDataSource.updateTags} showUnselectAll />
          </Layout.Sidebar>
          <Layout.Content>
            <div data-test="DashboardLayoutContent">
              {listDataSource.isLoaded && listDataSource.isEmpty ? (
                <DashboardListEmptyState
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
            </div>
          </Layout.Content>
        </Layout>
      </div>
    </div>
  );
}

routes.register(
  "Dashboards.List",
  routeWithUserSession({
    path: "/dashboards",
    title: "Dashboards",
    render: (pageProps) => <DashboardList {...pageProps} currentPage="all" pageTitle="Dashboards" />,
  })
);
routes.register(
  "Dashboards.Favorites",
  routeWithUserSession({
    path: "/dashboards/favorites",
    title: "Favorite Dashboards",
    render: (pageProps) => (
      <DashboardList
        {...pageProps}
        currentPage="favorites"
        orderByField="starred_at"
        pageTitle="Favorite Dashboards"
      />
    ),
  })
);
routes.register(
  "Dashboards.My",
  routeWithUserSession({
    path: "/dashboards/my",
    title: "My Dashboards",
    render: (pageProps) => <DashboardList {...pageProps} currentPage="my" pageTitle="My Dashboards" />,
  })
);

export default DashboardList;
