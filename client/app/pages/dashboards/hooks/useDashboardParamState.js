import { useCallback, useMemo, useRef } from "react";
import { map, extend, isEmpty, compact } from "lodash";
import location from "@/services/location";
import { collectDashboardFilters, collectGlobalParameters } from "@/services/dashboard";

function collectFilterNames(filters) {
  return new Set(map(filters, "name"));
}

function syncUrlWithParameters(parameters, filterNames) {
  const urlParams = extend({}, location.search);
  parameters.forEach((param) => {
    extend(urlParams, param.toUrlParams());
  });
  filterNames.forEach((name) => {
    if (!Object.prototype.hasOwnProperty.call(urlParams, name)) {
      return;
    }
    delete urlParams[name];
  });
  location.setSearch(urlParams, true);
}

function buildSavedValuesMap(dashboard) {
  const savedParams = (dashboard && dashboard.options && dashboard.options.parameters) || [];
  const savedByName = {};
  savedParams.forEach((p) => {
    savedByName[p.name] = p.value;
  });
  return savedByName;
}

function rebuildFilters(dashboard, existingFilters = []) {
  if (!dashboard || !Array.isArray(dashboard.widgets)) {
    return [];
  }
  const queryResults = compact(map(dashboard.widgets, (widget) => widget.getQueryResult && widget.getQueryResult()));
  const urlSearch = location.search;
  if (existingFilters.length > 0) {
    const filteredSearch = extend({}, urlSearch);
    existingFilters.forEach((f) => {
      if (Object.prototype.hasOwnProperty.call(filteredSearch, f.name)) {
        delete filteredSearch[f.name];
      }
    });
    return collectDashboardFilters(dashboard, queryResults, filteredSearch);
  }
  return collectDashboardFilters(dashboard, queryResults, urlSearch);
}

function resolveWidgetParameters(widget, { urlSearch, savedValues } = {}) {
  if (!widget || typeof widget.resolveParameters !== "function") {
    return [];
  }
  const resolved = widget.resolveParameters({ urlSearch, savedValues });
  return resolved.filter((param) => !widget.isStaticParam(param));
}

function resolveAllWidgetParameters(dashboard, { urlSearch, savedValues } = {}) {
  if (!dashboard || !Array.isArray(dashboard.widgets)) {
    return {};
  }
  const result = {};
  dashboard.widgets.forEach((widget) => {
    if (widget && widget.id !== undefined && widget.type === "visualization") {
      result[widget.id] = resolveWidgetParameters(widget, { urlSearch, savedValues });
    }
  });
  return result;
}

export default function useDashboardParamState({ dashboard, filters, setFilters, loadDashboard }) {
  const savedValues = useMemo(() => buildSavedValuesMap(dashboard), [dashboard]);

  const globalParameters = useMemo(() => {
    if (!dashboard) {
      return [];
    }
    return collectGlobalParameters(dashboard, { savedValues, urlSearch: location.search });
  }, [dashboard, savedValues]);

  const widgetParameters = useMemo(() => {
    if (!dashboard) {
      return {};
    }
    return resolveAllWidgetParameters(dashboard, { urlSearch: location.search, savedValues });
  }, [dashboard, savedValues]);

  const filterNames = useMemo(() => collectFilterNames(filters), [filters]);
  const filterNamesRef = useRef(filterNames);
  filterNamesRef.current = filterNames;

  const syncUrlWithParametersCallback = useCallback(
    (params) => {
      syncUrlWithParameters(params, filterNamesRef.current);
    },
    []
  );

  const refreshFilters = useCallback(
    (currentFilters = filters) => {
      const nextFilters = rebuildFilters(dashboard, currentFilters);
      setFilters(nextFilters);
    },
    [dashboard, filters, setFilters]
  );

  const updateGlobalParamOrder = useCallback(
    (parameters) => {
      const paramOrder = map(parameters, "name");
      return extend({}, dashboard.options, { globalParamOrder: paramOrder });
    },
    [dashboard]
  );

  const updateWidgetParamOrder = useCallback(
    (widget, parameters) => {
      if (!widget) {
        return null;
      }
      const paramOrder = map(parameters, "name");
      widget.options.paramOrder = paramOrder;
      return widget.save("options", { paramOrder });
    },
    []
  );

  const getParamValuesForSave = useCallback(() => {
    if (isEmpty(globalParameters)) {
      return [];
    }
    return map(globalParameters, (p) => p.toSaveableObject());
  }, [globalParameters]);

  const applySavedParameterValues = useCallback(
    (parameters) => {
      if (!dashboard || !dashboard.options) {
        return parameters;
      }
      const savedParams = dashboard.options.parameters || [];
      if (isEmpty(savedParams) || isEmpty(parameters)) {
        return parameters;
      }
      return map(parameters, (p) => {
        if (Object.prototype.hasOwnProperty.call(savedValues, p.name)) {
          p.setValue(savedValues[p.name]);
        }
        return p;
      });
    },
    [dashboard, savedValues]
  );

  const getWidgetParameters = useCallback(
    (widget) => {
      if (!widget) {
        return [];
      }
      if (widget.id !== undefined && widgetParameters[widget.id]) {
        return widgetParameters[widget.id];
      }
      return resolveWidgetParameters(widget, { urlSearch: location.search, savedValues });
    },
    [widgetParameters, savedValues]
  );

  return {
    globalParameters,
    widgetParameters,
    getWidgetParameters,
    syncUrlWithParameters: syncUrlWithParametersCallback,
    refreshFilters,
    updateGlobalParamOrder,
    updateWidgetParamOrder,
    getParamValuesForSave,
    applySavedParameterValues,
    reloadDashboardFromParams: loadDashboard,
  };
}

export { collectDashboardFilters, collectGlobalParameters };
