"""Install verified local OCR data. Run explicitly before using multilingual OCR.

python scripts/setup-ocr.py --all-scripts
This downloads model files only; uploads never trigger downloads through this script.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import urllib.request

REVISION = "87416418657359cb625c412a48b6e1d6d41c29bd"
REPOSITORY = "https://api.github.com/repos/tesseract-ocr/tessdata_fast"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--all-scripts", action="store_true", help="Install all script families (about 346 MB).")
    parser.add_argument("--directory", type=Path, default=Path(__file__).resolve().parents[1] / "data" / "ocr_models")
    args = parser.parse_args()
    with urllib.request.urlopen(f"{REPOSITORY}/git/trees/{REVISION}?recursive=1", timeout=60) as response:
        tree = json.load(response)["tree"]
    basic = {"eng.traineddata", "tel.traineddata", "osd.traineddata", "script/Telugu.traineddata", "script/Latin.traineddata"}
    files = [item for item in tree if item["type"] == "blob" and item["path"].endswith(".traineddata")
             and (item["path"] in basic or (args.all_scripts and item["path"].startswith("script/")))]
    root = args.directory.resolve()

    def verified(data, item):
        return hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest() == item["sha"]

    def install(item):
        target = (root / item["path"]).resolve()
        if not target.is_relative_to(root):
            raise ValueError("Model path escapes the installation directory")
        if target.is_file() and verified(target.read_bytes(), item):
            return
        url = f"https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/{REVISION}/{item['path']}"
        with urllib.request.urlopen(url, timeout=180) as response:
            data = response.read()
        if not verified(data, item):
            raise ValueError(f"Model checksum mismatch: {item['path']}")
        target.parent.mkdir(parents=True, exist_ok=True)
        temporary = target.with_suffix(".download")
        temporary.write_bytes(data)
        temporary.replace(target)
        print(f"Installed {item['path']}", flush=True)

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(install, files))
    print(f"Ready: {len(files)} verified OCR model files in {root}")


if __name__ == "__main__":
    main()
