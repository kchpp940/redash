import React, { createContext, useContext, useState, useCallback, useMemo, useEffect } from "react";
import { visualizationsSettings } from "@/visualizations/visualizationsSettings";

export interface FormatConfig {
  dateFormat: string;
  dateTimeFormat: string;
  integerFormat: string;
  floatFormat: string;
  nullValue: string;
  booleanValues: [string, string];
}

export const DEFAULT_FORMAT_CONFIG: FormatConfig = {
  dateFormat: "DD/MM/YYYY",
  dateTimeFormat: "DD/MM/YYYY HH:mm",
  integerFormat: "0,0",
  floatFormat: "0,0.00",
  nullValue: "null",
  booleanValues: ["false", "true"],
};

let formatConfig: FormatConfig = { ...DEFAULT_FORMAT_CONFIG };

type Listener = () => void;
const listeners: Set<Listener> = new Set();

function notifyListeners() {
  listeners.forEach(listener => listener());
}

export function getFormatConfig(): FormatConfig {
  return formatConfig;
}

export function updateFormatConfig(partial: Partial<FormatConfig>): void {
  formatConfig = { ...formatConfig, ...partial };
  notifyListeners();
}

export function syncFormatConfigFromSettings(): FormatConfig {
  const config: FormatConfig = {
    dateFormat: visualizationsSettings.dateFormat || DEFAULT_FORMAT_CONFIG.dateFormat,
    dateTimeFormat: visualizationsSettings.dateTimeFormat || DEFAULT_FORMAT_CONFIG.dateTimeFormat,
    integerFormat: visualizationsSettings.integerFormat || DEFAULT_FORMAT_CONFIG.integerFormat,
    floatFormat: visualizationsSettings.floatFormat || DEFAULT_FORMAT_CONFIG.floatFormat,
    nullValue: visualizationsSettings.nullValue || DEFAULT_FORMAT_CONFIG.nullValue,
    booleanValues: visualizationsSettings.booleanValues || DEFAULT_FORMAT_CONFIG.booleanValues,
  };
  formatConfig = config;
  notifyListeners();
  return config;
}

export function getNumberFormatForType(columnType: string): string | undefined {
  const config = getFormatConfig();
  if (columnType === "integer") {
    return config.integerFormat;
  }
  if (columnType === "float") {
    return config.floatFormat;
  }
  return undefined;
}

export function getDateTimeFormatForType(columnType: string): string | undefined {
  const config = getFormatConfig();
  if (columnType === "date") {
    return config.dateFormat;
  }
  if (columnType === "datetime") {
    return config.dateTimeFormat;
  }
  return undefined;
}

// React Context
interface FormatConfigContextValue {
  config: FormatConfig;
  updateConfig: (partial: Partial<FormatConfig>) => void;
  syncFromSettings: () => FormatConfig;
}

const FormatConfigContext = createContext<FormatConfigContextValue | null>(null);

export function FormatConfigProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<FormatConfig>(formatConfig);

  useEffect(() => {
    const listener = () => {
      setConfig({ ...formatConfig });
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const updateConfig = useCallback((partial: Partial<FormatConfig>) => {
    updateFormatConfig(partial);
  }, []);

  const syncFromSettings = useCallback(() => {
    return syncFormatConfigFromSettings();
  }, []);

  const value = useMemo(
    () => ({ config, updateConfig, syncFromSettings }),
    [config, updateConfig, syncFromSettings]
  );

  return <FormatConfigContext.Provider value={value}>{children}</FormatConfigContext.Provider>;
}

export function useFormatConfig(): FormatConfigContextValue {
  const context = useContext(FormatConfigContext);
  if (!context) {
    return {
      config: getFormatConfig(),
      updateConfig: updateFormatConfig,
      syncFromSettings: syncFormatConfigFromSettings,
    };
  }
  return context;
}