import datetime
import signal
import socket
import time
from contextlib import contextmanager

from funcy import flatten
from rq import Queue, Worker
from rq.job import Job
from rq.registry import FailedJobRegistry, StartedJobRegistry

from redash import __version__, redis_connection, rq_redis_connection, settings
from redash.models import Dashboard, DataSource, Query, QueryResult, Widget, db


def get_redis_status():
    info = redis_connection.info()
    return {
        "redis_used_memory": info["used_memory"],
        "redis_used_memory_human": info["used_memory_human"],
    }


def get_object_counts():
    status = {}
    status["queries_count"] = Query.query.count()
    if settings.FEATURE_SHOW_QUERY_RESULTS_COUNT:
        status["query_results_count"] = QueryResult.query.count()
        status["unused_query_results_count"] = QueryResult.unused(settings.QUERY_RESULTS_CLEANUP_MAX_AGE).count()
    status["dashboards_count"] = Dashboard.query.count()
    status["widgets_count"] = Widget.query.count()
    return status


def get_queues_status():
    return {queue.name: {"size": len(queue)} for queue in Queue.all(connection=rq_redis_connection)}


def get_db_sizes():
    database_metrics = []
    queries = [
        [
            "Query Results Size",
            "select pg_total_relation_size('query_results') as size from (select 1) as a",
        ],
        ["Redash DB Size", "select pg_database_size(current_database()) as size"],
    ]
    for query_name, query in queries:
        result = db.session.execute(query).first()
        database_metrics.append([query_name, result[0]])

    return database_metrics


def get_status():
    status = {"version": __version__, "workers": []}
    status.update(get_redis_status())
    status.update(get_object_counts())
    status["manager"] = redis_connection.hgetall("redash:status")
    status["manager"]["queues"] = get_queues_status()
    status["database_metrics"] = {}
    status["database_metrics"]["metrics"] = get_db_sizes()

    return status


def rq_job_ids():
    queues = Queue.all(connection=rq_redis_connection)

    started_jobs = [StartedJobRegistry(queue=q).get_job_ids() for q in queues]
    queued_jobs = [q.job_ids for q in queues]

    return flatten(started_jobs + queued_jobs)


def fetch_jobs(job_ids):
    return [
        {
            "id": job.id,
            "name": job.func_name,
            "origin": job.origin,
            "enqueued_at": job.enqueued_at,
            "started_at": job.started_at,
            "meta": job.meta,
        }
        for job in Job.fetch_many(job_ids, connection=rq_redis_connection)
        if job is not None
    ]


def rq_queues():
    return {
        q.name: {
            "name": q.name,
            "started": fetch_jobs(StartedJobRegistry(queue=q).get_job_ids()),
            "queued": len(q.job_ids),
        }
        for q in sorted(Queue.all(), key=lambda q: q.name)
    }


def describe_job(job):
    return "{} ({})".format(job.id, job.func_name.split(".").pop()) if job else None


def rq_workers():
    return [
        {
            "name": w.name,
            "hostname": w.hostname,
            "pid": w.pid,
            "queues": ", ".join([q.name for q in w.queues]),
            "state": w.state,
            "last_heartbeat": w.last_heartbeat,
            "birth_date": w.birth_date,
            "current_job": describe_job(w.get_current_job()),
            "successful_jobs": w.successful_job_count,
            "failed_jobs": w.failed_job_count,
            "total_working_time": w.total_working_time,
        }
        for w in Worker.all()
    ]


def rq_status():
    return {"queues": rq_queues(), "workers": rq_workers()}


# -----------------------------------------------------------------------------
# Execution-chain diagnostics
# -----------------------------------------------------------------------------

_HEALTHY = "healthy"
_UNHEALTHY = "unhealthy"
_DEGRADED = "degraded"
_UNKNOWN = "unknown"


class _DiagnosticsTimeout(Exception):
    """Raised when a diagnostics operation exceeds its time budget."""


@contextmanager
def _time_limit(seconds):
    """Context manager enforcing a wall-clock time limit via SIGALRM.

    Only works on the main thread; falls back to a no-op on platforms that
    don't support SIGALRM (e.g. Windows) or when called from a non-main thread.
    """
    if seconds <= 0 or not hasattr(signal, "SIGALRM"):
        yield
        return

    def _handler(signum, frame):
        raise _DiagnosticsTimeout("exceeded {}s limit".format(seconds))

    old_handler = signal.signal(signal.SIGALRM, _handler)
    signal.alarm(seconds)
    try:
        yield
    finally:
        signal.alarm(0)
        signal.signal(signal.SIGALRM, old_handler)


