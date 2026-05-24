import React from "react";
import PropTypes from "prop-types";
import BigMessage from "@/components/BigMessage";
import NoTaggedObjectsFound from "@/components/NoTaggedObjectsFound";
import { LIST_STATE_ICONS } from "@/components/preview-state/icons";

function renderDefaultOnboarding({ onboardingComponent }) {
  if (!onboardingComponent) {
    return <BigMessage icon={LIST_STATE_ICONS.notFound} message="Sorry, we couldn't find anything." />;
  }
  return onboardingComponent;
}

function renderDefaultFavorites({ emptyHint, icon }) {
  return <BigMessage icon={icon || LIST_STATE_ICONS.favorites} message={emptyHint} />;
}

export default function ListEmptyState({
  page,
  searchTerm,
  selectedTags,
  objectType,
  pages,
  renderOnboarding,
  renderFavorites,
  renderArchive,
  renderMy,
  notFoundMessage,
  notFoundIcon,
  favoritesIcon,
  favoritesHint,
  archiveIcon,
  archiveHint,
  onboardingComponent,
}) {
  if (searchTerm !== "") {
    return <BigMessage message={notFoundMessage} icon={notFoundIcon} />;
  }
  if (selectedTags.length > 0) {
    return <NoTaggedObjectsFound objectType={objectType} tags={selectedTags} />;
  }
  if (pages && pages[page]) {
    return pages[page];
  }
  switch (page) {
    case "favorites":
      if (renderFavorites) {
        return renderFavorites();
      }
      return renderDefaultFavorites({ emptyHint: favoritesHint, icon: favoritesIcon });
    case "archive":
      if (renderArchive) {
        return renderArchive();
      }
      return <BigMessage icon={archiveIcon} message={archiveHint} />;
    case "my":
      if (renderMy) {
        return renderMy();
      }
      return <BigMessage icon={notFoundIcon} message={notFoundMessage} />;
    default:
      if (renderOnboarding) {
        return renderOnboarding();
      }
      return renderDefaultOnboarding({ onboardingComponent });
  }
}

ListEmptyState.propTypes = {
  page: PropTypes.string.isRequired,
  searchTerm: PropTypes.string.isRequired,
  selectedTags: PropTypes.array.isRequired,
  objectType: PropTypes.string,
  pages: PropTypes.object,
  renderOnboarding: PropTypes.func,
  renderFavorites: PropTypes.func,
  renderArchive: PropTypes.func,
  renderMy: PropTypes.func,
  notFoundMessage: PropTypes.string,
  notFoundIcon: PropTypes.string,
  favoritesIcon: PropTypes.string,
  favoritesHint: PropTypes.string,
  archiveIcon: PropTypes.string,
  archiveHint: PropTypes.string,
  onboardingComponent: PropTypes.node,
};

ListEmptyState.defaultProps = {
  objectType: "items",
  pages: null,
  renderOnboarding: null,
  renderFavorites: null,
  renderArchive: null,
  renderMy: null,
  notFoundMessage: "Sorry, we couldn't find anything.",
  notFoundIcon: LIST_STATE_ICONS.notFound,
  favoritesIcon: LIST_STATE_ICONS.favorites,
  favoritesHint: "Mark items as Favorite to list them here.",
  archiveIcon: LIST_STATE_ICONS.archive,
  archiveHint: "Archived items will be listed here.",
  onboardingComponent: null,
};
