import { get } from "lodash";
import { useState, useEffect, useCallback } from "react";
import recordEvent from "@/services/recordEvent";
import OrgSettings from "@/services/organizationSettings";
import useImmutableCallback from "@/lib/hooks/useImmutableCallback";
import { updateClientConfig } from "@/services/auth";
import { updateFormatConfig, syncFormatConfigFromSettings } from "@redash/viz/lib";

function parseBooleanValues(booleanValuesStr) {
  if (!booleanValuesStr || typeof booleanValuesStr !== "string") {
    return { boolean_false_value: "false", boolean_true_value: "true" };
  }
  const parts = booleanValuesStr.split(",");
  return {
    boolean_false_value: parts[0] || "false",
    boolean_true_value: parts[1] || "true",
  };
}

function serializeBooleanValues(currentValues) {
  const falseVal = currentValues.boolean_false_value != null ? currentValues.boolean_false_value : "false";
  const trueVal = currentValues.boolean_true_value != null ? currentValues.boolean_true_value : "true";
  return `${falseVal},${trueVal}`;
}

export default function useOrganizationSettings({ onError }) {
  const [settings, setSettings] = useState({});
  const [currentValues, setCurrentValues] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const handleError = useImmutableCallback(onError);

  useEffect(() => {
    recordEvent("view", "page", "org_settings");

    let isCancelled = false;

    OrgSettings.get()
      .then(response => {
        if (!isCancelled) {
          const settings = get(response, "settings");
          const parsed = {
            ...settings,
            ...parseBooleanValues(settings.boolean_values),
          };
          setSettings(parsed);
          setCurrentValues({ ...parsed });
          setIsLoading(false);
        }
      })
      .catch(error => {
        if (!isCancelled) {
          handleError(error);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [handleError]);

  const handleChange = useCallback(changes => {
    setCurrentValues(currentValues => ({ ...currentValues, ...changes }));
  }, []);

  const handleSubmit = useCallback(() => {
    if (!isSaving) {
      setIsSaving(true);

      const toSave = { ...currentValues };
      toSave.boolean_values = serializeBooleanValues(currentValues);
      delete toSave.boolean_false_value;
      delete toSave.boolean_true_value;

      OrgSettings.save(toSave)
        .then(response => {
          const settings = get(response, "settings");
          const parsed = {
            ...settings,
            ...parseBooleanValues(settings.boolean_values),
          };
          setSettings(parsed);
          setCurrentValues({ ...parsed });
          updateClientConfig({
            dateFormat: currentValues.date_format,
            timeFormat: currentValues.time_format,
            dateTimeFormat: `${currentValues.date_format} ${currentValues.time_format}`,
            nullValue: currentValues.null_value,
            booleanValues: [currentValues.boolean_false_value || "false", currentValues.boolean_true_value || "true"],
          });

          updateFormatConfig({
            dateFormat: currentValues.date_format,
            dateTimeFormat: `${currentValues.date_format} ${currentValues.time_format}`,
            integerFormat: currentValues.integer_format,
            floatFormat: currentValues.float_format,
            nullValue: currentValues.null_value,
            booleanValues: [currentValues.boolean_false_value || "false", currentValues.boolean_true_value || "true"],
          });
          syncFormatConfigFromSettings();
        })
        .catch(handleError)
        .finally(() => setIsSaving(false));
    }
  }, [isSaving, currentValues, handleError]);

  return { settings, currentValues, isLoading, isSaving, handleSubmit, handleChange };
}