def _clamp(value, minimum, maximum):
    return max(minimum, min(value, maximum))


def diagnose_redis():
    """Ping Redis and return basic connection/memory status."""
    status = _HEALTHY
    info = {}
    error = None
    try:
        info["ping"] = redis_connection.ping()
        raw = redis_connection.info("default")
        info.update(
            {
                "used_memory_human": raw.get("used_memory_human"),
                "connected_clients": raw.get("connected_clients"),
                "uptime_in_seconds": raw.get("uptime_in_seconds"),
                "role": raw.get("role"),
            }
        )
    except Exception as exc:  # noqa: BLE001
        status = _UNHEALTHY
        error = "{}: {}".format(exc.__class__.__name__, str(exc))
    return {
        "component": "redis",
        "status": status,
        "host": settings.REDIS_URL,
        "info": info,
        "error": error,
    }


def diagnose_rq_workers(stale_seconds=60):
    """Check whether at least one RQ worker is alive and consuming."""
    status = _HEALTHY
    error = None
    workers_payload = []
    try:
        all_workers = list(Worker.all(connection=rq_redis_connection))
        now = datetime.datetime.utcnow()
        alive = []
        for w in all_workers:
            last_hb = w.last_heartbeat
            seconds_ago = None
            if last_hb is not None:
                seconds_ago = (now - last_hb).total_seconds()
            is_alive = bool(last_hb and seconds_ago is not None and seconds_ago <= stale_seconds)
            workers_payload.append(
                {
                    "name": w.name,
                    "hostname": w.hostname,
                    "pid": w.pid,
                    "state": w.state,
                    "queues": [q.name for q in w.queues],
                    "last_heartbeat": str(last_hb) if last_hb else None,
                    "seconds_since_heartbeat": seconds_ago,
                    "alive": is_alive,
                    "current_job": describe_job(w.get_current_job()),
                    "successful_jobs": w.successful_job_count,
                    "failed_jobs": w.failed_job_count,
                }
            )
            if is_alive:
                alive.append(w)
        if not all_workers:
            status = _UNHEALTHY
            error = "No RQ workers registered in Redis."
        elif not alive:
            status = _UNHEALTHY
            error = (
                "No RQ worker heartbeat within {}s; workers may have crashed or lost "
                "Redis connectivity."
            ).format(stale_seconds)
    except Exception as exc:  # noqa: BLE001
        status = _UNHEALTHY
        error = "{}: {}".format(exc.__class__.__name__, str(exc))

    return {
        "component": "rq_workers",
        "status": status,
        "error": error,
        "workers": workers_payload,
    }


def diagnose_queues(pending_threshold=30):
    """Summarize queue depth and jobs stuck in STARTED for too long."""
    status = _HEALTHY
    error = None
    queues_payload = {}
    long_running = []
    failed_count = 0
    try:
        now = datetime.datetime.utcnow()
        for q in Queue.all(connection=rq_redis_connection):
            started_ids = StartedJobRegistry(queue=q).get_job_ids()
            failed_count += len(FailedJobRegistry(queue=q).get_job_ids())
            running_jobs = []
            for job in Job.fetch_many(started_ids, connection=rq_redis_connection):
                if job is None:
                    continue
                started_at = getattr(job, "started_at", None) or getattr(job, "enqueued_at", None)
                age_seconds = (now - started_at).total_seconds() if started_at else None
                info = {
                    "id": job.id,
                    "func": job.func_name,
                    "origin": job.origin,
                    "enqueued_at": str(job.enqueued_at) if job.enqueued_at else None,
                    "started_at": str(started_at) if started_at else None,
                    "age_seconds": age_seconds,
                    "meta": job.meta,
                }
                running_jobs.append(info)
                if age_seconds is not None and age_seconds > pending_threshold * 60:
                    long_running.append({"queue": q.name, **info})
            queues_payload[q.name] = {
                "queued_count": len(q),
                "started_count": len(started_ids),
                "running_jobs": running_jobs,
            }
        if long_running:
            status = _DEGRADED
            error = (
                "{} job(s) have been pending/running for more than {} minutes."
            ).format(len(long_running), pending_threshold)
    except Exception as exc:  # noqa: BLE001
        status = _UNHEALTHY
        error = "{}: {}".format(exc.__class__.__name__, str(exc))

    return {
        "component": "rq_queues",
        "status": status,
        "error": error,
        "queues": queues_payload,
        "failed_total": failed_count,
        "long_running_jobs": long_running,
    }


