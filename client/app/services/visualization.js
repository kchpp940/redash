import { axios } from "@/services/axios";
import { pick } from "lodash";

const saveOrCreateUrl = data => (data.id ? `api/visualizations/${data.id}` : "api/visualizations");

const Visualization = {
  save: data => axios.post(saveOrCreateUrl(data), pick(data, ["id", "type", "name", "description", "options", "query_id"])),
  delete: data => axios.delete(`api/visualizations/${data.id}`),
};

export default Visualization;
