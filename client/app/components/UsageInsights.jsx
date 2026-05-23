import React from "react";
import PropTypes from "prop-types";
import Tooltip from "@/components/Tooltip";
import TimeAgo from "@/components/TimeAgo";

import "./UsageInsights.less";

function ScheduleIndicator({ schedule }) {
  const hasSchedule = schedule && schedule.interval > 0;
  return (
    <Tooltip title={hasSchedule ? "已设置自动刷新" : "未设置刷新计划"}>
      <span className={`usage-insights-indicator ${hasSchedule ? "has-schedule" : "no-schedule"}`}>
        <i className={`fa ${hasSchedule ? "fa-refresh" : "fa-clock-o"}`} aria-hidden="true" />
      </span>
    </Tooltip>
  );
}

function FavoriteIndicator({ isFavorite, favoritesCount }) {
  const title = isFavorite ? `已收藏 (${favoritesCount || 1})` : `未收藏${favoritesCount ? ` (共 ${favoritesCount} 人收藏)` : ""}`;
  return (
    <Tooltip title={title}>
      <span className={`usage-insights-indicator ${isFavorite ? "is-favorite" : "not-favorite"}`}>
        <i className={`fa ${isFavorite ? "fa-star" : "fa-star-o"}`} aria-hidden="true" />
      </span>
    </Tooltip>
  );
}

function StatusIndicator({ isDraft, isArchived }) {
  let status = "active";
  let icon = "fa-circle";
  let title = "正常";

  if (isArchived) {
    status = "archived";
    icon = "fa-archive";
    title = "已归档";
  } else if (isDraft) {
    status = "draft";
    icon = "fa-file-text-o";
    title = "草稿";
  }

  return (
    <Tooltip title={title}>
      <span className={`usage-insights-indicator status-${status}`}>
        <i className={`fa ${icon}`} aria-hidden="true" />
      </span>
    </Tooltip>
  );
}

function DashboardCountIndicator({ count }) {
  return (
    <Tooltip title={`关联 ${count} 个 Dashboard`}>
      <span className="usage-insights-indicator dashboard-count">
        <i className="fa fa-th-large" aria-hidden="true" />
        <span className="indicator-count">{count}</span>
      </span>
    </Tooltip>
  );
}

function FailureIndicator({ scheduleFailures, lastFailureAt }) {
  if (!scheduleFailures || scheduleFailures <= 0) {
    return null;
  }
  return (
    <Tooltip title={`已连续失败 ${scheduleFailures} 次`}>
      <span className="usage-insights-indicator has-failure">
        <i className="fa fa-exclamation-triangle" aria-hidden="true" />
        <span className="indicator-count">{scheduleFailures}</span>
      </span>
    </Tooltip>
  );
}

export default function UsageInsights({
  retrievedAt,
  lastViewedAt,
  isFavorite,
  favoritesCount,
  schedule,
  isDraft,
  isArchived,
  dashboardCount,
  scheduleFailures,
  lastFailureAt,
  widgetCount,
  showRetrievedAt,
  showLastViewedAt,
  showDashboardCount,
  showWidgetCount,
  showScheduleFailures,
}) {
  return (
    <div className="usage-insights">
      {showRetrievedAt && retrievedAt && (
        <div className="usage-insights-item retrieved-at">
          <span className="usage-insights-label">最近执行</span>
          <TimeAgo date={retrievedAt} placeholder="从未执行" autoUpdate={false} />
        </div>
      )}
      {showLastViewedAt && lastViewedAt && (
        <div className="usage-insights-item last-viewed-at">
          <span className="usage-insights-label">最近查看</span>
          <TimeAgo date={lastViewedAt} placeholder="从未查看" autoUpdate={false} />
        </div>
      )}
      <div className="usage-insights-item indicators">
        <FavoriteIndicator isFavorite={isFavorite} favoritesCount={favoritesCount} />
        <ScheduleIndicator schedule={schedule} />
        {showDashboardCount && dashboardCount > 0 && <DashboardCountIndicator count={dashboardCount} />}
        {showWidgetCount && widgetCount > 0 && <DashboardCountIndicator count={widgetCount} />}
        {showScheduleFailures && <FailureIndicator scheduleFailures={scheduleFailures} lastFailureAt={lastFailureAt} />}
        <StatusIndicator isDraft={isDraft} isArchived={isArchived} />
      </div>
    </div>
  );
}

UsageInsights.propTypes = {
  retrievedAt: PropTypes.string,
  lastViewedAt: PropTypes.string,
  isFavorite: PropTypes.bool,
  favoritesCount: PropTypes.number,
  schedule: PropTypes.object,
  isDraft: PropTypes.bool,
  isArchived: PropTypes.bool,
  dashboardCount: PropTypes.number,
  scheduleFailures: PropTypes.number,
  lastFailureAt: PropTypes.string,
  widgetCount: PropTypes.number,
  showRetrievedAt: PropTypes.bool,
  showLastViewedAt: PropTypes.bool,
  showDashboardCount: PropTypes.bool,
  showWidgetCount: PropTypes.bool,
  showScheduleFailures: PropTypes.bool,
};

UsageInsights.defaultProps = {
  retrievedAt: null,
  lastViewedAt: null,
  isFavorite: false,
  favoritesCount: 0,
  schedule: null,
  isDraft: false,
  isArchived: false,
  dashboardCount: 0,
  scheduleFailures: 0,
  lastFailureAt: null,
  widgetCount: 0,
  showRetrievedAt: true,
  showLastViewedAt: true,
  showDashboardCount: true,
  showWidgetCount: false,
  showScheduleFailures: true,
};
