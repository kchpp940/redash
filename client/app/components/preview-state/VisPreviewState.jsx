import React from "react";
import PropTypes from "prop-types";
import cx from "classnames";
import LoadingState from "@/components/preview-state/LoadingState";
import ErrorState from "@/components/preview-state/ErrorState";
import BigMessage from "@/components/BigMessage";
import { LIST_STATE_ICONS } from "@/components/preview-state/icons";
import { ExecutionStatus } from "@/services/query-result";

export function isLoadingStatus(status) {
  return (
    status === ExecutionStatus.WAITING || status === ExecutionStatus.PROCESSING || status === ExecutionStatus.LOADING_RESULT);
}

export default function VisPreviewState({ data, isLoading, isError, errorMessage, children, className }) {
  if (isLoading) {
    return (
      <div className={cx("vis-preview-state", className)}>
        <LoadingState message="Loading..." />
      </div>
    );
  }

  if (isError) {
    return (
      <div className={cx("vis-preview-state", className)}>
        <ErrorState message={errorMessage || "Failed to load query results."} />
      </div>
    );
  }

  if (data && data.rows && data.rows.length === 0 && (!data.columns || data.columns.length === 0)) {
    return (
      <div className={cx("vis-preview-state", className)}>
        <div className="text-center">
          <BigMessage icon={LIST_STATE_ICONS.notFound} message="No data to visualize." />
        </div>
      </div>
    );
  }

  return children;
}

VisPreviewState.propTypes = {
  data: PropTypes.object,
  isLoading: PropTypes.bool,
  isError: PropTypes.bool,
  errorMessage: PropTypes.string,
  children: PropTypes.node.isRequired,
  className: PropTypes.string,
};

VisPreviewState.defaultProps = {
  data: null,
  isLoading: false,
  isError: false,
  errorMessage: null,
  className: "",
};