def diagnose_data_sources(probe=False, timeout_seconds=0, max_sources=None):
    """List data sources and optionally probe connectivity.

    Args:
        probe: If True, issue a noop_query to each data source.
        timeout_seconds: Per-source probe timeout in seconds. 0 uses the configured
            default from ``settings.DATA_SOURCE_PROBE_TIMEOUT``.
        max_sources: Maximum number of data sources to inspect. ``None`` uses the
            configured default from ``settings.DIAGNOSTICS_MAX_DATA_SOURCES``.
    """
    if timeout_seconds <= 0:
        timeout_seconds = settings.DATA_SOURCE_PROBE_TIMEOUT
    if max_sources is None:
        max_sources = settings.DIAGNOSTICS_MAX_DATA_SOURCES

    status = _HEALTHY
    error = None
    data_sources = []
    partial = False
    truncated = False
    timed_out_count = 0

    try:
        rows = DataSource.query.order_by(DataSource.id).limit(max_sources + 1).all()
        total_count = len(rows)
        if len(rows) > max_sources:
            truncated = True
            rows = rows[:max_sources]
        failing = 0
        for ds in rows:
            ds_payload = {
                "id": ds.id,
                "name": ds.name,
                "type": ds.type,
                "org_id": ds.org_id,
                "paused": ds.paused,
                "pause_reason": ds.pause_reason,
                "queue_name": ds.queue_name,
            }
            if probe:
                try:
                    with _time_limit(timeout_seconds):
                        ds.query_runner.test_connection()
                    ds_payload["connection"] = "ok"
                except _DiagnosticsTimeout:
                    ds_payload["connection"] = "timeout"
                    ds_payload["connection_error"] = "probe timed out after {}s".format(timeout_seconds)
                    timed_out_count += 1
                    failing += 1
                except Exception as exc:  # noqa: BLE001
                    ds_payload["connection"] = "error"
                    ds_payload["connection_error"] = "{}: {}".format(exc.__class__.__name__, str(exc))
                    failing += 1
            else:
                ds_payload["connection"] = "skipped"
            data_sources.append(ds_payload)
        if probe and failing:
            status = _DEGRADED
            parts = []
            if failing - timed_out_count > 0:
                parts.append("{} failed".format(failing - timed_out_count))
            if timed_out_count > 0:
                parts.append("{} timed out".format(timed_out_count))
            error = "{} data source(s): {}.".format(failing, ", ".join(parts))
        if truncated or timed_out_count > 0:
            partial = True
    except Exception as exc:  # noqa: BLE001
        status = _UNHEALTHY
        error = "{}: {}".format(exc.__class__.__name__, str(exc))

    return {
        "component": "data_sources",
        "status": status,
        "error": error,
        "probe": probe,
        "probe_timeout_seconds": timeout_seconds,
        "data_sources": data_sources,
        "total_data_sources": total_count if 'total_count' in locals() else len(data_sources),
        "truncated": truncated,
        "partial": partial,
    }


def diagnose_query_results():
    """Check that query_results table is reachable and summarize recent writes."""
    status = _HEALTHY
    error = None
    info = {}
    try:
        info["total_count"] = QueryResult.query.count()
        latest = QueryResult.query.order_by(QueryResult.retrieved_at.desc()).first()
        info["latest_retrieved_at"] = str(latest.retrieved_at) if latest and latest.retrieved_at else None
        info["latest_id"] = latest.id if latest else None
        info["latest_data_source_id"] = latest.data_source_id if latest else None
        info["latest_runtime"] = latest.runtime if latest else None
    except Exception as exc:  # noqa: BLE001
        status = _UNHEALTHY
        error = "{}: {}".format(exc.__class__.__name__, str(exc))
    return {
        "component": "query_results",
        "status": status,
        "error": error,
        "info": info,
    }


