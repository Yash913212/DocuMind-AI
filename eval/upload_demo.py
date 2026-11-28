"""Upload the included synthetic documents through the public API."""
import argparse
import json
import uuid
from pathlib import Path
from urllib.request import Request, urlopen

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--api", default="http://127.0.0.1:8000")
args = parser.parse_args()
for document in sorted((Path(__file__).parent / "documents").glob("*.txt")):
    boundary = uuid.uuid4().hex
    body = (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{document.name}"'
            "\r\nContent-Type: text/plain\r\n\r\n").encode() + document.read_bytes() + f"\r\n--{boundary}--\r\n".encode()
    request = Request(args.api.rstrip("/") + "/upload", data=body,
                      headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
    done = False
    with urlopen(request, timeout=600) as response:
        for line in response:
            if not line.startswith(b"data: "):
                continue
            event = json.loads(line[6:])
            if event.get("type") == "error":
                raise RuntimeError(event.get("message"))
            if event.get("type") == "done":
                done = True
    if not done:
        raise RuntimeError(f"Upload ended without completion for {document.name}")
    print(f"Indexed {document.name}")
