"""Exercise a dedicated /service Next build and disposable account workers."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time

import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.accounts import provision


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


@contextmanager
def service(args, path, env, cwd=None, ready=None):
    with tempfile.TemporaryFile() as log:
        child = subprocess.Popen(args, env=env, cwd=cwd, stdout=log, stderr=log)
        try:
            for _ in range(180):
                if child.poll() is not None:
                    log.seek(0)
                    raise RuntimeError(log.read().decode(errors="replace")[-800:])
                try:
                    state = requests.get(path, timeout=3, auth=ready)
                    if state.ok and (not ready or state.json()["rag_initialized"]):
                        break
                except requests.RequestException:
                    pass
                time.sleep(1)
            else:
                raise RuntimeError("Timed out waiting for account server")
            yield
        finally:
            if child.poll() is None:
                child.terminate()
                child.wait(timeout=20)


def main():
    with tempfile.TemporaryDirectory(prefix="documind-users-") as root:
        keys = {name: provision(root, name) for name in ("north", "south")}
        env = dict(os.environ, NEXT_PUBLIC_API_BASE_URL="/service", HF_HUB_OFFLINE="1",
                   TRANSFORMERS_OFFLINE="1", PYTHONUTF8="1")
        port = str(free_port())
        ui = "http://127.0.0.1:" + port
        with service(["node", "node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", port],
                     ui + "/review-config", env, cwd="Frontend"):
            # Start sequentially so machines with limited RAM do not need two embedding models.
            for name, other in (("north", "south"), ("south", "north")):
                site_port = str(free_port())
                base = "http://127.0.0.1:" + site_port
                auth = (name, keys[name])
                with service([sys.executable, "-m", "backend.accounts", "serve", name, "--root", root,
                              "--port", site_port, "--ui-port", port], base + "/service/health", env, ready=auth):
                    assert requests.get(base, timeout=5).status_code == 401
                    assert requests.get(base + "/service/documents", auth=(other, keys[other]), timeout=5).status_code == 401
                    client = requests.Session()
                    client.auth = auth
                    client.headers.update(Origin=base)
                    assert "DocuMind" in client.get(base + "/workspace/documents", timeout=10).text
                    assert client.get(base + "/review-config", timeout=5).json()["apiBase"] == "/service"
                    api = base + "/service"
                    assert not client.get(api + "/documents", timeout=10).json()
                    assert client.get(api + "/files/sample.txt", timeout=5).status_code == 404
                    text = "Station " + name + " has a separate workspace and service manual."
                    upload = client.post(api + "/upload", params={"privacy_mode": "normal"},
                                         files={"file": ("sample.txt", text.encode())}, timeout=120)
                    events = [json.loads(line[6:]) for line in upload.text.splitlines() if line.startswith("data: ")]
                    assert events[-1]["type"] == "done", events[-1]
                    assert client.get(api + "/files/sample.txt", timeout=5).text == text
                    assert client.post(api + "/mode", json={"mode": "private"}, timeout=20).json()["mode"] == "private"
                    assert client.get(api + "/files/sample.txt", timeout=5).status_code == 404
                    print("PASS authenticated UI, protected API, separate upload and privacy mode", name, flush=True)
            assert (Path(root) / "north/documents/sample.txt").read_bytes() != (
                Path(root) / "south/documents/sample.txt").read_bytes()


if __name__ == "__main__":
    main()
