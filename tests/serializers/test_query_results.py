import csv
import io

from redash.serializers import (
    serialize_query_result,
    serialize_query_result_to_dsv,
    serialize_query_result_to_xlsx,
)
from tests import BaseTestCase

try:
    import openpyxl  # noqa: F401

    HAS_OPENPYXL = True
except ImportError:  # pragma: no cover
    HAS_OPENPYXL = False

data = {
    "rows": [
        {"datetime": "2019-05-26T12:39:23.026Z", "bool": True, "date": "2019-05-26"},
        {"datetime": "", "bool": False, "date": ""},
        {"datetime": None, "bool": None, "date": None},
        {"datetime": 459, "bool": None, "date": 123},
        {"datetime": "459", "bool": None, "date": "123"},
    ],
    "columns": [
        {"friendly_name": "bool", "type": "boolean", "name": "bool"},
        {"friendly_name": "date", "type": "datetime", "name": "datetime"},
        {"friendly_name": "date", "type": "date", "name": "date"},
    ],
}

nested_data = {
    "rows": [
        {"obj": {"a": 1, "b": "x"}, "arr": [1, 2, 3], "scalar": "hello"},
        {"obj": None, "arr": None, "scalar": None},
    ],
    "columns": [
        {"friendly_name": "obj", "type": "string", "name": "obj"},
        {"friendly_name": "arr", "type": "string", "name": "arr"},
        {"friendly_name": "scalar", "type": "string", "name": "scalar"},
    ],
}


class QueryResultSerializationTest(BaseTestCase):
    def test_serializes_all_keys_for_authenticated_users(self):
        query_result = self.factory.create_query_result(data={})
        serialized = serialize_query_result(query_result, False)
        self.assertSetEqual(set(query_result.to_dict().keys()), set(serialized.keys()))

    def test_doesnt_serialize_sensitive_keys_for_unauthenticated_users(self):
        query_result = self.factory.create_query_result(data={})
        serialized = serialize_query_result(query_result, True)
        self.assertSetEqual(set(["data", "retrieved_at"]), set(serialized.keys()))


class DsvSerializationTest(BaseTestCase):
    def delimited_content(self, delimiter):
        query_result = self.factory.create_query_result(data=data)
        return serialize_query_result_to_dsv(query_result, delimiter)

    def test_serializes_booleans_correctly(self):
        with self.app.test_request_context("/"):
            parsed = csv.DictReader(io.StringIO(self.delimited_content(",")))
        rows = list(parsed)

        self.assertEqual(rows[0]["bool"], "true")
        self.assertEqual(rows[1]["bool"], "false")
        self.assertEqual(rows[2]["bool"], "null")

    def test_serializes_datatime_with_correct_format(self):
        with self.app.test_request_context("/"):
            parsed = csv.DictReader(io.StringIO(self.delimited_content(",")))
        rows = list(parsed)

        self.assertEqual(rows[0]["datetime"], "26/05/19 12:39")
        self.assertEqual(rows[1]["datetime"], "")
        self.assertEqual(rows[2]["datetime"], "null")
        self.assertEqual(rows[0]["date"], "26/05/19")
        self.assertEqual(rows[1]["date"], "")
        self.assertEqual(rows[2]["date"], "null")

    def test_serializes_datatime_as_is_in_case_of_error(self):
        with self.app.test_request_context("/"):
            parsed = csv.DictReader(io.StringIO(self.delimited_content(",")))
        rows = list(parsed)

        self.assertEqual(rows[3]["datetime"], "459")
        self.assertEqual(rows[3]["date"], "123")

    def test_serializes_tsv_format(self):
        delimiter = "\t"
        with self.app.test_request_context("/"):
            parsed = csv.DictReader(io.StringIO(self.delimited_content(delimiter)), delimiter=delimiter)
        rows = list(parsed)

        self.assertEqual(rows[0]["datetime"], "26/05/19 12:39")
        self.assertEqual(rows[1]["bool"], "false")
        self.assertEqual(rows[2]["date"], "null")
        self.assertEqual(rows[3]["datetime"], "459")

    def test_serializes_nested_objects_as_json(self):
        query_result = self.factory.create_query_result(data=nested_data)
        with self.app.test_request_context("/"):
            csv_content = serialize_query_result_to_dsv(query_result, ",")
        parsed = csv.DictReader(io.StringIO(csv_content))
        rows = list(parsed)

        self.assertEqual(rows[0]["obj"], '{"a":1,"b":"x"}')
        self.assertEqual(rows[0]["arr"], "[1,2,3]")
        self.assertEqual(rows[0]["scalar"], "hello")
        self.assertEqual(rows[1]["obj"], "null")
        self.assertEqual(rows[1]["arr"], "null")
        self.assertEqual(rows[1]["scalar"], "null")


class XlsxSerializationTest(BaseTestCase):
    def _read_xlsx(self, content):
        if not HAS_OPENPYXL:
            self.skipTest("openpyxl is not installed")
        workbook = openpyxl.load_workbook(io.BytesIO(content), data_only=True)
        sheet = workbook.active
        return list(sheet.iter_rows(values_only=True))

    def test_serializes_booleans_and_datetimes_the_same_as_csv(self):
        query_result = self.factory.create_query_result(data=data)
        with self.app.test_request_context("/"):
            xlsx_rows = self._read_xlsx(serialize_query_result_to_xlsx(query_result))
            csv_content = serialize_query_result_to_dsv(query_result, ",")

        csv_rows = list(csv.DictReader(io.StringIO(csv_content)))

        def norm(value):
            return "" if value is None else str(value)

        self.assertEqual(norm(xlsx_rows[1][0]), "true")
        self.assertEqual(norm(xlsx_rows[2][0]), "false")
        self.assertIn(norm(xlsx_rows[3][0]), ("null", "None"))

        self.assertEqual(norm(xlsx_rows[1][1]), "26/05/19 12:39")
        self.assertIn(norm(xlsx_rows[2][1]), ("", "None"))
        self.assertIn(norm(xlsx_rows[3][1]), ("null", "None"))
        self.assertEqual(norm(xlsx_rows[1][2]), "26/05/19")

        self.assertEqual(norm(xlsx_rows[1][1]), csv_rows[0]["datetime"])
        self.assertEqual(norm(xlsx_rows[1][2]), csv_rows[0]["date"])
        self.assertEqual(norm(xlsx_rows[1][0]), csv_rows[0]["bool"])

    def test_serializes_nested_objects_as_json(self):
        query_result = self.factory.create_query_result(data=nested_data)
        with self.app.test_request_context("/"):
            rows = self._read_xlsx(serialize_query_result_to_xlsx(query_result))

        def norm(value):
            return "" if value is None else str(value)

        self.assertEqual(norm(rows[1][0]), '{"a":1,"b":"x"}')
        self.assertEqual(norm(rows[1][1]), "[1,2,3]")
        self.assertEqual(norm(rows[1][2]), "hello")
        self.assertIn(norm(rows[2][0]), ("null", "None"))
        self.assertIn(norm(rows[2][1]), ("null", "None"))
        self.assertIn(norm(rows[2][2]), ("null", "None"))
