import { mergeOptions } from "@/visualizations/shared/mergeOptions";

export type LeafletBaseIconType = "marker" | "rectangle" | "circle" | "rectangle-dot" | "circle-dot" | "doughnut";
export interface MapOptionsType {
  latColName: string;
  lonColName: string;
  classify: any;
  groups: Record<string, any>;
  mapTileUrl: string;
  clusterMarkers: boolean;
  customizeMarkers: boolean;
  iconShape: LeafletBaseIconType;
  iconFont: LeafletBaseIconType;
  foregroundColor: string;
  backgroundColor: string;
  borderColor: string;
  bounds: any;
  tooltip: {
    enabled: boolean;
    template: string;
  };
  popup: {
    enabled: boolean;
    template: string;
  };
}

const DEFAULT_OPTIONS: MapOptionsType = {
  latColName: "lat",
  lonColName: "lon",
  classify: null,
  groups: {},
  mapTileUrl: "//{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  clusterMarkers: true,
  customizeMarkers: false,
  iconShape: "marker",
  iconFont: "circle",
  foregroundColor: "#ffffff",
  backgroundColor: "#356AFF",
  borderColor: "#356AFF",
  bounds: null,
  tooltip: {
    enabled: false,
    template: "",
  },
  popup: {
    enabled: true,
    template: "",
  },
};

export { DEFAULT_OPTIONS };

export default function getOptions(options: MapOptionsType) {
  return mergeOptions({
    defaults: DEFAULT_OPTIONS,
    options,
    postMerge: (result) => {
      // Backward compatibility
      if (result.classify === "none") {
        result.classify = null;
      }

      // Fallback for empty mapTileUrl (might be saved as empty string from Editor)
      result.mapTileUrl = result.mapTileUrl || DEFAULT_OPTIONS.mapTileUrl;

      return result;
    },
  });
}