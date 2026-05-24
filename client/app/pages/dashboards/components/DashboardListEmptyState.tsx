import * as React from "react";
import * as PropTypes from "prop-types";
import Button from "antd/lib/button";
import BigMessage from "@/components/BigMessage";
import EmptyState, { EmptyStateHelpMessage } from "@/components/empty-state/EmptyState";
import DynamicComponent from "@/components/DynamicComponent";
import CreateDashboardDialog from "@/components/dashboards/CreateDashboardDialog";
import { currentUser } from "@/services/auth";
import HelpTrigger from "@/components/HelpTrigger";
import ListEmptyState from "@/components/preview-state/ListEmptyState";

export interface DashboardListEmptyStateProps {
  page: string;
  searchTerm: string;
  selectedTags: string[];
}

export default function DashboardListEmptyState({ page, searchTerm, selectedTags }: DashboardListEmptyStateProps) {
  return (
    <ListEmptyState
      page={page}
      searchTerm={searchTerm}
      selectedTags={selectedTags}
      objectType="dashboards"
      favoritesIcon="fa-star"
      favoritesHint="Mark dashboards as Favorite to list them here."
      renderMy={() => {
        const my_msg = currentUser.hasPermission("create_dashboard") ? (
          <span>
            <Button type="primary" size="small" onClick={() => CreateDashboardDialog.showModal()}>
              Create your first dashboard!
            </Button>{" "}
            <HelpTrigger className="f-14" type="DASHBOARDS" showTooltip={false}>
              Need help?
            </HelpTrigger>
          </span>
        ) : (
          <span>Sorry, we couldn't find anything.</span>
        );
        return <BigMessage icon="fa-search">{my_msg}</BigMessage>;
      }}
      renderOnboarding={() => (
        <DynamicComponent name="DashboardList.EmptyState">
          <EmptyState
            icon="zmdi zmdi-view-quilt"
            description="See the big picture"
            illustration="dashboard"
            helpMessage={<EmptyStateHelpMessage helpTriggerType="DASHBOARDS" />}
            showDashboardStep
          />
        </DynamicComponent>
      )}
    />
  );
}

DashboardListEmptyState.propTypes = {
  page: PropTypes.string.isRequired,
  searchTerm: PropTypes.string.isRequired,
  selectedTags: PropTypes.array.isRequired,
};
