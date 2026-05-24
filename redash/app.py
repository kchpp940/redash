import os

from flask import Flask
from werkzeug.middleware.proxy_fix import ProxyFix

from redash import settings


class Redash(Flask):
    """A custom Flask app for Redash"""

    def __init__(self, *args, **kwargs):
        kwargs.update(
            {
                "template_folder": settings.FLASK_TEMPLATE_PATH,
                "static_folder": settings.STATIC_ASSETS_PATH,
                "static_url_path": "/static",
            }
        )
        super(Redash, self).__init__(__name__, *args, **kwargs)
        # Make sure we get the right referral address even behind proxies like nginx.
        self.wsgi_app = ProxyFix(self.wsgi_app, x_for=settings.PROXIES_COUNT, x_host=1)
        # Configure Redash using our settings
        self.config.from_object("redash.settings")


def _run_startup_preflight(app):
    """Run the unified preflight suite unless the caller explicitly opts out.

    The preflight is a fail-fast check that surfaces configuration issues
    before any HTTP request is served. It can be disabled via the
    REDASH_SKIP_PREFLIGHT environment variable for test / CI environments
    that don't have the backing services available.
    """
    if os.environ.get("REDASH_SKIP_PREFLIGHT"):
        return
    try:
        from redash.settings.preflight import log_preflight_results, run_preflight

        results = run_preflight(
            check_connectivity=True,
            check_frontend=True,
            check_docker=True,
            strict=True,
        )
        log_preflight_results(results)
    except Exception:
        app.logger.exception("Redash startup preflight aborted application launch")
        raise


def create_app():
    from . import (
        authentication,
        handlers,
        limiter,
        mail,
        migrate,
        security,
        tasks,
    )
    from .handlers.webpack import configure_webpack
    from .metrics import request as request_metrics
    from .models import db, users
    from .utils import sentry
    from .version_check import reset_new_version_status

    sentry.init()
    app = Redash()

    # Fail fast on missing / inconsistent configuration before any handlers
    # or background tasks are registered.
    _run_startup_preflight(app)

    # Check and update the cached version for use by the client
    reset_new_version_status()

    security.init_app(app)
    request_metrics.init_app(app)
    db.init_app(app)
    migrate.init_app(app, db)
    mail.init_app(app)
    authentication.init_app(app)
    limiter.init_app(app)
    handlers.init_app(app)
    configure_webpack(app)
    users.init_app(app)
    tasks.init_app(app)

    return app
