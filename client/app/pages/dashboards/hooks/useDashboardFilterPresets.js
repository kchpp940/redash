import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { map, isEmpty, pickBy, find, isUndefined, isNull, isArray, includes, keys, pick } from "lodash";
import { Dashboard } from "@/services/dashboard";
import location from "@/services/location";

const PRESET_PARAM = "preset";

function validatePresetAgainstSchema(preset, currentFilters, currentGlobalParameters) {
  if (!preset || !preset.options) {
    return { isValid: true, applied: { filters: {}, parameters: {} } };
  }

  const result = {
    isValid: true,
    hasMissing: false,
    hasTypeMismatch: false,
    missingFilters: [],
    missingParameters: [],
    typeMismatchedFilters: [],
    typeMismatchedParameters: [],
    applied: { filters: {}, parameters: {} },
  };

  if (preset.options.filters) {
    const currentFilterNames = map(currentFilters, "name");

    map(preset.options.filters, (value, name) => {
      const currentFilter = find(currentFilters, { name });

      if (!currentFilter) {
        result.hasMissing = true;
        result.isValid = false;
        result.missingFilters.push(name);
        return;
      }

      if (currentFilter.values && currentFilter.values.length > 0) {
        const valuesToCheck = isArray(value) ? value : [value];
        const validValues = valuesToCheck.filter(
          (v) => !isNull(v) && !isUndefined(v) && includes(currentFilter.values, v)
        );
        if (validValues.length === 0) {
          result.hasTypeMismatch = true;
          result.isValid = false;
          result.typeMismatchedFilters.push(name);
          return;
        }
        if (validValues.length !== valuesToCheck.length) {
          result.hasMissing = true;
          result.isValid = false;
        }
        result.applied.filters[name] = currentFilter.multiple
          ? validValues
          : validValues[0];
      } else {
        result.applied.filters[name] = value;
      }
    });
  }

  if (preset.options.parameters) {
    const currentParamNames = map(currentGlobalParameters, "name");

    map(preset.options.parameters, (value, name) => {
      const currentParam = find(currentGlobalParameters, { name });

      if (!currentParam) {
        result.hasMissing = true;
        result.isValid = false;
        result.missingParameters.push(name);
        return;
      }

      if (isUndefined(value) || isNull(value) || value === "") {
        result.hasMissing = true;
        result.isValid = false;
        result.missingParameters.push(name);
        return;
      }

      if (currentParam.type === "number") {
        const num = Number(value);
        if (isNaN(num)) {
          result.hasTypeMismatch = true;
          result.isValid = false;
          result.typeMismatchedParameters.push(name);
          return;
        }
        result.applied.parameters[name] = num;
      } else if (currentParam.type === "enum") {
        const enumValues = map(currentParam.enumOptions || [], "value");
        if (!includes(enumValues, value)) {
          result.hasTypeMismatch = true;
          result.isValid = false;
          result.typeMismatchedParameters.push(name);
          return;
        }
        result.applied.parameters[name] = value;
      } else if (
        currentParam.type === "date" ||
        currentParam.type === "datetime-local" ||
        currentParam.type === "datetime-with-seconds"
      ) {
        if (!isNaN(Date.parse(value)) || value === "") {
          result.applied.parameters[name] = value;
        } else {
          result.hasTypeMismatch = true;
          result.isValid = false;
          result.typeMismatchedParameters.push(name);
          return;
        }
      } else if (
        currentParam.type === "date-range" ||
        currentParam.type === "datetime-range" ||
        currentParam.type === "datetime-range-with-seconds"
      ) {
        if (typeof value === "string") {
          result.applied.parameters[name] = value;
        } else {
          result.hasTypeMismatch = true;
          result.isValid = false;
          result.typeMismatchedParameters.push(name);
          return;
        }
      } else {
        result.applied.parameters[name] = value;
      }
    });
  }

  return result;
}

