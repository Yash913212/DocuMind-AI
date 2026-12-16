"""Start the single-user review on loopback. Reuse services already running."""
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import time

import requests


def listening(port):
    with socket.socket() as sock:
        sock.settimeout(1)
        return sock.connect_ex(("127.0.0.1", port)) == 0


def main():
    owned = []
    try:
        if not listening(11434):
            ollama = shutil.which("ollama") or Path(os.getenv("LOCALAPPDATA", "")) / "Programs/Ollama/ollama.exe"
            if not Path(ollama).is_file():
                raise RuntimeError("Install Ollama and the models listed in docs/local-review.md")
            owned.append(subprocess.Popen([ollama, "serve"]))
        if not listening(9000):
            env = dict(os.environ, HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1")
            owned.append(subprocess.Popen([sys.executable, "-m", "uvicorn", "api:app",
                                           "--host", "127.0.0.1", "--port", "9000"], env=env))
        if not listening(3100):
            next_cli = ["node", "node_modules/next/dist/bin/next"]
            subprocess.run([*next_cli, "build"], cwd="Frontend", check=True)
            owned.append(subprocess.Popen([*next_cli, "start", "-H", "127.0.0.1", "-p", "3100"], cwd="Frontend"))
        for _ in range(120):
            if any(child.poll() is not None for child in owned):
                raise RuntimeError("A local service stopped. Check the startup logs above.")
            try:
                if (listening(3100) and listening(11434)
                        and requests.get("http://127.0.0.1:9000/health", timeout=2).json().get("rag_initialized")):
                    break
            except requests.RequestException:
                pass
            time.sleep(1)
        subprocess.run([sys.executable, "scripts/review-check.py"], check=True)
        print("Open http://127.0.0.1:3100/ for the review.", flush=True)
        if owned:
            print("Keep this terminal open. Ctrl+C stops the services started here.", flush=True)
            while all(child.poll() is None for child in owned):
                time.sleep(1)
            raise RuntimeError("A review service stopped unexpectedly.")
    except KeyboardInterrupt:
        pass
    finally:
        for child in reversed(owned):
            if child.poll() is None:
                child.terminate()
                child.wait(timeout=15)


if __name__ == "__main__":
    main()