def diagnose_web_api():
    """Best-effort self-check that the Flask app can serve requests."""
    status = _HEALTHY
    error = None
    info = {}
    try:
        # Lazy import to avoid circular imports at module load time.
        from flask import current_app

        info["app_name"] = current_app.name
        info["testing"] = current_app.testing
        info["debug"] = current_app.debug
        # Quick sanity: can we open a test client without error?
        client = current_app.test_client()
        info["test_client_available"] = client is not None
    except Exception as exc:  # noqa: BLE001
        status = _UNKNOWN
        error = "{}: {}".format(exc.__class__.__name__, str(exc))
    return {
        "component": "web_api",
        "status": status,
        "error": error,
        "info": info,
        "hostname": socket.gethostname(),
    }


def _overall_status(components):
    """Roll up the component statuses into a single verdict."""
    statuses = {c["status"] for c in components}
    if _UNHEALTHY in statuses:
        return _UNHEALTHY
    if _DEGRADED in statuses:
        return _DEGRADED
    if _UNKNOWN in statuses and _HEALTHY not in statuses:
        return _UNKNOWN
    return _HEALTHY


def diagnose_execution_chain(
    probe_data_sources=False,
    pending_threshold_minutes=30,
    stale_worker_seconds=60,
    top_suspicious=10,
    timeout_seconds=0,
):
    """Run the full execution-chain health check and return a unified report.

    In addition to per-component status, this also identifies the top N
    suspicious jobs (long-pending / stuck) and classifies faults into
    well-known categories so operators can see at a glance *what* is
    broken (not just *where*).

    Safety:
      - ``top_suspicious`` is capped at ``settings.DIAGNOSTICS_TOP_SUSPICIOUS_MAX``.
      - ``timeout_seconds`` (0 = use ``settings.DIAGNOSTICS_TIMEOUT``) bounds the
        total wall-clock time spent; if exceeded, the report is flagged as
        ``partial`` with ``timed_out=True`` and only the components collected
        before the timeout are included.
      - Data source probes use ``settings.DATA_SOURCE_PROBE_TIMEOUT`` per source.
    """
    if timeout_seconds <= 0:
        timeout_seconds = settings.DIAGNOSTICS_TIMEOUT
    top_suspicious = _clamp(top_suspicious, 0, settings.DIAGNOSTICS_TOP_SUSPICIOUS_MAX)

    _start = time.monotonic()
    _timed_out = False
    _partial = False
    components_run = []

    def _elapsed():
        return time.monotonic() - _start

    def _budget_remaining():
        return timeout_seconds - _elapsed()

    # --- Per-component checks with per-step budget ---------------------------
    comp_web = None
    comp_redis = None
    comp_workers = None
    comp_queues = None
    comp_qr = None
    comp_ds = None

    try:
        comp_web = diagnose_web_api()
        components_run.append("web_api")
    except Exception as exc:
        comp_web = {
            "component": "web_api",
            "status": _UNKNOWN,
            "error": "{}: {}".format(exc.__class__.__name__, str(exc)),
        }
        _partial = True

    if _budget_remaining() > 0:
        try:
            comp_redis = diagnose_redis()
            components_run.append("redis")
        except Exception as exc:
            comp_redis = {
                "component": "redis",
                "status": _UNKNOWN,
                "error": "{}: {}".format(exc.__class__.__name__, str(exc)),
            }
            _partial = True
    else:
        _timed_out = True

    if not _timed_out and _budget_remaining() > 0:
        try:
            comp_workers = diagnose_rq_workers(stale_seconds=stale_worker_seconds)
            components_run.append("rq_workers")
        except Exception as exc:
            comp_workers = {
                "component": "rq_workers",
                "status": _UNKNOWN,
                "error": "{}: {}".format(exc.__class__.__name__, str(exc)),
                "workers": [],
            }
            _partial = True
    else:
        _timed_out = True

    if not _timed_out and _budget_remaining() > 0:
        try:
            comp_queues = diagnose_queues(pending_threshold=pending_threshold_minutes)
            components_run.append("rq_queues")
        except Exception as exc:
            comp_queues = {
                "component": "rq_queues",
                "status": _UNKNOWN,
                "error": "{}: {}".format(exc.__class__.__name__, str(exc)),
                "queues": {},
                "long_running_jobs": [],
            }
            _partial = True
    else:
        _timed_out = True

    if not _timed_out and _budget_remaining() > 0:
        try:
            comp_qr = diagnose_query_results()
            components_run.append("query_results")
        except Exception as exc:
            comp_qr = {
                "component": "query_results",
                "status": _UNKNOWN,
                "error": "{}: {}".format(exc.__class__.__name__, str(exc)),
                "info": {},
            }
            _partial = True
    else:
        _timed_out = True

    if not _timed_out and _budget_remaining() > 0:
        try:
            comp_ds = diagnose_data_sources(
                probe=probe_data_sources,
                timeout_seconds=min(
                    max(_budget_remaining(), 1),
                    settings.DATA_SOURCE_PROBE_TIMEOUT,
                ),
            )
            components_run.append("data_sources")
            if comp_ds.get("partial"):
                _partial = True
        except Exception as exc:
            comp_ds = {
                "component": "data_sources",
                "status": _UNKNOWN,
                "error": "{}: {}".format(exc.__class__.__name__, str(exc)),
                "data_sources": [],
            }
            _partial = True
    else:
        _timed_out = True
        comp_ds = {
            "component": "data_sources",
            "status": _UNKNOWN,
            "error": "skipped due to timeout",
            "data_sources": [],
        }

    components = [
        c for c in [comp_web, comp_redis, comp_workers, comp_queues, comp_qr, comp_ds]
        if c is not None
    ]

    # --- Fault classification -------------------------------------------------
    categories = {
        "queue_stuck": [],
        "worker_not_consuming": [],
        "data_source_unavailable": [],
        "query_result_not_written": [],
        "redis_connection_issue": [],
        "other": [],
    }

    if comp_redis and comp_redis["status"] == _UNHEALTHY:
        categories["redis_connection_issue"].append(
            {"component": "redis", "error": comp_redis.get("error")}
        )

    if comp_workers:
        workers_alive = [
            w for w in comp_workers.get("workers", []) if w.get("alive")
        ]
        if not workers_alive and comp_workers.get("workers"):
            categories["worker_not_consuming"].append(
                {
                    "component": "rq_workers",
                    "error": comp_workers.get("error")
                    or "All workers have stale heartbeats (>{:.0f}s).".format(stale_worker_seconds),
                }
            )
        if not comp_workers.get("workers"):
            categories["worker_not_consuming"].append(
                {"component": "rq_workers", "error": "No RQ workers registered."}
            )
    else:
        workers_alive = []

    if comp_queues:
        for qname, qinfo in comp_queues.get("queues", {}).items():
            if qinfo.get("queued_count", 0) > 0 and not workers_alive:
                categories["queue_stuck"].append(
                    {
                        "queue": qname,
                        "queued_count": qinfo["queued_count"],
                        "reason": "Queued jobs but no alive workers.",
                    }
                )
        for jr in comp_queues.get("long_running_jobs", []):
            categories["queue_stuck"].append(
                {
                    "queue": jr.get("queue"),
                    "job_id": jr.get("id"),
                    "age_seconds": jr.get("age_seconds"),
                    "reason": "Job pending/running > {:.0f} min.".format(pending_threshold_minutes),
                }
            )

    if comp_ds:
        for ds in comp_ds.get("data_sources", []):
            if ds.get("connection") in ("error", "timeout"):
                categories["data_source_unavailable"].append(
                    {
                        "data_source_id": ds["id"],
                        "data_source_name": ds["name"],
                        "error": ds.get("connection_error"),
                    }
                )
            if ds.get("paused"):
                categories["data_source_unavailable"].append(
                    {
                        "data_source_id": ds["id"],
                        "data_source_name": ds["name"],
                        "error": "Paused: {}".format(ds.get("pause_reason") or "n/a"),
                    }
                )

    if comp_qr:
        if comp_qr["status"] == _UNHEALTHY:
            categories["query_result_not_written"].append(
                {"component": "query_results", "error": comp_qr.get("error")}
            )
        elif comp_qr.get("info", {}).get("latest_retrieved_at") is None:
            categories["query_result_not_written"].append(
                {"component": "query_results", "error": "No query_results rows exist yet."}
            )

    classified_components = set()
    for cat_items in categories.values():
        for item in cat_items:
            if "component" in item:
                classified_components.add(item["component"])
    for c in components:
        if c["status"] != _HEALTHY and c["component"] not in classified_components:
            categories["other"].append(
                {"component": c["component"], "error": c.get("error")}
            )

    # --- Top N suspicious jobs (only if budget remains) -----------------------
    suspicious = []
    if not _timed_out and top_suspicious > 0 and comp_queues:
        try:
            for jr in comp_queues.get("long_running_jobs", []):
                if _budget_remaining() <= 0:
                    _timed_out = True
                    _partial = True
                    break
                try:
                    brief = diagnose_job(jr["id"], probe_data_source=False)
                    suspicious.append(brief)
                    if len(suspicious) >= top_suspicious:
                        break
                except Exception:
                    continue
        except Exception:
            pass

    if not _timed_out and len(suspicious) < top_suspicious and comp_queues:
        try:
            for qname, qinfo in comp_queues.get("queues", {}).items():
                if _budget_remaining() <= 0:
                    _timed_out = True
                    _partial = True
                    break
                if qinfo.get("queued_count", 0) == 0:
                    continue
                scan_limit = min(
                    qinfo["queued_count"],
                    settings.DIAGNOSTICS_DATA_SCAN_LIMIT,
                )
                for jid in Queue(qname, connection=rq_redis_connection).job_ids[:scan_limit]:
                    if _budget_remaining() <= 0:
                        _timed_out = True
                        _partial = True
                        break
                    if len(suspicious) >= top_suspicious:
                        break
                    try:
                        brief = diagnose_job(jid, probe_data_source=False)
                        suspicious.append(brief)
                    except Exception:
                        continue
                if len(suspicious) >= top_suspicious:
                    break
        except Exception:
            pass

    # --- Fault list (backward-compatible) ------------------------------------
    faults = []
    for c in components:
        if c["status"] in (_UNHEALTHY, _DEGRADED):
            faults.append(
                {
                    "component": c["component"],
                    "status": c["status"],
                    "error": c.get("error"),
                }
            )

    # Add a synthetic fault if we timed out or were partial
    if _timed_out:
        faults.append(
            {
                "component": "diagnostics",
                "status": _DEGRADED,
                "error": "Diagnostics timed out after {:.1f}s (limit: {}s). "
                "Some components may be incomplete.".format(_elapsed(), timeout_seconds),
            }
        )
        categories["other"].append(
            {
                "component": "diagnostics",
                "error": "timed out at {:.1f}s (limit {}s)".format(_elapsed(), timeout_seconds),
            }
        )

    return {
        "version": __version__,
        "generated_at": datetime.datetime.utcnow().isoformat() + "Z",
        "overall_status": _overall_status(components),
        "components": {c["component"]: c for c in components},
        "components_run": components_run,
        "timed_out": _timed_out,
        "partial": _partial or _timed_out,
        "duration_seconds": round(_elapsed(), 3),
        "timeout_budget_seconds": timeout_seconds,
        "top_suspicious_requested": top_suspicious,
        "top_suspicious_max_allowed": settings.DIAGNOSTICS_TOP_SUSPICIOUS_MAX,
        "faults": faults,
        "fault_categories": {
            k: v for k, v in categories.items() if v
        },
        "top_suspicious_jobs": suspicious,
        "summary": {
            "healthy": sum(1 for c in components if c["status"] == _HEALTHY),
            "unhealthy": sum(1 for c in components if c["status"] == _UNHEALTHY),
            "degraded": sum(1 for c in components if c["status"] == _DEGRADED),
            "unknown": sum(1 for c in components if c["status"] == _UNKNOWN),
            "total": len(components),
        },
    }


