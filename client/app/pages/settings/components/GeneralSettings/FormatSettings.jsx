import React from "react";
import { SettingsEditorPropTypes, SettingsEditorDefaultProps } from "../prop-types";
import Form from "antd/lib/form";
import Select from "antd/lib/select";
import Input from "antd/lib/input";
import Skeleton from "antd/lib/skeleton";
import DynamicComponent from "@/components/DynamicComponent";
import { clientConfig } from "@/services/auth";

export default function FormatSettings(props) {
  const { values, onChange, loading } = props;

  return (
    <DynamicComponent name="OrganizationSettings.FormatSettings" {...props}>
      <Form.Item label="Date Format">
        {loading ? (
          <Skeleton.Input style={{ width: 300 }} active />
        ) : (
          <Select
            value={values.date_format}
            onChange={value => onChange({ date_format: value })}
            data-test="DateFormatSelect">
            {clientConfig.dateFormatList.map(dateFormat => (
              <Select.Option key={dateFormat} data-test={`DateFormatSelect:${dateFormat}`}>
                {dateFormat}
              </Select.Option>
            ))}
          </Select>
        )}
      </Form.Item>
      <Form.Item label="Time Format">
        {loading ? (
          <Skeleton.Input style={{ width: 300 }} active />
        ) : (
          <Select
            value={values.time_format}
            onChange={value => onChange({ time_format: value })}
            data-test="TimeFormatSelect">
            {clientConfig.timeFormatList.map(timeFormat => (
              <Select.Option key={timeFormat}>{timeFormat}</Select.Option>
            ))}
          </Select>
        )}
      </Form.Item>
      <Form.Item label="Null Value Display">
        {loading ? (
          <Skeleton.Input style={{ width: 300 }} active />
        ) : (
          <Input
            value={values.null_value}
            onChange={event => onChange({ null_value: event.target.value })}
            data-test="NullValueInput"
          />
        )}
      </Form.Item>
      <Form.Item label="Boolean Value for false">
        {loading ? (
          <Skeleton.Input style={{ width: 300 }} active />
        ) : (
          <Input
            value={values.boolean_false_value}
            onChange={event => onChange({ boolean_false_value: event.target.value })}
            data-test="BooleanFalseValueInput"
          />
        )}
      </Form.Item>
      <Form.Item label="Boolean Value for true">
        {loading ? (
          <Skeleton.Input style={{ width: 300 }} active />
        ) : (
          <Input
            value={values.boolean_true_value}
            onChange={event => onChange({ boolean_true_value: event.target.value })}
            data-test="BooleanTrueValueInput"
          />
        )}
      </Form.Item>
    </DynamicComponent>
  );
}

FormatSettings.propTypes = SettingsEditorPropTypes;

FormatSettings.defaultProps = SettingsEditorDefaultProps;