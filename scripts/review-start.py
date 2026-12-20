"""Start the single-user review on loopback. Reuse services already running."""
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import time
from threading import Thread

from dotenv import dotenv_values

import requests


def listening(port):
    with socket.socket() as sock:
        sock.settimeout(1)
        return sock.connect_ex(("127.0.0.1", port)) == 0


def warm_local_model():
    """Load an installed local model with no user data while Next builds."""
    model = os.getenv("LLM_PRIMARY") or dotenv_values(".env").get("LLM_PRIMARY") or "llama3.2:3b"
    if "cloud" in model.lower():
        return
    url = "http://127.0.0.1:11434/api"
    # Ollama may bind the port before its model registry is ready.
    for _ in range(30):
        try:
            response = requests.get(f"{url}/tags", timeout=2)
            response.raise_for_status()
            tags = response.json().get("models", [])
            break
        except requests.RequestException:
            time.sleep(0.5)
    else:
        print("Local model registry unavailable. Skipping preload.", flush=True)
        return
    try:
        if not any(m.get("name") == model and not m.get("remote_host") for m in tags):
            return
        response = requests.post(f"{url}/generate", timeout=90, json={
            "model": model, "prompt": "", "stream": False,
            "keep_alive": "5m", "options": {"num_ctx": 8192},
        })
        response.raise_for_status()
        print("Local answer model loaded.", flush=True)
    except requests.RequestException:
        print("Model preload skipped. Ollama can load it on the first question.", flush=True)


def main():
    owned = []
    started = time.monotonic()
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
            if os.getenv("DOCUMIND_PREWARM", "1") != "0":
                Thread(target=warm_local_model, daemon=True).start()
        if not listening(3100):
            next_cli = ["node", "node_modules/next/dist/bin/next"]
            subprocess.run([*next_cli, "build"], cwd="Frontend", check=True)
            owned.append(subprocess.Popen([*next_cli, "start", "-H", "127.0.0.1", "-p", "3100"], cwd="Frontend"))
        announced = False
        # Cold startup can take several minutes while the OS restores the
        # model files and Next compiles. Reuse the live process while warming.
        deadline = time.monotonic() + 300
        while time.monotonic() < deadline:
            if any(child.poll() is not None for child in owned):
                raise RuntimeError("A local service stopped. Check the startup logs above.")
            try:
                if listening(3100) and listening(11434):
                    health = requests.get("http://127.0.0.1:9000/health", timeout=2).json()
                    if health.get("rag_initialized"):
                        print(f"Workspace and search ready in {time.monotonic()-started:.1f}s.", flush=True)
                        break
                    if health.get("warming_up") and not announced:
                        print(f"Workspace open at http://127.0.0.1:3100/ in {time.monotonic()-started:.1f}s. Search is warming up.", flush=True)
                        announced = True
                    if not health.get("warming_up"):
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
