import { isEmpty } from "lodash";
import React from "react";
import PropTypes from "prop-types";

import PageHeader from "@/components/PageHeader";
import Parameters from "@/components/Parameters";
import DashboardGrid from "@/components/dashboards/DashboardGrid";
import Filters from "@/components/Filters";

import useDashboard from "./hooks/useDashboard";
import useDashboardFilterPresets from "./hooks/useDashboardFilterPresets";
import FilterPresetsManager from "./components/FilterPresetsManager";

function PublicDashboard({ dashboard, token }) {
  const { globalParameters, filters, setFilters, refreshDashboard, loadWidget, refreshWidget } = useDashboard(
    dashboard
  );

  const {
    presets,
    loading: presetsLoading,
    applyPreset,
    activePresetId,
    activePresetName,
    getPresetValidation,
  } = useDashboardFilterPresets(dashboard, token);

  return (
    <div className="container p-t-10 p-b-20">
      <PageHeader
        title={dashboard.name}
        actions={
          <FilterPresetsManager
            presets={presets}
            loading={presetsLoading}
            onApply={applyPreset}
            onSave={() => {}}
            onDelete={() => {}}
            filters={filters}
            globalParameters={globalParameters}
            activePresetId={activePresetId}
            activePresetName={activePresetName}
            editable={false}
            getPresetValidation={getPresetValidation}
          />
        }
      />
      {!isEmpty(globalParameters) && (
        <div className="m-b-10 p-15 bg-white tiled">
          <Parameters parameters={globalParameters} onValuesChange={refreshDashboard} />
        </div>
      )}
      {!isEmpty(filters) && (
        <div className="m-b-10 p-15 bg-white tiled">
          <Filters filters={filters} onChange={setFilters} />
        </div>
      )}
      <div id="dashboard-container">
        <DashboardGrid
          dashboard={dashboard}
          widgets={dashboard.widgets}
          filters={filters}
          isEditing={false}
          isPublic
          onLoadWidget={loadWidget}
          onRefreshWidget={refreshWidget}
        />
      </div>
    </div>
  );
}

PublicDashboard.propTypes = {
  dashboard: PropTypes.object.isRequired, // eslint-disable-line react/forbid-prop-types
  token: PropTypes.string.isRequired,
};

export default PublicDashboard;