# -----------------------------------------------------------------------------
# Single-query / single-job trace diagnostics
# -----------------------------------------------------------------------------


def diagnose_job(job_id, probe_data_source=False):
    """Trace a specific RQ job to see why it is (or was) pending.

    Returns a structured dict covering: job metadata, queue, worker,
    data source (with optional connectivity probe) and related
    query_result record.
    """
    from redash.tasks.worker import Job as CancellableJob

    now = datetime.datetime.utcnow()
    try:
        job = CancellableJob.fetch(job_id, connection=rq_redis_connection)
    except Exception as exc:
        return {
            "job_id": job_id,
            "status": _UNHEALTHY,
            "error": "Cannot fetch job: {}: {}".format(exc.__class__.__name__, str(exc)),
        }

    meta = job.meta or {}
    status = job.get_status()

    job_info = {
        "id": job.id,
        "status": status,
        "func_name": job.func_name,
        "origin": job.origin,
        "enqueued_at": str(job.enqueued_at) if job.enqueued_at else None,
        "started_at": str(job.started_at) if job.started_at else None,
        "ended_at": str(job.ended_at) if job.ended_at else None,
        "timeout": job.timeout,
        "result_ttl": job.result_ttl,
        "failure_ttl": job.failure_ttl,
        "is_cancelled": job.is_cancelled,
        "meta": meta,
        "result": None,
    }

    if job.result is not None:
        if isinstance(job.result, dict) and "error" in job.result:
            job_info["result"] = {"error": job.result["error"]}
        elif isinstance(job.result, Exception):
            job_info["result"] = {"error": "{}: {}".format(job.result.__class__.__name__, str(job.result))}
        else:
            job_info["result"] = {"query_result_id": job.result}

    # Find the worker currently processing this job (if any)
    worker_info = None
    try:
        for w in Worker.all(connection=rq_redis_connection):
            current = w.get_current_job()
            if current and current.id == job_id:
                worker_info = {
                    "name": w.name,
                    "hostname": w.hostname,
                    "pid": w.pid,
                    "state": w.state,
                    "last_heartbeat": str(w.last_heartbeat) if w.last_heartbeat else None,
                    "seconds_since_heartbeat": (
                        (now - w.last_heartbeat).total_seconds() if w.last_heartbeat else None
                    ),
                }
                break
    except Exception:
        pass

    # Queue info
    queue_info = None
    try:
        queues = Queue.all(connection=rq_redis_connection)
        for q in queues:
            if q.name == job.origin:
                queue_info = {
                    "name": q.name,
                    "queued_count": len(q),
                }
                break
    except Exception:
        pass

    # Data source info (from job meta)
    data_source_info = None
    ds = None
    ds_id = meta.get("data_source_id")
    if ds_id:
        try:
            ds = DataSource.query.get(ds_id)
            if ds:
                data_source_info = {
                    "id": ds.id,
                    "name": ds.name,
                    "type": ds.type,
                    "paused": ds.paused,
                    "pause_reason": ds.pause_reason,
                    "queue_name": ds.queue_name,
                    "scheduled_queue_name": ds.scheduled_queue_name,
                    "connection": "skipped",
                }
                if probe_data_source:
                    try:
                        with _time_limit(settings.DATA_SOURCE_PROBE_TIMEOUT):
                            ds.query_runner.test_connection()
                        data_source_info["connection"] = "ok"
                    except _DiagnosticsTimeout:
                        data_source_info["connection"] = "timeout"
                        data_source_info["connection_error"] = "probe timed out after {}s".format(
                            settings.DATA_SOURCE_PROBE_TIMEOUT
                        )
                    except Exception as exc:
                        data_source_info["connection"] = "error"
                        data_source_info["connection_error"] = "{}: {}".format(
                            exc.__class__.__name__, str(exc)
                        )
        except Exception:
            pass

    # query_result lookup
    query_result_info = None
    query_id = meta.get("query_id")
    if query_id:
        try:
            q = Query.query.get(query_id)
            if q:
                query_result_info = {
                    "query_id": q.id,
                    "query_name": q.name,
                    "query_hash": q.query_hash,
                    "latest_query_data_id": q.latest_query_data_id,
                    "latest_query_data_retrieved_at": (
                        str(q.latest_query_data.retrieved_at) if q.latest_query_data else None
                    ),
                }
        except Exception:
            pass

    # Also look up by result value if job finished
    if job.is_finished and isinstance(job.result, (int, str)):
        try:
            qr = QueryResult.query.get(job.result)
            if qr:
                if query_result_info is None:
                    query_result_info = {}
                query_result_info["result"] = {
                    "id": qr.id,
                    "runtime": qr.runtime,
                    "retrieved_at": str(qr.retrieved_at),
                    "data_source_id": qr.data_source_id,
                    "row_count": len(qr.data.get("rows", [])) if qr.data else None,
                }
        except Exception:
            pass

    # Overall verdict
    overall = _HEALTHY
    errors = []
    if status == "failed":
        overall = _UNHEALTHY
        errors.append("Job has FAILED.")
    elif job.is_cancelled:
        overall = _UNHEALTHY
        errors.append("Job was CANCELLED.")
    elif status == "started":
        if job.started_at:
            age = (now - job.started_at).total_seconds()
            if job.timeout and age > job.timeout + 60:
                overall = _DEGRADED
                errors.append(
                    "Job STARTED {}s ago but exceeded timeout {}s (+60s grace).".format(
                        int(age), job.timeout
                    )
                )
        if worker_info is None:
            overall = _DEGRADED
            errors.append("Job is STARTED but no worker claims to be processing it (worker may have died).")
    elif status == "queued":
        if job.enqueued_at:
            age = (now - job.enqueued_at).total_seconds()
            if age > 300:
                overall = _DEGRADED
                errors.append(
                    "Job has been QUEUED for {}s (> 5 min); check worker/queue health."
                    .format(int(age))
                )
        if worker_info is None:
            errors.append("No active worker found; queued jobs won't be consumed.")

    if data_source_info and data_source_info.get("connection") == "error":
        overall = _UNHEALTHY
        errors.append("Data source connection failed: {}".format(data_source_info.get("connection_error")))
    if ds and ds.paused:
        overall = _DEGRADED
        errors.append("Data source '{}' is PAUSED (reason: {}).".format(ds.name, ds.pause_reason or "n/a"))

    return {
        "job_id": job_id,
        "overall_status": overall,
        "generated_at": now.isoformat() + "Z",
        "job": job_info,
        "worker": worker_info,
        "queue": queue_info,
        "data_source": data_source_info,
        "query_result": query_result_info,
        "errors": errors,
    }


