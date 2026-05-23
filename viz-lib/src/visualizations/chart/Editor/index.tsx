/* eslint-disable react/prop-types */
import React from "react";
import createTabbedEditor from "@/components/visualizations/editor/createTabbedEditor";

import GeneralSettings from "./GeneralSettings";
import XAxisSettings from "./XAxisSettings";
import YAxisSettings from "./YAxisSettings";
import SeriesSettings from "./SeriesSettings";
import ColorsSettings from "./ColorsSettings";
import DataLabelsSettings from "./DataLabelsSettings";
import CustomChartSettings from "./CustomChartSettings";
import ChartConfigSummary from "./ChartConfigSummary";

import "./editor.less";

const isCustomChart = (options: any) => options.globalSeriesType === "custom";
const isPieChart = (options: any) => options.globalSeriesType === "pie";
const isColumnLineArea = (options: any) =>
  options.globalSeriesType === "column" ||
  options.globalSeriesType === "line" ||
  options.globalSeriesType === "area";

function withSummary(Component: any) {
  return function ChartEditorTabWithSummary(props: any) {
    return (
      <React.Fragment>
        {isColumnLineArea(props.options) && <ChartConfigSummary {...props} />}
        <Component {...props} />
      </React.Fragment>
    );
  };
}

export default createTabbedEditor([
  {
    key: "General",
    title: "General",
    component: (props: any) => (
      <React.Fragment>
        {isColumnLineArea(props.options) && <ChartConfigSummary {...props} />}
        <GeneralSettings {...props} />
        {isCustomChart(props.options) && <CustomChartSettings {...props} />}
      </React.Fragment>
    ),
  },
  {
    key: "XAxis",
    title: ({ swappedAxes }: any) => (!swappedAxes ? "X Axis" : "Y Axis"),
    component: withSummary(XAxisSettings),
    isAvailable: (options: any) => !isCustomChart(options) && !isPieChart(options),
  },
  {
    key: "YAxis",
    title: ({ swappedAxes }: any) => (!swappedAxes ? "Y Axis" : "X Axis"),
    component: withSummary(YAxisSettings),
    isAvailable: (options: any) => !isCustomChart(options) && !isPieChart(options),
  },
  {
    key: "Series",
    title: "Series",
    component: withSummary(SeriesSettings),
    isAvailable: (options: any) => !isCustomChart(options),
  },
  {
    key: "Colors",
    title: "Colors",
    component: withSummary(ColorsSettings),
    isAvailable: (options: any) => !isCustomChart(options),
  },
  {
    key: "DataLabels",
    title: "Data Labels",
    component: DataLabelsSettings,
    isAvailable: (options: any) => !isCustomChart(options),
  },
]);