function useDashboardFilterPresets(dashboard, token, options = {}) {
  const { isPublicPage = false } = options;
  const [presets, setPresets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activePresetId, setActivePresetId] = useState(null);
  const [activePresetName, setActivePresetName] = useState(null);
  const initialLoadDone = useRef(false);

  const loadPresets = useCallback(() => {
    let request;
    if (token) {
      request = Dashboard.getFilterPresetsByToken({ token });
    } else if (dashboard && dashboard.id) {
      request = Dashboard.getFilterPresets({ id: dashboard.id });
    } else {
      return;
    }

    setLoading(true);
    return request
      .then((result) => {
        const list = result.data || [];
        setPresets(list);
        return list;
      })
      .finally(() => setLoading(false));
  }, [dashboard, token]);

  const applyPresetOptions = useCallback((preset) => {
    const search = { ...location.search };

    if (preset.options && preset.options.filters) {
      map(preset.options.filters, (value, name) => {
        if (value !== undefined && value !== null && value !== "") {
          search[name] = value;
        }
      });
    }

    if (preset.options && preset.options.parameters) {
      map(preset.options.parameters, (value, name) => {
        if (value !== undefined && value !== null && value !== "") {
          search[name] = value;
        }
      });
    }

    location.setSearch(search, true);
  }, []);

  useEffect(() => {
    if (!initialLoadDone.current) {
      initialLoadDone.current = true;

      const presetParam = location.search[PRESET_PARAM];
      if (presetParam) {
        loadPresets().then((list) => {
          const matched = find(list, { id: parseInt(presetParam, 10) });
          if (matched) {
            setActivePresetId(matched.id);
            setActivePresetName(matched.name);
            applyPresetOptions(matched);
          } else {
            const cleanSearch = { ...location.search };
            delete cleanSearch[PRESET_PARAM];
            location.setSearch(cleanSearch, true);
          }
        });
      }
    }
  }, [loadPresets, applyPresetOptions]);

  useEffect(() => {
    if (!location.search[PRESET_PARAM]) {
      loadPresets();
    }
  }, [loadPresets]);

  const savePreset = useCallback(
    (name, { filters, globalParameters, isPublic = false }) => {
      const filterValues = {};
      map(filters, (f) => {
        if (f.current !== undefined && f.current !== null) {
          filterValues[f.name] = f.current;
        }
      });

      const parameterValues = {};
      map(globalParameters, (p) => {
        if (p.value !== undefined && p.value !== null && p.value !== "") {
          parameterValues[p.name] = p.value;
        }
      });

      const options = pickBy(
        {
          filters: filterValues,
          parameters: parameterValues,
        },
        (v) => !isEmpty(v)
      );

      return Dashboard.saveFilterPreset({
        id: dashboard.id,
        name,
        options,
        is_public: isPublic,
      }).then((result) => {
        loadPresets();
        return result.data;
      });
    },
    [dashboard, loadPresets]
  );

  const deletePreset = useCallback(
    (presetId) => {
      return Dashboard.deleteFilterPreset({ id: dashboard.id, presetId }).then(() => {
        if (activePresetId === presetId) {
          setActivePresetId(null);
          setActivePresetName(null);
          const cleanSearch = { ...location.search };
          delete cleanSearch[PRESET_PARAM];
          location.setSearch(cleanSearch, true);
        }
        loadPresets();
      });
    },
    [dashboard, activePresetId, loadPresets]
  );

  const applyPreset = useCallback(
    (preset, filters, globalParameters) => {
      const validation = validatePresetAgainstSchema(preset, filters, globalParameters);

      setActivePresetId(preset.id);
      setActivePresetName(preset.name);

      const search = { ...location.search };
      search[PRESET_PARAM] = preset.id;

      if (!isEmpty(validation.applied.filters)) {
        map(validation.applied.filters, (value, name) => {
          if (value !== undefined && value !== null && value !== "") {
            search[name] = value;
          }
        });
      }

      if (!isEmpty(validation.applied.parameters)) {
        map(validation.applied.parameters, (value, name) => {
          if (value !== undefined && value !== null && value !== "") {
            search[name] = value;
          }
        });
      }

      location.setSearch(search, true);
    },
    []
  );

  const getPresetValidation = useCallback(
    (preset, filters, globalParameters) => {
      return validatePresetAgainstSchema(preset, filters, globalParameters);
    },
    []
  );

  return {
    presets,
    loading,
    savePreset,
    deletePreset,
    applyPreset,
    reloadPresets: loadPresets,
    activePresetId,
    activePresetName,
    getPresetValidation,
  };
}

export default useDashboardFilterPresets;
