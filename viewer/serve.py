"""Local server for the SO-101 annotated CAD viewer.

Serves the project root (so the viewer can load the URDF/STL files under data/)
and lets the viewer save annotations back to viewer/annotations.json.

    python viewer/serve.py          # then open http://127.0.0.1:8765/viewer/
"""
import http.server
import json
import os
import shutil
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ANNOTATIONS = ROOT / "viewer" / "annotations.json"
BACKUPS = ROOT / "viewer" / ".backups"
PHOTOS = ROOT / "viewer" / "photos"
PORT = int(os.environ.get("PORT", sys.argv[1] if len(sys.argv) > 1 else 8765))
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp", ".gif"}


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.split("?")[0] == "/api/photos":
            PHOTOS.mkdir(exist_ok=True)
            files = sorted(p.name for p in PHOTOS.iterdir() if p.suffix.lower() in IMAGE_EXT)
            return self._json(200, files)
        return super().do_GET()

    def do_PUT(self):
        path = self.path.split("?")[0]
        if path.startswith("/api/shot/"):
            name = path.rsplit("/", 1)[-1]
            if not name.replace("-", "").isalnum():
                return self._json(400, {"error": "bad id"})
            out = ROOT / "viewer" / "shots"
            out.mkdir(exist_ok=True)
            (out / f"{name}.jpg").write_bytes(self.rfile.read(int(self.headers.get("Content-Length", 0))))
            return self._json(200, {"ok": True})
        if path != "/api/annotations":
            return self._json(404, {"error": "not found"})
        length = int(self.headers.get("Content-Length", 0))
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw)
        except json.JSONDecodeError as e:
            return self._json(400, {"error": str(e)})
        if ANNOTATIONS.exists():
            BACKUPS.mkdir(exist_ok=True)
            shutil.copy(ANNOTATIONS, BACKUPS / f"annotations-{time.strftime('%Y%m%d-%H%M%S')}.json")
            for old in sorted(BACKUPS.glob("annotations-*.json"))[:-50]:
                old.unlink()
        ANNOTATIONS.write_text(json.dumps(data, indent=2), encoding="utf-8")
        return self._json(200, {"ok": True})

    def log_message(self, fmt, *args):
        if "/api/" in (args[0] if args else ""):
            super().log_message(fmt, *args)


if __name__ == "__main__":
    PHOTOS.mkdir(parents=True, exist_ok=True)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"SO-101 End-to-End App:  http://127.0.0.1:{PORT}/viewer/flow.html", flush=True)
    print(f"SO-101 CAD viewer:      http://127.0.0.1:{PORT}/viewer/", flush=True)
    print(f"SO-101 3D Failure Map:  http://127.0.0.1:{PORT}/viewer/failures.html", flush=True)
    srv.serve_forever()
