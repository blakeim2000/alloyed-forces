import os
import secrets
import tempfile

# Must be set before the app (and its store) is imported.
_tmp = tempfile.mkdtemp(prefix="alloyed-test-")
os.environ["DATA_DIR"] = _tmp
os.environ["DB_PATH"] = os.path.join(_tmp, "test.db")
os.environ.pop("ALLOW_SHARED_ALLOY_KEY", None)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


def new_client() -> TestClient:
    c = TestClient(app)
    c.headers["X-Workspace-Id"] = "test-" + secrets.token_urlsafe(16)
    return c


@pytest.fixture
def client() -> TestClient:
    return new_client()
