import json
import sys

import click
from flask.cli import AppGroup

from redash import settings
from redash.monitor import diagnose_execution_chain, diagnose_job, diagnose_query

manager = AppGroup(help="Diagnostics for the query execution chain.")


@manager.command()
@click.option(
    "--probe-data-sources/--no-probe-data-sources",
    default=False,
    help="Issue a trivial query (noop_query) to each configured data source. Disabled by default "
    "because it can take time and may hit external databases.",
)
@click.option(
    "--pending-threshold-minutes",
    default=30,
    show_default=True,
    type=int,
    help="A running/queued job older than this threshold is reported as long-pending.",
)
@click.option(
    "--stale-worker-seconds",
    default=60,
    show_default=True,
    type=int,
    help="A worker whose latest heartbeat is older than this value is considered stale.",
)
@click.option(
    "--top",
    "top_suspicious",
    default=10,
    show_default=True,
    type=int,
    help="Number of top suspicious (long-pending / stuck) jobs to include in the report. "
    "Capped at REDASH_DIAGNOSTICS_TOP_MAX (default {}).".format(settings.DIAGNOSTICS_TOP_SUSPICIOUS_MAX),
)
@click.option(
    "--timeout",
    "timeout_seconds",
    default=0,
    show_default=True,
    type=int,
    help="Total wall-clock time limit in seconds for the entire diagnostics run. "
    "0 uses REDASH_DIAGNOSTICS_TIMEOUT (default {}s).".format(settings.DIAGNOSTICS_TIMEOUT),
)
@click.option(
    "--plain/--json",
    "plain",
    default=False,
    help="Emit a compact human-friendly summary in addition to JSON.",
)
def execution_chain(
    probe_data_sources,
    pending_threshold_minutes,
    stale_worker_seconds,
    top_suspicious,
    timeout_seconds,
    plain,
):
    """Run the full query execution-chain health check.

    Inspects the following components in one pass:

    \b
      * Web API        - Flask app self-check / test-client availability
      * Redis          - connectivity, memory, clients, uptime
      * RQ workers     - presence, heartbeat staleness, current job
      * RQ queues      - queue depth, started jobs, failed jobs, long-pending jobs
      * query_results  - table reachability and most recent write
      * data sources   - list (optionally probed with noop_query)

    In addition to per-component status, the report includes:

    \b
      * fault_categories     - bucketed into queue_stuck / worker_not_consuming /
                               data_source_unavailable / query_result_not_written /
                               redis_connection_issue / other
      * top_suspicious_jobs  - per-job trace (job_id, queue, worker, data_source,
                               query_result) for the top N stuck/pending jobs

    Safety:
      * --top is capped at REDASH_DIAGNOSTICS_TOP_MAX ({})
      * --timeout bounds total wall-clock time; if exceeded the report is
        flagged as ``partial`` / ``timed_out``

    Exit status is 0 when overall_status is 'healthy', 1 otherwise.
    """.format(settings.DIAGNOSTICS_TOP_SUSPICIOUS_MAX)
    report = diagnose_execution_chain(
        probe_data_sources=probe_data_sources,
        pending_threshold_minutes=pending_threshold_minutes,
        stale_worker_seconds=stale_worker_seconds,
        top_suspicious=top_suspicious,
        timeout_seconds=timeout_seconds,
    )

    if plain:
        summary = report.get("summary", {})
        click.secho(
            "Redash execution-chain diagnosis: overall_status={}  "
            "(healthy={}, degraded={}, unhealthy={}, unknown={})".format(
                report.get("overall_status"),
                summary.get("healthy", 0),
                summary.get("degraded", 0),
                summary.get("unhealthy", 0),
                summary.get("unknown", 0),
            ),
            fg="green" if report.get("overall_status") == "healthy" else "red",
            bold=True,
        )

        # --- Safety / meta info ---
        click.echo(
            "  duration={:.1f}s  budget={}s  components_run={}  top_requested={}/{}".format(
                report.get("duration_seconds", 0),
                report.get("timeout_budget_seconds", 0),
                len(report.get("components_run", [])),
                report.get("top_suspicious_requested", 0),
                report.get("top_suspicious_max_allowed", 0),
            )
        )
        if report.get("timed_out"):
            click.secho(
                "  *** TIMED OUT ***  Report is partial; some components were skipped.",
                fg="red",
                bold=True,
            )
        elif report.get("partial"):
            click.secho(
                "  *** PARTIAL ***  Some components were truncated or had errors.",
                fg="yellow",
            )

        # --- Fault categories (grouped view) ---
        cats = report.get("fault_categories") or {}
        if cats:
            click.echo("")
            click.echo("Fault categories:")
            cat_labels = {
                "queue_stuck": ("QUEUE STUCK", "red"),
                "worker_not_consuming": ("WORKER NOT CONSUMING", "red"),
                "data_source_unavailable": ("DATA SOURCE UNAVAILABLE", "yellow"),
                "query_result_not_written": ("QUERY RESULT NOT WRITTEN", "yellow"),
                "redis_connection_issue": ("REDIS CONNECTION ISSUE", "red"),
                "other": ("OTHER", "yellow"),
            }
            for cat_key, items in cats.items():
                label, color = cat_labels.get(cat_key, (cat_key.upper(), "yellow"))
                click.secho("  [{}]  {} issue(s)".format(label, len(items)), fg=color, bold=True)
                for item in items:
                    parts = []
                    for k, v in item.items():
                        if k in ("component", "queue", "job_id", "data_source_id", "data_source_name"):
                            parts.append("{}={}".format(k, v))
                    if item.get("error"):
                        parts.append("error={}".format(item["error"]))
                    elif item.get("reason"):
                        parts.append("reason={}".format(item["reason"]))
                    click.secho("      - {}".format(" | ".join(parts)), fg=color)

        # --- Top suspicious jobs ---
        top_jobs = report.get("top_suspicious_jobs") or []
        if top_jobs:
            click.echo("")
            click.secho("Top {} suspicious job(s):".format(len(top_jobs)), fg="yellow", bold=True)
            for tj in top_jobs:
                job = tj.get("job") or {}
                worker = tj.get("worker")
                ds = tj.get("data_source") or {}
                qr = tj.get("query_result") or {}
                click.echo(
                    "  - job={} status={} queue={} enqueued_at={}".format(
                        job.get("id"),
                        job.get("status"),
                        job.get("origin"),
                        job.get("enqueued_at"),
                    )
                )
                if worker:
                    click.echo(
                        "    worker={} (pid={}, hb={}s ago)".format(
                            worker.get("name"),
                            worker.get("pid"),
                            worker.get("seconds_since_heartbeat"),
                        )
                    )
                else:
                    click.echo("    worker=<none>")
                if ds:
                    click.echo(
                        "    data_source={} (id={}, paused={}, conn={})".format(
                            ds.get("name"),
                            ds.get("id"),
                            ds.get("paused"),
                            ds.get("connection"),
                        )
                    )
                if qr:
                    click.echo(
                        "    query_result={} (retrieved_at={})".format(
                            qr.get("latest_query_data_id"),
                            qr.get("latest_query_data_retrieved_at"),
                        )
                    )
                for err in tj.get("errors", [])[:2]:
                    click.secho("    issue: {}".format(err), fg="red")

        click.echo("")
        click.echo("--- Full JSON report ---")

    click.echo(json.dumps(report, indent=2, default=str))

    if report.get("overall_status") != "healthy":
        sys.exit(1)


