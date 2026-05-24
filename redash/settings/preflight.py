"""
Unified startup preflight checks for Redash.

This module is deliberately free of transitive imports from the heavy
``redash`` package so it can run from lightweight entrypoints (Docker,
CLI, CI) that may not have Flask/RQ installed yet. It only inspects
environment variables and runs its own socket / file / env checks.

Running :func:`run_preflight` before starting a component (server /
worker / scheduler) fails fast with a clear error message instead of
letting issues bubble up later during query execution, login or page
load.
"""

from __future__ import annotations

import json
import logging
import os
import socket
from collections import namedtuple
from pathlib import Path
from typing import Iterable, List

logger = logging.getLogger(__name__)


CheckResult = namedtuple("CheckResult", ("name", "ok", "detail"))


class PreflightError(Exception):
    """Raised when one or more startup preflight checks fail."""

    def __init__(self, results: List[CheckResult]):
        self.results = results
        failed = [r for r in results if not r.ok]
        super().__init__(
            "Redash preflight failed with {} error(s):\n{}".format(
                len(failed),
                "\n".join("  - [{}] {}".format(r.name, r.detail) for r in failed),
            )
        )


REQUIRED_ENV_VARS = (
    ("REDASH_COOKIE_SECRET", "Flask session signing secret (REDASH_COOKIE_SECRET)"),
)


REQUIRED_COMPOSE_VARS = (
    # Variables that must be present in the compose environment (or env_file)
    # so the backend can start at all.
    "REDASH_COOKIE_SECRET",
)


def _read_env_file(path: str) -> dict:
    """Parse a Docker ``env_file`` into a dict. Returns {} if the file is
    missing or unreadable (missing files are only an issue when the
    variable they should supply is actually required)."""
    result: dict = {}
    if not os.path.isfile(path):
        return result
    try:
        with open(path) as fp:
            for raw in fp:
                line = raw.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, _, value = line.partition("=")
                key = key.strip()
                value = value.strip().strip('"').strip("'")
                if key:
                    result[key] = value
    except OSError:
        pass
    return result


def _compose_merge_environment(service: dict, compose_dir: str) -> dict:
    """Merge ``env_file`` + ``environment`` for a compose service in the
    same order Docker applies them (env_file first, environment overrides).
    YAML anchors are already resolved by PyYAML before we see the dict."""
    merged: dict = {}
    env_files = service.get("env_file") or []
    if isinstance(env_files, str):
        env_files = [env_files]
    for ef in env_files:
        merged.update(_read_env_file(os.path.join(compose_dir, ef)))
    env_section = service.get("environment") or {}
    if isinstance(env_section, dict):
        merged.update(env_section)
    elif isinstance(env_section, list):
        for item in env_section:
            if isinstance(item, str) and "=" in item:
                k, _, v = item.partition("=")
                merged[k.strip()] = v.strip()
    return merged


def _check_compose_env(data: dict, compose_dir: str) -> Iterable[CheckResult]:
    """Check that required env vars are declared in compose services."""
    services = data.get("services") or {}
    for service_name in ("server", "scheduler", "worker"):
        service = services.get(service_name)
        if not service:
            continue
        env = _compose_merge_environment(service, compose_dir)
        for var in REQUIRED_COMPOSE_VARS:
            if var not in env or not env.get(var):
                yield CheckResult(
                    "docker:compose:env:{}:{}".format(service_name, var),
                    False,
                    "Service '{}' is missing {} in its environment or env_file. "
                    "Set it in the service environment block or in the referenced env_file.".format(
                        service_name, var
                    ),
                )
            else:
                yield CheckResult(
                    "docker:compose:env:{}:{}".format(service_name, var),
                    True,
                    "{} in {} is set".format(var, service_name),
                )


def _depends_on_has(data: dict, service_name: str, dep_name: str, condition: str | None = None) -> bool:
    """Return True if ``service_name`` has ``dep_name`` in its depends_on (optionally with a specific condition)."""
    services = data.get("services") or {}
    service = services.get(service_name)
    if not service:
        return False
    depends_on = service.get("depends_on")
    if not depends_on:
        return False
    if isinstance(depends_on, list):
        return dep_name in depends_on
    if isinstance(depends_on, dict):
        dep = depends_on.get(dep_name)
        if not dep:
            return False
        if condition is not None:
            return dep.get("condition", "") == condition
        return True
    return False


