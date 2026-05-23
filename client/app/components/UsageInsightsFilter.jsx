import React from "react";
import PropTypes from "prop-types";
import { Select, InputNumber, Button, Space, Tooltip } from "antd";

import "./UsageInsightsFilter.less";

const { Option } = Select;

export default function UsageInsightsFilter({
  filters,
  onChange,
  onReset,
  showScheduleFilter,
  showFailureFilter,
  showFavoritesFilter,
  showDashboardCountFilter,
  showWidgetCountFilter,
  showLastViewedFilter,
}) {
  const handleFilterChange = (key, value) => {
    const newFilters = { ...filters };
    if (value === undefined || value === null || value === "" || value === "all") {
      delete newFilters[key];
    } else {
      newFilters[key] = value;
    }
    onChange(newFilters);
  };

  const hasActiveFilters = Object.keys(filters).length > 0;

  return (
    <div className="usage-insights-filter">
      <Space size="small" wrap>
        {showScheduleFilter && (
          <Tooltip title="刷新计划状态">
            <Select
              size="small"
              allowClear
              placeholder="刷新计划"
              value={filters.only_with_schedule}
              onChange={(value) => handleFilterChange("only_with_schedule", value)}
              style={{ width: 120 }}
            >
              <Option value="true">已设置</Option>
              <Option value="false">未设置</Option>
            </Select>
          </Tooltip>
        )}

        {showFailureFilter && (
          <Tooltip title="失败状态">
            <Select
              size="small"
              allowClear
              placeholder="失败状态"
              value={filters.only_with_failures}
              onChange={(value) => handleFilterChange("only_with_failures", value)}
              style={{ width: 120 }}
            >
              <Option value="true">有失败</Option>
              <Option value="false">无失败</Option>
            </Select>
          </Tooltip>
        )}

        {showFavoritesFilter && (
          <Tooltip title="最小收藏数">
            <InputNumber
              size="small"
              min={0}
              placeholder="收藏≥"
              value={filters.favorites_count_min}
              onChange={(value) => handleFilterChange("favorites_count_min", value)}
              style={{ width: 100 }}
              addonBefore={<i className="fa fa-star" />}
            />
          </Tooltip>
        )}

        {showDashboardCountFilter && (
          <Tooltip title="最小关联 Dashboard 数">
            <InputNumber
              size="small"
              min={0}
              placeholder="Dashboard≥"
              value={filters.dashboard_count_min}
              onChange={(value) => handleFilterChange("dashboard_count_min", value)}
              style={{ width: 120 }}
              addonBefore={<i className="fa fa-th-large" />}
            />
          </Tooltip>
        )}

        {showWidgetCountFilter && (
          <Tooltip title="最小 Widget 数">
            <InputNumber
              size="small"
              min={0}
              placeholder="Widget≥"
              value={filters.widget_count_min}
              onChange={(value) => handleFilterChange("widget_count_min", value)}
              style={{ width: 100 }}
              addonBefore={<i className="fa fa-th" />}
            />
          </Tooltip>
        )}

        {hasActiveFilters && (
          <Button size="small" onClick={onReset}>
            清除筛选
          </Button>
        )}
      </Space>
    </div>
  );
}

UsageInsightsFilter.propTypes = {
  filters: PropTypes.object.isRequired,
  onChange: PropTypes.func.isRequired,
  onReset: PropTypes.func.isRequired,
  showScheduleFilter: PropTypes.bool,
  showFailureFilter: PropTypes.bool,
  showFavoritesFilter: PropTypes.bool,
  showDashboardCountFilter: PropTypes.bool,
  showWidgetCountFilter: PropTypes.bool,
  showLastViewedFilter: PropTypes.bool,
};

UsageInsightsFilter.defaultProps = {
  showScheduleFilter: true,
  showFailureFilter: true,
  showFavoritesFilter: true,
  showDashboardCountFilter: true,
  showWidgetCountFilter: false,
  showLastViewedFilter: false,
};
