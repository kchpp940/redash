import csv
import io

import xlsxwriter
from dateutil.parser import isoparse as parse_date
from funcy import project, rpartial

from redash.authentication.org_resolving import current_org
from redash.query_runner import TYPE_BOOLEAN, TYPE_DATE, TYPE_DATETIME, TYPE_INTEGER, TYPE_FLOAT


def _convert_format(fmt):
    return (
        fmt.replace("DD", "%d")
        .replace("MM", "%m")
        .replace("YYYY", "%Y")
        .replace("YY", "%y")
        .replace("HH", "%H")
        .replace("mm", "%M")
        .replace("ss", "%S")
        .replace("SSS", "%f")
    )


def get_format_config():
    return {
        "dateFormat": current_org.get_setting("date_format"),
        "dateTimeFormat": "{} {}".format(
            current_org.get_setting("date_format"),
            current_org.get_setting("time_format"),
        ),
        "integerFormat": current_org.get_setting("integer_format"),
        "floatFormat": current_org.get_setting("float_format"),
        "nullValue": current_org.get_setting("null_value"),
        "booleanValues": current_org.get_setting("boolean_values"),
    }


def _convert_bool(value, boolean_values):
    if value is True:
        return boolean_values[1]
    elif value is False:
        return boolean_values[0]
    return value


def _convert_null(value, null_value):
    if value is None:
        return null_value
    return value


def _convert_datetime(value, fmt):
    if not value:
        return value

    try:
        parsed = parse_date(value)
        ret = parsed.strftime(fmt)
    except Exception:
        return value

    return ret


def _convert_number(value, fmt):
    if value is None or value == "":
        return ""
    try:
        if isinstance(value, (int, float)):
            return value
    except (TypeError, ValueError):
        pass
    return value


def _get_column_lists(columns):
    config = get_format_config()
    date_format = _convert_format(config["dateFormat"])
    datetime_format = _convert_format(config["dateTimeFormat"])
    null_value = config["nullValue"]
    boolean_values = config["booleanValues"] or ["false", "true"]

    special_types = {
        TYPE_BOOLEAN: lambda v: _convert_null(
            _convert_bool(v, boolean_values), null_value
        ),
        TYPE_DATE: lambda v: _convert_null(
            _convert_datetime(v, date_format), null_value
        ),
        TYPE_DATETIME: lambda v: _convert_null(
            _convert_datetime(v, datetime_format), null_value
        ),
        TYPE_INTEGER: lambda v: _convert_null(_convert_number(v, config["integerFormat"]), null_value),
        TYPE_FLOAT: lambda v: _convert_null(_convert_number(v, config["floatFormat"]), null_value),
    }

    fieldnames = []
    special_columns = dict()

    for col in columns:
        fieldnames.append(col["name"])

        for col_type in special_types.keys():
            if col["type"] == col_type:
                special_columns[col["name"]] = special_types[col_type]

    return fieldnames, special_columns


def _get_xlsx_column_formats(columns):
    config = get_format_config()
    date_format = _convert_format(config["dateFormat"])
    datetime_format = _convert_format(config["dateTimeFormat"])
    null_value = config["nullValue"]
    boolean_values = config["booleanValues"] or ["false", "true"]

    column_formats = {}
    for col in columns:
        col_type = col["type"]
        if col_type == TYPE_BOOLEAN:
            column_formats[col["name"]] = {
                "type": "boolean",
                "nullValue": null_value,
                "booleanValues": boolean_values,
            }
        elif col_type == TYPE_DATE:
            column_formats[col["name"]] = {
                "type": "date",
                "format": date_format,
                "nullValue": null_value,
            }
        elif col_type == TYPE_DATETIME:
            column_formats[col["name"]] = {
                "type": "datetime",
                "format": datetime_format,
                "nullValue": null_value,
            }
        elif col_type in (TYPE_INTEGER, TYPE_FLOAT):
            column_formats[col["name"]] = {
                "type": "number",
                "nullValue": null_value,
            }
        else:
            column_formats[col["name"]] = {
                "type": "string",
                "nullValue": null_value,
            }

    return column_formats


def _format_xlsx_value(value, col_format):
    if value is None:
        return col_format.get("nullValue", "")

    fmt_type = col_format["type"]

    if fmt_type == "boolean":
        if value is True:
            return col_format["booleanValues"][1]
        elif value is False:
            return col_format["booleanValues"][0]
        return str(value)

    if fmt_type in ("date", "datetime"):
        return _convert_datetime(value, col_format["format"])

    if fmt_type == "number":
        return value

    return value


def serialize_query_result(query_result, is_api_user):
    if is_api_user:
        publicly_needed_keys = ["data", "retrieved_at"]
        return project(query_result.to_dict(), publicly_needed_keys)
    else:
        return query_result.to_dict()


def serialize_query_result_to_dsv(query_result, delimiter):
    s = io.StringIO()

    query_data = query_result.data

    fieldnames, special_columns = _get_column_lists(query_data["columns"] or [])

    writer = csv.DictWriter(s, extrasaction="ignore", fieldnames=fieldnames, delimiter=delimiter)
    writer.writeheader()

    for row in query_data["rows"]:
        for col_name, converter in special_columns.items():
            if col_name in row:
                row[col_name] = converter(row[col_name])

        writer.writerow(row)

    return s.getvalue()


def serialize_query_result_to_xlsx(query_result):
    output = io.BytesIO()

    query_data = query_result.data
    book = xlsxwriter.Workbook(output, {"constant_memory": True})
    sheet = book.add_worksheet("result")

    column_names = []
    column_formats = _get_xlsx_column_formats(query_data["columns"] or [])

    for c, col in enumerate(query_data["columns"]):
        sheet.write(0, c, col["name"])
        column_names.append(col["name"])

    for r, row in enumerate(query_data["rows"]):
        for c, name in enumerate(column_names):
            v = row.get(name)
            col_format = column_formats.get(name, {})
            v = _format_xlsx_value(v, col_format)
            if isinstance(v, (dict, list)):
                v = str(v)
            sheet.write(r + 1, c, v)

    book.close()

    return output.getvalue()