def _transitively_ensures(data: dict, service_name: str, backend: str, visited: set | None = None) -> bool:
    """Check if ``service_name`` depends on ``backend`` directly, or depends on
    another Redash service that transitively does."""
    if visited is None:
        visited = set()
    if service_name in visited:
        return False
    visited.add(service_name)

    if _depends_on_has(data, service_name, backend, condition="service_healthy"):
        return True

    services = data.get("services") or {}
    service = services.get(service_name)
    if not service:
        return False
    depends_on = service.get("depends_on")
    redash_services = {"server", "scheduler", "worker"}
    if isinstance(depends_on, dict):
        for dep_name in depends_on:
            if dep_name in redash_services and _transitively_ensures(data, dep_name, backend, visited):
                return True
    elif isinstance(depends_on, list):
        for dep_name in depends_on:
            if dep_name in redash_services and _transitively_ensures(data, dep_name, backend, visited):
                return True
    return False


def _check_compose_depends_on(data: dict) -> Iterable[CheckResult]:
    """Check that services that need Redis/Postgres wait for them to be healthy.

    Accepts transitive dependencies: scheduler -> server (service_healthy) ->
    redis/postgres (service_healthy) is valid because server won't start until
    the backends are healthy."""
    services = data.get("services") or {}
    redis_has_hc = bool((services.get("redis") or {}).get("healthcheck"))
    pg_has_hc = bool((services.get("postgres") or {}).get("healthcheck"))

    for service_name in ("server", "scheduler", "worker"):
        service = services.get(service_name)
        if not service:
            continue
        depends_on = service.get("depends_on")
        if not depends_on:
            yield CheckResult(
                "docker:compose:depends_on:{}".format(service_name),
                False,
                "Service '{}' has no depends_on. It may start before Redis/PostgreSQL are ready.".format(
                    service_name
                ),
            )
            continue

        for backend in ("redis", "postgres"):
            backend_label = backend.capitalize()
            if _depends_on_has(data, service_name, backend, condition="service_healthy"):
                yield CheckResult(
                    "docker:compose:depends_on:{}:{}".format(service_name, backend),
                    True,
                    "Service '{}' waits for {} to be healthy.".format(service_name, backend_label),
                )
            elif _transitively_ensures(data, service_name, backend):
                yield CheckResult(
                    "docker:compose:depends_on:{}:{}".format(service_name, backend),
                    True,
                    "Service '{}' transitively waits for {} via another Redash service with service_healthy.".format(
                        service_name, backend_label
                    ),
                )
            elif _depends_on_has(data, service_name, backend):
                yield CheckResult(
                    "docker:compose:depends_on:{}:{}".format(service_name, backend),
                    False,
                    "Service '{}' depends_on {} but without condition: service_healthy. "
                    "It may start before {} is ready.".format(service_name, backend, backend_label),
                )
            else:
                yield CheckResult(
                    "docker:compose:depends_on:{}:{}".format(service_name, backend),
                    False,
                    "Service '{}' does not depend_on {} (directly or transitively). "
                    "It may start before {} is ready.".format(service_name, backend, backend_label),
                )

    for backend, has_hc in (("redis", redis_has_hc), ("postgres", pg_has_hc)):
        if has_hc:
            yield CheckResult(
                "docker:compose:healthcheck:{}".format(backend),
                True,
                "{} service defines a healthcheck.".format(backend.capitalize()),
            )
        else:
            yield CheckResult(
                "docker:compose:healthcheck:{}".format(backend),
                False,
                "{} service has no healthcheck. Add one so depends_on can use condition: service_healthy.".format(
                    backend.capitalize()
                ),
            )