def diagnose_query(query_id, probe_data_source=False):
    """Trace a saved query to see its latest RQ job and query_result state.

    Combines the query's own state with the linked RQ job (if any) and
    most recent query_result.
    """
    try:
        q = Query.query.get(query_id)
    except Exception as exc:
        return {
            "query_id": query_id,
            "status": _UNHEALTHY,
            "error": "Cannot load query: {}: {}".format(exc.__class__.__name__, str(exc)),
        }

    if q is None:
        return {
            "query_id": query_id,
            "status": _UNHEALTHY,
            "error": "Query not found.",
        }

    query_info = {
        "id": q.id,
        "name": q.name,
        "query_hash": q.query_hash,
        "data_source_id": q.data_source_id,
        "data_source_name": q.data_source.name if q.data_source else None,
        "latest_query_data_id": q.latest_query_data_id,
        "latest_query_data_retrieved_at": (
            str(q.latest_query_data.retrieved_at) if q.latest_query_data else None
        ),
        "runtime": q.runtime,
    }

    # Try to find a related RQ job: first via job_lock, then scan queues
    related_job = None
    if q.data_source:
        lock_key = "query_hash_job:{}:{}".format(q.data_source.id, q.query_hash)
        try:
            locked_job_id = redis_connection.get(lock_key)
            if locked_job_id:
                if isinstance(locked_job_id, bytes):
                    locked_job_id = locked_job_id.decode("utf-8")
                related_job = diagnose_job(locked_job_id, probe_data_source=probe_data_source)
        except Exception:
            pass

    # If no locked job, try scanning queues for this query_id in job meta
    if related_job is None:
        try:
            for q_obj in Queue.all(connection=rq_redis_connection):
                job_ids = list(q_obj.job_ids) + list(
                    StartedJobRegistry(queue=q_obj).get_job_ids()
                )
                # Limit how many jobs we inspect per queue to avoid runaway scans.
                job_ids = job_ids[: settings.DIAGNOSTICS_DATA_SCAN_LIMIT]
                for jid in job_ids:
                    try:
                        from redash.tasks.worker import Job as CancellableJob

                        j = CancellableJob.fetch(jid, connection=rq_redis_connection)
                        if (j.meta or {}).get("query_id") == query_id:
                            related_job = diagnose_job(jid, probe_data_source=probe_data_source)
                            break
                    except Exception:
                        continue
                if related_job:
                    break
        except Exception:
            pass

    # Data source probe
    data_source_info = None
    if q.data_source and probe_data_source:
        try:
            with _time_limit(settings.DATA_SOURCE_PROBE_TIMEOUT):
                q.data_source.query_runner.test_connection()
            data_source_info = {"connection": "ok"}
        except _DiagnosticsTimeout:
            data_source_info = {
                "connection": "timeout",
                "connection_error": "probe timed out after {}s".format(
                    settings.DATA_SOURCE_PROBE_TIMEOUT
                ),
            }
        except Exception as exc:
            data_source_info = {
                "connection": "error",
                "connection_error": "{}: {}".format(exc.__class__.__name__, str(exc)),
            }

    return {
        "query_id": query_id,
        "generated_at": datetime.datetime.utcnow().isoformat() + "Z",
        "query": query_info,
        "related_job": related_job,
        "data_source_connection": data_source_info,
    }
