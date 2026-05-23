import React, { useMemo, useState } from "react";
import PropTypes from "prop-types";
import { map } from "lodash";
import Button from "antd/lib/button";
import Tag from "antd/lib/tag";
import Popover from "antd/lib/popover";
import Tooltip from "antd/lib/tooltip";
import Progress from "antd/lib/progress";
import { formatPercent, formatNumber, ROLE_LABEL } from "@redash/viz/lib";

import "./index.less";

function truncateText(text, max = 24) {
  if (text == null) {
    return "";
  }
  const str = String(text);
  if (str.length <= max) {
    return str;
  }
  return `${str.slice(0, max - 1)}…`;
}

function RoleTag({ role }) {
  const color = role === "metric" ? "blue" : role === "dimension_or_metric" ? "purple" : "green";
  return (
    <Tag color={color} className="column-profile-role-tag">
      {ROLE_LABEL[role] || role}
    </Tag>
  );
}

RoleTag.propTypes = { role: PropTypes.string };
RoleTag.defaultProps = { role: "dimension" };

function TypeTag({ type }) {
  const colorMap = {
    float: "blue",
    integer: "geekblue",
    datetime: "orange",
    date: "gold",
    string: "default",
    boolean: "cyan",
  };
  return (
    <Tag color={colorMap[type] || "default"} className="column-profile-type-tag">
      {type || "string"}
    </Tag>
  );
}

TypeTag.propTypes = { type: PropTypes.string };
TypeTag.defaultProps = { type: "string" };

function ProfileCard({ profile }) {
  if (!profile) {
    return null;
  }

  const popoverContent = (
    <div className="column-profile-popover">
      <div className="column-profile-popover-title">
        <strong>{profile.name}</strong>
      </div>
      {profile.sampled && (
        <div className="column-profile-popover-row">
          <span className="label">统计方式</span>
          <span className="value column-profile-sampled-hint">
            基于采样 ({profile.scannedRows}/{profile.total})
          </span>
        </div>
      )}
      <div className="column-profile-popover-row">
        <span className="label">总行数</span>
        <span className="value">{profile.total}</span>
      </div>
      <div className="column-profile-popover-row">
        <span className="label">空值</span>
        <span className="value">
          {profile.nullCount} ({formatPercent(profile.nullRatio)})
        </span>
      </div>
      <div className="column-profile-popover-row">
        <span className="label">唯一值</span>
        <span className="value">
          {profile.uniqueCount} ({formatPercent(profile.uniqueRatio)})
        </span>
      </div>
      {profile.range && (
        <div className="column-profile-popover-row">
          <span className="label">范围</span>
          <span className="value">
            {formatNumber(profile.range.min)} ~ {formatNumber(profile.range.max)}
          </span>
        </div>
      )}
      {profile.topValues && profile.topValues.length > 0 && (
        <div className="column-profile-top-values">
          <div className="label" style={{ marginTop: 6 }}>
            常见值分布
          </div>
          {map(profile.topValues, (item, idx) => (
            <div key={idx} className="column-profile-top-value-item">
              <Tooltip title={String(item.value)}>
                <span className="top-value-label">{truncateText(item.value, 18)}</span>
              </Tooltip>
              <Progress
                className="top-value-progress"
                percent={Math.round(item.ratio * 100)}
                size="small"
                showInfo={false}
              />
              <span className="top-value-count">{formatNumber(item.count)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <Popover
      overlayClassName="column-profile-popover-wrapper"
      content={popoverContent}
      title={null}
      trigger="click"
      placement="bottomLeft">
      <div className="column-profile-card" data-test={`ColumnProfile.${profile.name}`}>
        <div className="column-profile-card-header">
          <Tooltip title={profile.name}>
            <span className="column-profile-card-name">{truncateText(profile.name, 20)}</span>
          </Tooltip>
          <RoleTag role={profile.suggestedRole} />
        </div>
        <div className="column-profile-card-body">
          <div className="column-profile-stat">
            <TypeTag type={profile.type} />
          </div>
          <div className="column-profile-stat">
            <span className="stat-label">空值</span>
            <span className="stat-value">{formatPercent(profile.nullRatio)}</span>
          </div>
          <div className="column-profile-stat">
            <span className="stat-label">唯一</span>
            <span className="stat-value">{formatPercent(profile.uniqueRatio)}</span>
          </div>
          {profile.range && (
            <div className="column-profile-stat column-profile-range">
              <span className="stat-label">范围</span>
              <span className="stat-value">
                {formatNumber(profile.range.min)}~{formatNumber(profile.range.max)}
              </span>
            </div>
          )}
        </div>
      </div>
    </Popover>
  );
}

ProfileCard.propTypes = {
  profile: PropTypes.object,
};

ProfileCard.defaultProps = { profile: null };

export default function ColumnProfilePanel({ profiles }) {
  const [expanded, setExpanded] = useState(false);

  const displayProfiles = useMemo(() => {
    if (!profiles || profiles.length === 0) {
      return [];
    }
    return expanded ? profiles : profiles.slice(0, 6);
  }, [profiles, expanded]);

  const hasSampled = useMemo(() => {
    return profiles.some((p) => p && p.sampled);
  }, [profiles]);

  if (!profiles || profiles.length === 0) {
    return null;
  }

  return (
    <div className="column-profile-panel" data-test="ColumnProfilePanel">
      <div className="column-profile-panel-header">
        <span className="column-profile-panel-title">
          <i className="zmdi zmdi-chart" aria-hidden="true" /> 数据画像
        </span>
        <span className="column-profile-panel-subtitle">
          点击卡片查看详情，帮助判断字段作为维度或指标的适配性
          {hasSampled && (
            <Tag color="orange" style={{ marginLeft: 8 }} className="column-profile-sampled-tag">
              基于采样统计
            </Tag>
          )}
        </span>
      </div>
      <div className="column-profile-cards">
        {map(displayProfiles, (profile, idx) => (
          <ProfileCard key={profile ? profile.name : idx} profile={profile} />
        ))}
      </div>
      {profiles.length > 6 && (
        <div className="column-profile-panel-footer">
          <Button size="small" type="link" onClick={() => setExpanded(!expanded)}>
            {expanded ? "收起" : `展开全部 (${profiles.length})`}
          </Button>
        </div>
      )}
    </div>
  );
}

ColumnProfilePanel.propTypes = {
  profiles: PropTypes.arrayOf(PropTypes.object),
};

ColumnProfilePanel.defaultProps = {
  profiles: [],
};
