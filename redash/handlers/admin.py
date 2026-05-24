from flask import request
from flask_login import current_user, login_required

from redash import models, redis_connection
from redash.authentication import current_org
from redash.handlers import routes
from redash.handlers.base import json_response, record_event
from redash.monitor import diagnose_execution_chain, diagnose_job, diagnose_query, rq_status
from redash.permissions import require_super_admin
from redash.serializers import QuerySerializer
from redash.utils import json_loads


@routes.route("/api/admin/queries/outdated", methods=["GET"])
@require_super_admin
@login_required
def outdated_queries():
    manager_status = redis_connection.hgetall("redash:status")
    query_ids = json_loads(manager_status.get("query_ids", "[]"))
    if query_ids:
        outdated_queries = (
            models.Query.query.outerjoin(models.QueryResult)
            .filter(models.Query.id.in_(query_ids))
            .order_by(models.Query.created_at.desc())
        )
    else:
        outdated_queries = []

    record_event(
        current_org,
        current_user._get_current_object(),
        {
            "action": "list",
            "object_type": "outdated_queries",
        },
    )

    response = {
        "queries": QuerySerializer(outdated_queries, with_stats=True, with_last_modified_by=False).serialize(),
        "updated_at": manager_status["last_refresh_at"],
    }
    return json_response(response)


@routes.route("/api/admin/queries/rq_status", methods=["GET"])
@require_super_admin
@login_required
def queries_rq_status():
    record_event(
        current_org,
        current_user._get_current_object(),
        {"action": "list", "object_type": "rq_status"},
    )

    return json_response(rq_status())


@routes.route("/api/admin/diagnostics/execution_chain", methods=["GET"])
@require_super_admin
@login_required
def admin_diagnostics_execution_chain():
    """Full execution-chain health check (read-only)."""
    record_event(
        current_org,
        current_user._get_current_object(),
        {"action": "diagnostics", "object_type": "execution_chain"},
    )
    probe = request.args.get("probe_data_sources", "").lower() in ("1", "true", "yes")
    pending_threshold = int(request.args.get("pending_threshold_minutes", 30))
    stale_worker = int(request.args.get("stale_worker_seconds", 60))
    top = int(request.args.get("top", 10))
    timeout = int(request.args.get("timeout", 0))
    return json_response(
        diagnose_execution_chain(
            probe_data_sources=probe,
            pending_threshold_minutes=pending_threshold,
            stale_worker_seconds=stale_worker,
            top_suspicious=top,
            timeout_seconds=timeout,
        )
    )


@routes.route("/api/admin/diagnostics/trace", methods=["GET"])
@require_super_admin
@login_required
def admin_diagnostics_trace():
    """Trace a single query or RQ job (read-only).

    Query parameters (at least one required):
      - job_id   : RQ Job ID
      - query_id : Saved Query ID
      - probe_data_source : 1/true/yes to probe the data source
    """
    job_id = request.args.get("job_id")
    query_id = request.args.get("query_id")
    probe = request.args.get("probe_data_source", "").lower() in ("1", "true", "yes")

    if job_id and query_id:
        return json_response(
            {"error": "Provide only one of job_id or query_id."},
            status=400,
        )
    if not job_id and not query_id:
        return json_response(
            {"error": "Provide job_id or query_id."},
            status=400,
        )

    record_event(
        current_org,
        current_user._get_current_object(),
        {
            "action": "diagnostics",
            "object_type": "trace",
            "job_id": job_id,
            "query_id": query_id,
        },
    )

    if job_id:
        report = diagnose_job(job_id, probe_data_source=probe)
    else:
        report = diagnose_query(int(query_id), probe_data_source=probe)

    return json_response(report)
