import React from "react";
import PropTypes from "prop-types";
import Link from "@/components/Link";
import BigMessage from "@/components/BigMessage";
import EmptyState, { EmptyStateHelpMessage } from "@/components/empty-state/EmptyState";
import DynamicComponent from "@/components/DynamicComponent";
import { currentUser } from "@/services/auth";
import HelpTrigger from "@/components/HelpTrigger";
import ListEmptyState from "@/components/preview-state/ListEmptyState";

export default function QueriesListEmptyState({ page, searchTerm, selectedTags }) {
  return (
    <ListEmptyState
      page={page}
      searchTerm={searchTerm}
      selectedTags={selectedTags}
      objectType="queries"
      favoritesIcon="fa-star"
      favoritesHint="Mark queries as Favorite to list them here."
      archiveIcon="fa-archive"
      archiveHint="Archived queries will be listed here."
      renderMy={() => {
        const my_msg = currentUser.hasPermission("create_query") ? (
          <span>
            <Link.Button href="queries/new" type="primary" size="small">
              Create your first query!
            </Link.Button>{" "}
            <HelpTrigger className="f-13" type="QUERIES" showTooltip={false}>
              Need help?
            </HelpTrigger>
          </span>
        ) : (
          <span>Sorry, we couldn't find anything.</span>
        );
        return <BigMessage icon="fa-search">{my_msg}</BigMessage>;
      }}
      renderOnboarding={() => (
        <DynamicComponent name="QueriesList.EmptyState">
          <EmptyState
            icon="fa fa-code"
            illustration="query"
            description="Getting the data from your datasources."
            helpMessage={<EmptyStateHelpMessage helpTriggerType="QUERIES" />}
          />
        </DynamicComponent>
      )}
    />
  );
}

QueriesListEmptyState.propTypes = {
  page: PropTypes.string.isRequired,
  searchTerm: PropTypes.string.isRequired,
  selectedTags: PropTypes.array.isRequired, // eslint-disable-line react/forbid-prop-types
};