def _check_compose_url_consistency(data: dict, compose_dir: str) -> Iterable[CheckResult]:
    """Verify URLs in compose environment match what the backend expects."""
    url_vars = (
        # (compose_var, backend_accessor, description)
        ("REDASH_REDIS_URL", _redis_url, "Redis URL"),
        ("REDASH_DATABASE_URL", _database_url, "PostgreSQL URL"),
    )
    services = data.get("services") or {}
    for service_name in ("server", "scheduler", "worker"):
        service = services.get(service_name)
        if not service:
            continue
        env = _compose_merge_environment(service, compose_dir)
        for var, backend_accessor, desc in url_vars:
            compose_val = env.get(var)
            if compose_val is None:
                continue  # covered by the env check above
            backend_val = backend_accessor()
            if compose_val != backend_val:
                yield CheckResult(
                    "docker:compose:url_mismatch:{}:{}".format(service_name, var),
                    False,
                    "{} for service '{}' is {!r} in compose but the backend resolves {!r}. "
                    "Set the matching {} environment variable when running preflight "
                    "outside the container to make these agree.".format(
                        desc, service_name, compose_val, backend_val, var
                    ),
                )
            else:
                yield CheckResult(
                    "docker:compose:url_mismatch:{}:{}".format(service_name, var),
                    True,
                    "{} in compose matches the backend resolution.".format(var),
                )


def _check_compose_file() -> Iterable[CheckResult]:
    """Deep-check of compose.yaml: env, depends_on, healthchecks, URL consistency."""
    compose_path = os.path.join(os.getcwd(), "compose.yaml")
    if not os.path.isfile(compose_path):
        yield CheckResult("docker:compose.yaml", True, "no compose.yaml in cwd (skipping)")
        return
    compose_dir = os.path.dirname(compose_path)
    try:
        import yaml

        with open(compose_path) as fp:
            data = yaml.safe_load(fp) or {}
        services = data.get("services") or {}

        # Service presence (still worth checking)
        missing = [name for name in ("server", "postgres", "redis") if name not in services]
        if missing:
            yield CheckResult(
                "docker:compose:services",
                False,
                "compose.yaml is missing required services: {}".format(", ".join(missing)),
            )
        else:
            yield CheckResult("docker:compose:services", True, "Required services are present.")

        yield from _check_compose_env(data, compose_dir)
        yield from _check_compose_depends_on(data)
        yield from _check_compose_url_consistency(data, compose_dir)
    except Exception as exc:
        yield CheckResult(
            "docker:compose.yaml", False, "compose.yaml could not be parsed: {}".format(exc)
        )


# Mirror the small subset of redash.settings that the preflight cares
# about. Keeping these local avoids importing the heavy ``redash``
# package at preflight time.
def _redis_url():
    return os.environ.get(
        "REDASH_REDIS_URL", os.environ.get("REDIS_URL", "redis://localhost:6379/0")
    )


def _rq_redis_url():
    return os.environ.get("RQ_REDIS_URL", _redis_url())


def _database_url():
    return os.environ.get(
        "REDASH_DATABASE_URL",
        os.environ.get("DATABASE_URL", "postgresql:///postgres"),
    )


def _static_assets_path():
    candidate = os.environ.get(
        "REDASH_STATIC_ASSETS_PATH", "../client/dist/"
    )
    if not os.path.isabs(candidate):
        redash_root = Path(__file__).resolve().parent.parent
        candidate = str(redash_root / candidate)
    return candidate


def _multi_org():
        return _parse_bool(os.environ.get("REDASH_MULTI_ORG", "false"))


def _host():
    return os.environ.get("REDASH_HOST", "")


def _allow_scripts():
    return _parse_bool(os.environ.get("REDASH_ALLOW_SCRIPTS_IN_USER_INPUT", "false"))


def _enforce_csrf():
    return _parse_bool(os.environ.get("REDASH_ENFORCE_CSRF", "false"))


def _parse_bool(value):
    s = (value or "").strip().lower()
    if s in ("yes", "true", "on", "1"):
        return True
    if s in ("no", "false", "off", "0", "none", ""):
        return False
    raise ValueError("Invalid boolean value %r" % value)


def _connectivity_vars():
    return (
        ("REDASH_REDIS_URL", _redis_url(), "Redis"),
        ("REDASH_DATABASE_URL", _database_url(), "PostgreSQL"),
        ("RQ_REDIS_URL", _rq_redis_url(), "RQ Redis"),
    )


