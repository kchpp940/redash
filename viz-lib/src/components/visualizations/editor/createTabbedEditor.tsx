import { isFunction, map, filter } from "lodash";
import React from "react";
import Tabs from "antd/lib/tabs";
import { EditorPropTypes } from "@/visualizations/prop-types";
import { deepMerge, deepMergeWithReplace } from "@/visualizations/shared/mergeOptions";

/**
 * Update strategies used by TabbedEditor when partial editor updates arrive.
 *
 * All strategies now route through the unified deepMerge layer:
 *   - `replace`     : completely replace the options object
 *   - `deepMerge`   : deep merge (objects recursed, arrays replaced)
 *   - `withReplace` : factory returning a deepMerge that replaces whitelisted
 *                     top-level keys entirely (for flat dict-style fields like
 *                     `columnMapping` where stale keys must be purged)
 *
 * The old `shallowMerge` (lodash `extend`) has been removed — it bypassed the
 * unified rules and produced inconsistent behaviour for top-level arrays and
 * nested configurations. Any field that genuinely needs top-level replacement
 * should be listed in the `withReplace` whitelist.
 */
export const UpdateOptionsStrategy = {
  replace: (existingOptions: any, newOptions: any) => deepMerge({}, newOptions),
  deepMerge: (existingOptions: any, newOptions: any) => deepMerge({}, existingOptions, newOptions),
  withReplace: (replaceKeys: string[]) => (existingOptions: any, newOptions: any) =>
    deepMergeWithReplace(replaceKeys)({}, existingOptions, newOptions),
};

/*
(ts-migrate) TODO: Migrate the remaining prop types
...EditorPropTypes
*/
type OwnProps = {
  tabs?: {
    key: string;
    title: string | ((...args: any[]) => any);
    isAvailable?: (...args: any[]) => any;
    component: (...args: any[]) => any;
  }[];
};

const tabbedEditorDefaultProps = {
  tabs: [],
};

type Props = OwnProps & typeof tabbedEditorDefaultProps;

// @ts-expect-error ts-migrate(2339) FIXME: Property 'options' does not exist on type 'Props'.
export function TabbedEditor({ tabs, options, data, onOptionsChange, ...restProps }: Props) {
  const optionsChanged = (newOptions: any, updateStrategy = UpdateOptionsStrategy.deepMerge) => {
    onOptionsChange(updateStrategy(options, newOptions));
  };

  // @ts-expect-error ts-migrate(2322) FIXME: Type '(number | ((() => string) & (() => string)) ... Remove this comment to see the full error message
  tabs = filter(tabs, tab => (isFunction(tab.isAvailable) ? tab.isAvailable(options, data) : true));

  return (
    <Tabs animated={false} tabBarGutter={20}>
      {map(tabs, ({ key, title, component: Component }) => (
        <Tabs.TabPane
          key={key}
          tab={<span data-test={`VisualizationEditor.Tabs.${key}`}>{isFunction(title) ? title(options) : title}</span>}>
          <Component options={options} data={data} onOptionsChange={optionsChanged} {...restProps} />
        </Tabs.TabPane>
      ))}
    </Tabs>
  );
}

TabbedEditor.defaultProps = tabbedEditorDefaultProps;

export default function createTabbedEditor(tabs: any) {
  return function TabbedEditorWrapper(props: any) {
    return <TabbedEditor {...props} tabs={tabs} />;
  };
}
