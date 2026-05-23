import { get } from "lodash";

export const ErrorType = {
  INVALID_API_KEY: "invalid_api_key",
  PUBLIC_URLS_DISABLED: "public_urls_disabled",
  PERMISSION_DENIED: "permission_denied",
  UNSAFE_PARAMETERS: "unsafe_parameters",
  MISSING_PARAMETER: "missing_parameter",
  INVALID_PARAMETER: "invalid_parameter",
  CACHE_MISS: "cache_miss",
  CONNECTION_ERROR: "connection_error",
  DATA_SOURCE_PAUSED: "data_source_paused",
  MISSING_DATA_SOURCE: "missing_data_source",
  HTTP_ERROR: "http_error",
  UNKNOWN_ERROR: "unknown_error",
};

export function adaptQueryResultError(error) {
  if (!error) {
    return {
      message: "Unknown error occurred. Please try again later.",
      errorType: ErrorType.UNKNOWN_ERROR,
    };
  }

  if (error.getError && error.getErrorType) {
    return {
      message: error.getError() || "Unknown error occurred.",
      errorType: error.getErrorType() || ErrorType.UNKNOWN_ERROR,
    };
  }

  const responseData = get(error, "response.data", {});
  const httpStatus = get(error, "response.status");

  if (responseData.job && responseData.job.status === 4) {
    return {
      message: responseData.job.error || "Query execution failed.",
      errorType: responseData.job.error_type || ErrorType.UNKNOWN_ERROR,
    };
  }

  if (responseData.message) {
    return {
      message: responseData.message,
      errorType: responseData.error_type || `http_error_${httpStatus || "unknown"}`,
    };
  }

  return {
    message: error.message || "Unknown error occurred. Please try again later.",
    errorType: ErrorType.UNKNOWN_ERROR,
  };
}

export function adaptDashboardError(error) {
  if (!error) {
    return {
      message: "Failed to load dashboard.",
      errorType: ErrorType.UNKNOWN_ERROR,
    };
  }

  const responseData = get(error, "response.data", {});
  const httpStatus = get(error, "response.status");

  if (responseData.message) {
    return {
      message: responseData.message,
      errorType: responseData.error_type || `http_error_${httpStatus || "unknown"}`,
    };
  }

  if (responseData.job && responseData.job.status === 4) {
    return {
      message: responseData.job.error || "Failed to load dashboard.",
      errorType: responseData.job.error_type || ErrorType.UNKNOWN_ERROR,
    };
  }

  return {
    message: error.message || "Failed to load dashboard.",
    errorType: ErrorType.UNKNOWN_ERROR,
  };
}

export function adaptQueryError(error) {
  if (!error) {
    return {
      message: "Failed to load query.",
      errorType: ErrorType.UNKNOWN_ERROR,
    };
  }

  if (error.getError && error.getErrorType) {
    return {
      message: error.getError() || "Unknown error occurred.",
      errorType: error.getErrorType() || ErrorType.UNKNOWN_ERROR,
    };
  }

  const responseData = get(error, "response.data", {});
  const httpStatus = get(error, "response.status");

  if (responseData.message) {
    return {
      message: responseData.message,
      errorType: responseData.error_type || `http_error_${httpStatus || "unknown"}`,
    };
  }

  if (responseData.job && responseData.job.status === 4) {
    return {
      message: responseData.job.error || "Failed to load query.",
      errorType: responseData.job.error_type || ErrorType.UNKNOWN_ERROR,
    };
  }

  return {
    message: error.message || "Failed to load query.",
    errorType: ErrorType.UNKNOWN_ERROR,
  };
}

export default {
  ErrorType,
  adaptQueryResultError,
  adaptDashboardError,
  adaptQueryError,
};