def _check_required_env_vars() -> Iterable[CheckResult]:
    """Required environment variables that must always be set."""
    for key, description in REQUIRED_ENV_VARS:
        value = os.environ.get(key)
        if not value:
            yield CheckResult(
                "env:{}".format(key),
                False,
                "Missing required environment variable: {}. See "
                "https://redash.io/help/open-source/admin-guide/secrets for details.".format(description),
            )
        else:
            yield CheckResult("env:{}".format(key), True, "ok")


def _check_feature_flag_consistency() -> Iterable[CheckResult]:
    """Cross-checks between feature flags that must agree front/back-end."""
    if _multi_org() and not _host():
        yield CheckResult(
            "feature:REDASH_HOST",
            False,
            "REDASH_MULTI_ORG is enabled but REDASH_HOST is not set. "
            "Multi-org mode cannot build organization URLs without it.",
        )
    else:
        yield CheckResult("feature:REDASH_HOST", True, "ok")

    if _allow_scripts() and not _enforce_csrf():
        yield CheckResult(
            "feature:CSRF_vs_SCRIPTS",
            False,
            "REDASH_ALLOW_SCRIPTS_IN_USER_INPUT is enabled but "
            "REDASH_ENFORCE_CSRF is disabled. Running custom JS without "
            "CSRF protection is a major security risk.",
        )
    else:
        yield CheckResult("feature:CSRF_vs_SCRIPTS", True, "ok")


def _check_redis_connectivity() -> Iterable[CheckResult]:
    """Verify the configured Redis server is reachable."""
    try:
        import redis
    except ImportError as exc:  # pragma: no cover - defensive
        yield CheckResult("connectivity:redis", False, "redis library missing: {}".format(exc))
        return

    for key, default, label in _connectivity_vars():
        if label not in ("Redis", "RQ Redis"):
            continue
        url = os.environ.get(key) or default
        try:
            client = redis.from_url(url)
            client.ping()
            yield CheckResult("connectivity:{}".format(key), True, "{} reachable".format(label))
        except Exception as exc:
            yield CheckResult(
                "connectivity:{}".format(key),
                False,
                "{} unreachable ({}): {}".format(label, url, exc),
            )


def _parse_postgres_url(url: str) -> dict:
    from urllib.parse import urlparse

    parsed = urlparse(url)
    return {
        "host": parsed.hostname or "localhost",
        "port": parsed.port,
        "user": parsed.username or os.environ.get("PGUSER", "postgres"),
        "password": parsed.password,
        "dbname": parsed.path.lstrip("/") or "postgres",
    }


def _check_postgres_connectivity() -> Iterable[CheckResult]:
    """Verify the configured PostgreSQL server is reachable."""
    url = _database_url()
    try:
        import psycopg2

        parsed = _parse_postgres_url(url)
        conn = psycopg2.connect(
            host=parsed["host"],
            port=parsed.get("port") or 5432,
            user=parsed["user"],
            password=parsed.get("password") or "",
            dbname=parsed["dbname"],
            connect_timeout=5,
        )
        cur = conn.cursor()
        cur.execute("SELECT 1")
        cur.close()
        conn.close()
        yield CheckResult("connectivity:REDASH_DATABASE_URL", True, "PostgreSQL reachable")
    except Exception as exc:
        yield CheckResult(
            "connectivity:REDASH_DATABASE_URL",
            False,
            "PostgreSQL unreachable ({}): {}".format(url, exc),
        )


