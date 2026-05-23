import React from "react";
import Tag from "antd/lib/tag";
import Tooltip from "antd/lib/tooltip";
import { map } from "lodash";
import { ColumnProfile, formatPercent, formatNumber, ROLE_LABEL } from "@/lib/columnProfile";

import "./ColumnProfileBadge.less";

type ColumnProfileBadgeProps = {
  profile: ColumnProfile | null | undefined;
  compact?: boolean;
};

function RoleTag({ role }: { role: string }) {
  const color = role === "metric" ? "blue" : role === "dimension_or_metric" ? "purple" : "green";
  return (
    <Tag color={color} className="column-profile-badge-role">
      {ROLE_LABEL[role] || role}
    </Tag>
  );
}

function TypeTag({ type }: { type: string }) {
  const colorMap: Record<string, string> = {
    float: "blue",
    integer: "geekblue",
    datetime: "orange",
    date: "gold",
    string: "default",
    boolean: "cyan",
  };
  return (
    <Tag color={colorMap[type] || "default"} className="column-profile-badge-type">
      {type || "string"}
    </Tag>
  );
}

export default function ColumnProfileBadge({ profile, compact = false }: ColumnProfileBadgeProps) {
  if (!profile) {
    return null;
  }

  const tooltipTitle = (
    <div className="column-profile-badge-tooltip">
      {profile.sampled && (
        <div className="row sampled-hint">
          <span className="label">统计方式</span>
          <span className="value">
            基于采样 ({profile.scannedRows}/{profile.total})
          </span>
        </div>
      )}
      <div className="row">
        <span className="label">类型</span>
        <span className="value">{profile.type}</span>
      </div>
      <div className="row">
        <span className="label">空值比例</span>
        <span className="value">{formatPercent(profile.nullRatio)}</span>
      </div>
      <div className="row">
        <span className="label">唯一值</span>
        <span className="value">
          {profile.uniqueCount} ({formatPercent(profile.uniqueRatio)})
        </span>
      </div>
      {profile.range && (
        <div className="row">
          <span className="label">范围</span>
          <span className="value">
            {formatNumber(profile.range.min)} ~ {formatNumber(profile.range.max)}
          </span>
        </div>
      )}
      {profile.topValues && profile.topValues.length > 0 && (
        <div className="top-values">
          <div className="label" style={{ marginTop: 4 }}>
            常见值
          </div>
          {map(profile.topValues, (item, idx) => (
            <div key={idx} className="top-value-row">
              <span className="top-value-label">{String(item.value).slice(0, 16)}</span>
              <span className="top-value-ratio">{formatPercent(item.ratio)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <Tooltip title={tooltipTitle} mouseEnterDelay={0.2} placement="top">
      <span className="column-profile-badge">
        <RoleTag role={profile.suggestedRole} />
        {!compact && <TypeTag type={profile.type} />}
      </span>
    </Tooltip>
  );
}
