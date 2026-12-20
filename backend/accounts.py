"""Opt-in single-account server. Each identity runs in a separate OS process."""
import argparse
import hashlib
import os
from pathlib import Path
import re
import secrets
from urllib.parse import urlsplit

import httpx
from fastapi import HTTPException, Request
from fastapi.security import HTTPBasic
from starlette.responses import PlainTextResponse, Response


def account_path(root, account):
    if not re.fullmatch(r"[a-z][a-z0-9_-]{0,39}", account):
        raise ValueError("Use a lowercase account ID starting with a letter.")
    root = Path(root).expanduser().resolve()
    directory = root / account
    if directory.resolve() != directory:
        raise ValueError("An account cannot share a linked directory.")
    return directory


def provision(root, account):
    directory = account_path(root, account)
    directory.mkdir(mode=0o700, parents=True, exist_ok=False)
    # 256 random bits, never a human-chosen password. Store only the digest
    # outside the document directory. The key is returned once to the owner.
    key = secrets.token_urlsafe(32)
    (directory / "access.sha256").write_text(hashlib.sha256(key.encode()).hexdigest(), encoding="ascii")
    (directory / "documents").mkdir(mode=0o700)
    return key


def settings(root, account, origin):
    directory = account_path(root, account)
    url = urlsplit(origin)
    if (not url.hostname or url.username or url.password or origin != f"{url.scheme}://{url.netloc}"
            or not (url.scheme == "https" or
                    (url.scheme == "http" and url.hostname in {"localhost", "127.0.0.1"}))):
        raise ValueError("Specify the exact HTTPS origin or a local loopback HTTP origin.")
    data = directory / "documents"
    if not data.is_dir() or data.resolve() != data:
        raise ValueError("Invalid workspace directory.")
    digest = bytes.fromhex((directory / "access.sha256").read_text(encoding="ascii"))
    if len(digest) != 32:
        raise ValueError("Invalid account key digest.")
    return digest, dict(DATA_DIR=str(data), DEFAULT_MODE="normal", VECTOR_STORE_BACKEND="chroma",
                        CORS_ORIGINS=origin, USE_ONLY_OLLAMA="true", ANONYMIZED_TELEMETRY="False",
                        SUPABASE_URL="", SUPABASE_KEY="", SUPABASE_SECRET_KEY="")


class AccountSite:
    """Authenticate the UI and API under one origin. Never proxy credentials."""
    def __init__(self, api, name, digest, origin, frontend):
        self.api, self.name, self.digest = api, name, digest
        self.origin, self.frontend = origin, httpx.URL(frontend)
        self.host = urlsplit(origin).netloc
        self.basic = HTTPBasic(auto_error=False)

    async def __call__(self, scope, receive, send):
        if scope["type"] == "lifespan":
            return await self.api(scope, receive, send)
        if scope["type"] != "http":
            return await send({"type": "websocket.close", "code": 1008})
        request = Request(scope)
        headers = request.headers
        if (headers.get("host") != self.host or headers.get("origin", self.origin) != self.origin
                or headers.get("sec-fetch-site") in ("cross-site", "same-site")
                or (request.method not in ("GET", "HEAD") and headers.get("origin") != self.origin)):
            return await Response(status_code=403)(scope, receive, send)
        try:
            auth = await self.basic(request)
        except HTTPException:
            auth = None
        if not auth or auth.username != self.name or not secrets.compare_digest(
                hashlib.sha256(auth.password.encode()).digest(), self.digest):
            return await Response(status_code=401, headers={
                "WWW-Authenticate": f'Basic realm="DocuMind {self.name}"', "Cache-Control": "no-store",
            })(scope, receive, send)
        path = scope["path"]
        if path.startswith("/service/"):
            api_scope = dict(scope, path=path[len("/service"):],
                             headers=[h for h in scope["headers"] if h[0].lower() not in (b"authorization", b"cookie")])
            api_scope.pop("raw_path", None)
            return await self.api(api_scope, receive, send)
        if request.method not in ("GET", "HEAD"):
            return await Response(status_code=405)(scope, receive, send)
        # The upstream is fixed at startup. Forward Next navigation headers only.
        forwarded = {k: v for k, v in headers.items()
                     if k in ("accept", "rsc", "next-url", "next-router-state-tree", "next-router-prefetch")}
        target = self.frontend.copy_with(path=path, query=scope["query_string"])
        try:
            async with httpx.AsyncClient(trust_env=False, timeout=20) as client:
                page = await client.request(request.method, target, headers=forwarded)
        except httpx.HTTPError:
            return await PlainTextResponse("Workspace UI unavailable.", 503)(scope, receive, send)
        safe = {k: v for k, v in page.headers.items() if k in (
            "content-type", "cache-control", "vary", "referrer-policy", "x-content-type-options")}
        location = page.headers.get("location", "")
        if location.startswith("/") and not location.startswith("//"):
            safe["location"] = location
        safe["x-frame-options"] = "DENY"
        return await Response(page.content, page.status_code, headers=safe)(scope, receive, send)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["create", "serve"])
    parser.add_argument("account")
    parser.add_argument("--root", type=Path, default=Path.home() / ".documind-accounts")
    parser.add_argument("--port", type=int, default=3211)
    parser.add_argument("--ui-port", type=int, default=3210)
    parser.add_argument("--origin")
    args = parser.parse_args()
    if args.action == "create":
        print("Store this generated access key now. It will not be printed again.")
        print(provision(args.root, args.account))
        return
    origin = args.origin or f"http://127.0.0.1:{args.port}"
    digest, env = settings(args.root, args.account, origin)
    ui = f"http://127.0.0.1:{args.ui_port}"
    with httpx.Client(trust_env=False) as client:
        if client.get(ui + "/review-config").raise_for_status().json().get("apiBase") != "/service":
            parser.error("Build and start a dedicated Next frontend with NEXT_PUBLIC_API_BASE_URL=/service.")
    os.environ.update(env)
    # Import after assigning the private root. Never switch roots in a running worker.
    import uvicorn
    from backend.api import app
    uvicorn.run(AccountSite(app, args.account, digest, origin, ui), host="127.0.0.1",
                port=args.port, access_log=False, proxy_headers=False)


if __name__ == "__main__":
    main()