def _check_static_assets() -> Iterable[CheckResult]:
    """Verify the frontend build output exists when running the server."""
    asset_manifest = os.path.join(_static_assets_path(), "asset-manifest.json")
    if os.path.isfile(asset_manifest):
        yield CheckResult(
            "frontend:asset-manifest", True, "asset-manifest.json found at {}".format(asset_manifest)
        )
        return

    in_dev_server = os.environ.get("FLASK_DEBUG") or os.environ.get("NODE_ENV") == "development"
    if in_dev_server:
        yield CheckResult(
            "frontend:asset-manifest",
            True,
            "asset-manifest.json missing - assuming frontend is built separately (dev mode).",
        )
    else:
        yield CheckResult(
            "frontend:asset-manifest",
            False,
            "Frontend asset manifest not found at {}. Build the frontend with "
            "`make build` before starting the server.".format(asset_manifest),
        )

    version_json = os.path.join(_static_assets_path(), "version.json")
    if os.path.isfile(version_json):
        try:
            with open(version_json) as fp:
                version = json.load(fp)
            yield CheckResult(
                "frontend:version.json",
                True,
                "version.json present (build={})".format(version.get("version", "unknown")),
            )
        except Exception as exc:
            yield CheckResult(
                "frontend:version.json",
                False,
                "version.json could not be parsed: {}".format(exc),
            )


def _check_compose_file() -> Iterable[CheckResult]:
    """Sanity-check the compose.yaml when present in the cwd."""
    compose_path = os.path.join(os.getcwd(), "compose.yaml")
    if not os.path.isfile(compose_path):
        yield CheckResult("docker:compose.yaml", True, "no compose.yaml in cwd (skipping)")
        return
    try:
        import yaml

        with open(compose_path) as fp:
            data = yaml.safe_load(fp) or {}
        services = data.get("services") or {}
        missing = [name for name in ("server", "postgres", "redis") if name not in services]
        if missing:
            yield CheckResult(
                "docker:compose.yaml",
                False,
                "compose.yaml is missing required services: {}".format(", ".join(missing)),
            )
        else:
            yield CheckResult("docker:compose.yaml", True, "compose.yaml looks valid")
    except Exception as exc:
        yield CheckResult(
            "docker:compose.yaml", False, "compose.yaml could not be parsed: {}".format(exc)
        )


def _check_host_sockets() -> Iterable[CheckResult]:
    """Ensure host/port pairs in URLs are actually listening (non-blocking)."""
    from urllib.parse import urlparse

    checks = (
        ("REDASH_REDIS_URL", _redis_url(), 6379),
        ("REDASH_DATABASE_URL", _database_url(), 5432),
    )
    for key, url, default_port in checks:
        try:
            parsed = urlparse(url)
            host = parsed.hostname
            port = parsed.port or default_port
            if not host:
                continue
            sock = socket.create_connection((host, port), timeout=2)
            sock.close()
            yield CheckResult("socket:{}".format(key), True, "{}:{} reachable".format(host, port))
        except Exception as exc:
            yield CheckResult(
                "socket:{}".format(key),
                False,
                "Cannot connect to {} from URL {}: {}".format(key, url, exc),
            )


def run_preflight(
    *,
    check_connectivity: bool = True,
    check_frontend: bool = True,
    check_docker: bool = True,
    strict: bool = True,
) -> List[CheckResult]:
    """Run the full suite of startup checks.

    Parameters
    ----------
    check_connectivity:
        When True (default) actually open connections to Redis/PostgreSQL.
        Set False when running in an environment where the services are
        expected to come up later (CI, unit tests).
    check_frontend:
        Verify static assets built by the frontend pipeline exist.
    check_docker:
        Verify the compose.yaml looks consistent with the runtime config.
    strict:
        When True raise ``PreflightError`` on any failure. When False
        return the list of results so callers can decide what to do.
    """
    results: List[CheckResult] = []
    results.extend(_check_required_env_vars())
    results.extend(_check_feature_flag_consistency())

    if check_connectivity:
        results.extend(_check_host_sockets())
        results.extend(_check_redis_connectivity())
        results.extend(_check_postgres_connectivity())

    if check_frontend:
        results.extend(_check_static_assets())

    if check_docker:
        results.extend(_check_compose_file())

    if strict and any(not r.ok for r in results):
        raise PreflightError(results)

    return results


def log_preflight_results(results: List[CheckResult]) -> None:
    for r in results:
        level = logging.INFO if r.ok else logging.ERROR
        logger.log(level, "[preflight] %s: %s", r.name, r.detail)


__all__ = ["PreflightError", "CheckResult", "run_preflight", "log_preflight_results"]