@manager.command()
@click.option(
    "--job-id",
    "job_id",
    default=None,
    help="RQ Job ID to trace.",
)
@click.option(
    "--query-id",
    "query_id",
    default=None,
    type=int,
    help="Saved Query ID to trace.",
)
@click.option(
    "--probe-data-source/--no-probe-data-source",
    default=False,
    help="Probe the data source associated with the job/query.",
)
@click.option(
    "--plain/--json",
    "plain",
    default=False,
    help="Emit a compact human-friendly summary in addition to JSON.",
)
def trace(job_id, query_id, probe_data_source, plain):
    """Trace a single query or RQ job to diagnose why it is pending.

    Exactly one of --job-id / --query-id must be provided.

    The report shows: job metadata, queue depth, consuming worker (if any),
    data source state, and related query_result record.
    """
    if job_id and query_id:
        click.secho("Please provide only one of --job-id or --query-id.", fg="red", err=True)
        sys.exit(2)
    if not job_id and not query_id:
        click.secho("Please provide --job-id or --query-id.", fg="red", err=True)
        sys.exit(2)

    if job_id:
        report = diagnose_job(job_id, probe_data_source=probe_data_source)
    else:
        report = diagnose_query(query_id, probe_data_source=probe_data_source)

    if plain:
        overall = report.get("overall_status", report.get("status", "unknown"))
        click.secho(
            "Trace report: overall_status={}".format(overall),
            fg="green" if overall == "healthy" else "red",
            bold=True,
        )
        if report.get("errors"):
            click.echo("Issues detected:")
            for err in report["errors"]:
                click.secho("  - {}".format(err), fg="red")
        click.echo("")
        click.echo("--- Full JSON report ---")

    click.echo(json.dumps(report, indent=2, default=str))
