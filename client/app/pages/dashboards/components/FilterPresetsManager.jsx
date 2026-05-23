import { map, isEmpty } from "lodash";
import React, { useState, useCallback, useMemo } from "react";
import PropTypes from "prop-types";
import Button from "antd/lib/button";
import Menu from "antd/lib/menu";
import Dropdown from "antd/lib/dropdown";
import Input from "antd/lib/input";
import Modal from "antd/lib/modal";
import Popconfirm from "antd/lib/popconfirm";
import Checkbox from "antd/lib/checkbox";
import Tag from "antd/lib/tag";
import Tooltip from "antd/lib/tooltip";
import SaveOutlined from "@ant-design/icons/SaveOutlined";
import BookOutlined from "@ant-design/icons/BookOutlined";
import DeleteOutlined from "@ant-design/icons/DeleteOutlined";
import WarningOutlined from "@ant-design/icons/WarningOutlined";
import "./FilterPresetsManager.less";

function FilterPresetsManager({
  presets,
  loading,
  onApply,
  onSave,
  onDelete,
  filters,
  globalParameters,
  activePresetId,
  activePresetName,
  editable,
  getPresetValidation,
}) {
  const [saveDialogVisible, setSaveDialogVisible] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [makePublic, setMakePublic] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSave = useCallback(() => {
    const name = presetName.trim();
    if (!name) {
      return;
    }
    setSaving(true);
    onSave(name, { filters, globalParameters, isPublic: makePublic })
      .then(() => {
        setPresetName("");
        setMakePublic(false);
        setSaveDialogVisible(false);
      })
      .finally(() => setSaving(false));
  }, [presetName, makePublic, onSave, filters, globalParameters]);

  const closeDialog = useCallback(() => {
    setPresetName("");
    setMakePublic(false);
    setSaveDialogVisible(false);
  }, []);

  const hasFiltersOrParams = !isEmpty(filters) || !isEmpty(globalParameters);

  const presetValidations = useMemo(() => {
    const result = {};
    map(presets, (preset) => {
      result[preset.id] = getPresetValidation
        ? getPresetValidation(preset, filters, globalParameters)
        : { isValid: true };
    });
    return result;
  }, [presets, filters, globalParameters, getPresetValidation]);

  const applyPreset = useCallback(
    (preset) => {
      onApply(preset, filters, globalParameters);
    },
    [onApply, filters, globalParameters]
  );

  const getWarningTooltip = useCallback((preset) => {
    const validation = presetValidations[preset.id];
    if (!validation || validation.isValid) return null;

    const parts = [];
    if (validation.missingFilters && validation.missingFilters.length > 0) {
      parts.push(`Missing filters: ${validation.missingFilters.join(", ")}`);
    }
    if (validation.missingParameters && validation.missingParameters.length > 0) {
      parts.push(`Missing params: ${validation.missingParameters.join(", ")}`);
    }
    if (validation.typeMismatchedFilters && validation.typeMismatchedFilters.length > 0) {
      parts.push(`Type mismatch filters: ${validation.typeMismatchedFilters.join(", ")}`);
    }
    if (validation.typeMismatchedParameters && validation.typeMismatchedParameters.length > 0) {
      parts.push(
        `Type mismatch params: ${validation.typeMismatchedParameters.join(", ")}`
      );
    }
    return parts.length > 0 ? parts.join(" | ") : null;
  }, [presetValidations]);

  const menu = (
    <Menu selectedKeys={activePresetId ? [`preset-${activePresetId}`] : []}>
      {isEmpty(presets) ? (
        <Menu.Item disabled>No saved presets</Menu.Item>
      ) : (
        map(presets, (preset) => {
          const validation = presetValidations[preset.id];
          const isPartialInvalid = validation && !validation.isValid;
          const warningTip = getWarningTooltip(preset);

          return (
            <Menu.Item key={`preset-${preset.id}`}>
              <div className="filter-preset-menu-item">
                <span
                  className="filter-preset-name"
                  onClick={() => applyPreset(preset)}
                >
                  {isPartialInvalid && (
                    <Tooltip title={warningTip}>
                      <WarningOutlined className="preset-warning-icon" />
                    </Tooltip>
                  )}
                  {preset.name}
                  {preset.is_public && (
                    <Tag className="m-l-5 preset-public-tag">Public</Tag>
                  )}
                  {activePresetId === preset.id && (
                    <Tag color="blue" className="m-l-5">
                      Active
                    </Tag>
                  )}
                  {isPartialInvalid && (
                    <Tag color="orange" className="m-l-5">
                      Partially Invalid
                    </Tag>
                  )}
                </span>
                {editable && (
                  <Popconfirm
                    title="Delete this preset?"
                    onConfirm={(e) => {
                      e.stopPropagation();
                      onDelete(preset.id);
                    }}
                    okText="Delete"
                    cancelText="Cancel"
                  >
                    <DeleteOutlined
                      className="filter-preset-delete"
                      onClick={(e) => e.stopPropagation()}
                    />
                  </Popconfirm>
                )}
              </div>
            </Menu.Item>
          );
        })
      )}
    </Menu>
  );

  return (
    <div className="filter-presets-manager">
      {activePresetName && (
        <Tag color="blue" className="m-r-5 active-preset-tag">
          Preset: {activePresetName}
        </Tag>
      )}
      <Dropdown overlay={menu} trigger={["click"]} disabled={isEmpty(presets)}>
        <Button className="m-r-5" disabled={isEmpty(presets)}>
          <BookOutlined />
          {loading ? " Loading..." : " Load Preset"}
        </Button>
      </Dropdown>
      {editable && (
        <Button
          type="primary"
          onClick={() => setSaveDialogVisible(true)}
          disabled={!hasFiltersOrParams}
        >
          <SaveOutlined /> Save as Preset
        </Button>
      )}

      <Modal
        title="Save Filter Preset"
        visible={saveDialogVisible}
        onOk={handleSave}
        onCancel={closeDialog}
        confirmLoading={saving}
        okText="Save"
        cancelText="Cancel"
      >
        <div className="m-b-10">
          <Input
            placeholder="Enter preset name"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            onPressEnter={handleSave}
            maxLength={255}
            autoFocus
          />
        </div>
        <div className="m-b-10">
          <Checkbox checked={makePublic} onChange={(e) => setMakePublic(e.target.checked)}>
            Make this preset available on shared (public) dashboard
          </Checkbox>
        </div>
        <div className="text-muted">
          Saves current filter selections and parameter values.
        </div>
      </Modal>
    </div>
  );
}

FilterPresetsManager.propTypes = {
  presets: PropTypes.array.isRequired,
  loading: PropTypes.bool,
  onApply: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  filters: PropTypes.array,
  globalParameters: PropTypes.array,
  activePresetId: PropTypes.number,
  activePresetName: PropTypes.string,
  editable: PropTypes.bool,
  getPresetValidation: PropTypes.func,
};

FilterPresetsManager.defaultProps = {
  loading: false,
  filters: [],
  globalParameters: [],
  activePresetId: null,
  activePresetName: null,
  editable: true,
  getPresetValidation: null,
};

export default FilterPresetsManager;
