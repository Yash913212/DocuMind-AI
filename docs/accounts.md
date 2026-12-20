# Separate authenticated workspaces

The normal review launcher remains single-user. This optional setup runs one
worker per account. Each worker uses a dedicated data directory, Chroma index,
conversation files, privacy mode, graph cache and browser origin. The workers
can share the same local Ollama service and a dedicated Next build. Each worker
loads its own embedding model, so budget memory accordingly.

## Build and check

Complete the dependencies and model setup in [local review](local-review.md).
From the repository root use a separate PowerShell terminal.

```powershell
$env:NEXT_PUBLIC_API_BASE_URL = "/service"
npm.cmd run build:frontend
node scripts/run-python.cjs scripts/review-accounts.py
Set-Location Frontend
node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3210
```

The check uses two disposable identities in sequence. It verifies that
unauthenticated and wrong-account requests fail and that same-name uploads
remain independent. The account bundle lives in `.next-accounts`. Close this
terminal or clear its API environment variable before building the default UI.

## Start a workspace

In a separate terminal provision each account once. Save the random access key
from the terminal in a password manager. Use the ID as the browser login and
the generated key as its password. Keep keys out of shared shell logs.

```powershell
node scripts/run-python.cjs -m backend.accounts create reader
node scripts/run-python.cjs -m backend.accounts serve reader --port 3211
```

Open [reader](http://127.0.0.1:3211/). For another user repeat with another
lowercase account ID and a different port, for example 3212. Keep origins
permanently assigned to one identity because browsers store chat sessions by
origin. Use a dedicated browser profile per user and close it after use.
The browser can cache Basic credentials. Stop the worker to suspend access.

The default root is `~/.documind-accounts`. Use `--root` consistently when
creating and serving accounts. Keep the root out of the project and protect
it with OS permissions. Anyone with access to those files can read documents.
The digest is outside the served document directory. Restarting a worker
starts it in Normal mode.

## Deployment scope

Use loopback for local demonstrations. For external access, provide a dedicated
HTTPS origin per worker with `--origin https://reader.example.org` and a
trusted TLS reverse proxy forwarding the original Host, Origin and Authorization.
Keep the shared Next server, the single-user review service and Ollama off the
public network. The proxy must support streaming and the configured upload
limit. Apply rate limits, resource quotas and OS-level isolation before serving
untrusted users. This setup has no self-service registration, account recovery
or centralized sign-out.
