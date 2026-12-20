"""Exercise a running local review server using unique synthetic documents.

Run against an isolated DATA_DIR. Changes workspace mode, uploads test documents,
and removes only its own files before restoring the original mode.
"""
import argparse
from io import BytesIO
import json
import os
import time
import uuid

import pymupdf
import requests


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:9000")
    parser.add_argument("--allow-workspace-changes", action="store_true", required=True)
    parser.add_argument("--large-pdf", action="store_true")
    args = parser.parse_args()
    base = args.base.rstrip("/")
    prefix = "review-" + uuid.uuid4().hex[:8]
    created = []
    started = time.monotonic()

    def call(method, path, expected=200, **kwargs):
        response = requests.request(method, base + path, timeout=240, **kwargs)
        assert response.status_code == expected, (path, response.status_code, response.text[:500])
        return response

    def events(response):
        return [json.loads(line[6:]) for line in response.text.splitlines() if line.startswith("data: ")]

    def passed(label):
        print(json.dumps({"check": label, "status": "passed", "elapsed_seconds": round(time.monotonic() - started, 1)}), flush=True)

    def mode(value):
        assert call("POST", "/mode", json={"mode": value}).json()["mode"] == value

    def upload(suffix, content, workspace="normal", language="auto"):
        name = prefix + suffix
        result = events(call("POST", "/upload", params={"privacy_mode": workspace, "ocr_languages": language}, files={"file": (name, content)}))
        assert result and result[-1]["type"] == "done", result
        created.append((workspace, name))
        if suffix.endswith("-image.png"):
            assert "visual analysis was unavailable" not in result[-1].get("warning", ""), result[-1]
        return name

    original_mode = call("GET", "/mode").json()["mode"]
    try:
        assert call("GET", "/health").json()["rag_initialized"]
        assert call("GET", "/ocr/languages").json()["available"]
        call("GET", "/system/architecture")
        passed("health, architecture and OCR readiness")
        mode("normal")
        a = upload("-a.txt", b"Pump operating pressure is 25 bar.\n\nMotor supply is 480 V.\n\nInspection interval is 30 days.")
        b = upload("-b.txt", b"Pump operating pressure is 30 bar.\n\nMotor supply is 480 V.\n\nInspection interval is 60 days.")
        assert a in [doc["name"] for doc in call("GET", "/documents").json()]
        assert "25 bar" in call("GET", "/files/" + a).text
        for name, expected, excluded in ((a, "25 bar", "30 bar"), (b, "30 bar", "25 bar")):
            contents = call("GET", "/documents/" + name + "/map", params={"privacy_mode": "normal"}).json()
            text = "\n".join(section["text"] for section in contents["sections"])
            assert contents["document"] == name and expected in text and excluded not in text
        points = call("GET", "/map", params={"document": a, "privacy_mode": "normal"}).json()["points"]
        assert points and all(point["source"] == a for point in points)
        passed("separate document maps and single-file projection")
        call("GET", "/documents/" + a + "/info")
        call("GET", "/search", params={"q": "motor"})
        passed("upload, library, source download, metadata and search")
        comparison = call("POST", "/compare", json={"doc_a": a, "doc_b": b, "privacy_mode": "normal"}).json()
        assert comparison["content_a"] and comparison["content_b"]
        assert comparison["total_changes"] > 0 and comparison["total_similarities"] > 0, comparison
        passed("comparison includes matching and changed source passages")
        answer_events = events(call("POST", "/chat", json={"query": "What is the pump operating pressure?", "document": a, "privacy_mode": "normal", "session_id": prefix + "-chat"}))
        answer = "".join(event.get("token", "") for event in answer_events if event["type"] == "content")
        assert "25" in answer and answer_events[-1]["type"] == "end", answer_events
        assert any(event["type"] == "sources" and event.get("sources") for event in answer_events)
        assert call("GET", "/documents/" + a + "/conversations").json()
        call("DELETE", "/conversations", params={"session_id": prefix + "-chat", "privacy_mode": "normal"})
        assert not call("GET", "/documents/" + a + "/conversations").json()
        passed("local chat, sources, saved history and persisted deletion")
        temporary = events(call("POST", "/chat", json={"query": "What is the pump operating pressure?",
            "document": a, "temporary": True, "include_suggestions": False, "privacy_mode": "normal"}))
        assert temporary[-1]["evidence"]["status"] == "matched", temporary[-1]
        assert not call("GET", "/documents/" + a + "/conversations").json()
        passed("temporary answer with cited measurements leaves no document history")
        general = events(call("POST", "/chat", json={"query": "State the motor supply voltage.", "document": a,
                                                     "technical_mode": False, "privacy_mode": "normal"}))
        assert general[0]["query_type"] is None and general[0]["sources"]
        assert general[-1]["type"] == "end" and "480" in "".join(e.get("token", "") for e in general)
        passed("general mode retrieval and local model answer")
        deck = call("POST", "/quiz", json={"document": a, "kind": "flashcards", "count": 3}).json()
        assert 1 <= len(deck) <= 3 and all(card["front"] and card["back"] and card["source"] for card in deck)
        call("POST", "/quiz", expected=422, json={"document": a, "count": 0})
        passed("real study generation and invalid-request handling")
        graph = call("GET", "/knowledge-graph", params={"document": a, "privacy_mode": "normal"}).json()
        assert graph["nodes"] and all(node["document"] == a for node in graph["nodes"])
        call("GET", "/map")
        assert call("POST", "/nlp/analyze", json={"text": "Pump pressure 25 bar"}).json()["token_count"] > 0
        passed("knowledge graph, embedding map and NLP lab")
        doc = pymupdf.open()
        page = doc.new_page()
        page.insert_text((50, 80), "Review manual: Pump pressure 25 bar. Motor supply 480 V.", fontsize=18)
        if args.large_pdf:
            # Exercise the byte limit independently of page count or OCR work.
            doc.embfile_add("fixture.bin", os.urandom(20 * 1024 * 1024))
        payload = doc.tobytes()
        if args.large_pdf:
            assert len(payload) >= 20 * 1024 * 1024
        pdf = upload("-manual.pdf", payload, language="eng")
        passed(f"Indexed PDF of {len(payload)} bytes")
        preview = call("GET", "/documents/" + pdf + "/pages/1")
        assert preview.headers["content-type"].startswith("image/")
        image = page.get_pixmap(matrix=pymupdf.Matrix(2, 2)).tobytes("png")
        doc.close()
        image_name = upload("-image.png", image, language="eng")
        assert call("GET", "/documents/" + image_name + "/info").status_code == 200
        passed("PDF extraction, page preview, image OCR and local visual analysis")
        # Exercise document complexity separately from the padded 20 MiB byte test.
        from openpyxl import Workbook
        book = Workbook()
        book.active.title = "Intake"
        for sheet in (book.active, book.create_sheet("Outlet")):
            sheet.append(["Asset", "Stage", "Reading", "Tolerance", "Comment"])
            for index in range(60):
                sheet.append([f"{sheet.title}-{index}", "Test", index + 20, "0.05",
                              "Valve, motor and piping" if index % 2 else None])
        buffer = BytesIO()
        book.save(buffer)
        book.close()
        workbook = upload("-readings.xlsx", buffer.getvalue())
        sheet_map = call("GET", "/knowledge-graph", params={"document": workbook}).json()
        nodes = {node["id"]: node for node in sheet_map["nodes"]}
        fields = [e for e in sheet_map["edges"] if e["relationship"] == "HAS_FIELD"]
        assert fields and all(nodes[e["target"]]["type"] == "field" for e in fields)
        assert len([n for n in nodes.values() if n["type"] == "Sheet"]) == 2
        passed("two-sheet workbook, 120 data rows and shared field relationships")

        with pymupdf.open() as manual:
            for number in range(1, 33):
                section = manual.new_page()
                section.insert_text((55, 90), f"Service checklist for station {number}", fontsize=20)
                section.insert_text((55, 150), "Check enclosure, valves and coolant before starting equipment.")
                section.insert_text((55, 200), "Wear eye protection and follow the isolation procedure.")
                if number == 32:
                    section.insert_text((55, 250), "Final clearance: 47 mm.")
            long_pdf = upload("-service.pdf", manual.tobytes(), language="eng")
        sections = call("GET", "/documents/" + long_pdf + "/map").json()["sections"]
        assert any("47 mm" in row["text"] and row["page_number"] == 32 for row in sections)
        reply = events(call("POST", "/chat", json={"query": "What is the final clearance?",
            "document": long_pdf, "temporary": True, "include_suggestions": False,
            "technical_mode": True, "privacy_mode": "normal"}))
        assert "47 mm" in "".join(row.get("token", "") for row in reply)
        assert any(s.get("page_number") == 32 for row in reply for s in row.get("sources", []))
        passed("32-page service manual, last-page retrieval and citation")

        notes = upload("-release.txt", (
            b"Orchid depends on Beacon. Beacon requires Relay. Overheating causes shutdown. "
            b"The previous release supported 24 projects. The current release supports 36 projects."
        ))
        graph = call("GET", "/knowledge-graph", params={"document": notes, "privacy_mode": "normal"}).json()
        relations = {e["relationship"] for e in graph["edges"] if e.get("evidence")}
        assert {"DEPENDS_ON", "CAUSES"} <= relations, graph
        change = events(call("POST", "/chat", json={
            "query": "How many more projects can the current release support compared with the previous release?",
            "document": notes, "temporary": True, "include_suggestions": False, "privacy_mode": "normal",
        }))
        response = "".join(event.get("token", "") for event in change)
        assert "12 more projects" in response and "[1]" in response, response
        assert "not contain enough" not in response and "Citation check" not in response, response
        passed("cited count comparison and source-backed dependency and cause links")

        blocked = events(call("POST", "/upload", files={"file": (prefix + "-credentials.txt", b"Password: example-review-secret")}))
        assert any(event.get("code") == "private_mode_required" for event in blocked), blocked
        call("POST", "/upload", expected=400, files={"file": (prefix + ".exe", b"not executable")})
        mode("private")
        assert a not in [doc["name"] for doc in call("GET", "/documents").json()]
        call("GET", "/files/" + a, expected=404)
        private_doc = upload("-private.txt", b"Bank account example. Review balance: 750 units.", workspace="private")
        call("GET", "/documents/" + a + "/map", expected=404)
        call("GET", "/knowledge-graph", params={"document": a}, expected=404)
        call("GET", "/map", params={"document": a}, expected=404)
        private_map = call("GET", "/documents/" + private_doc + "/map", params={"privacy_mode": "private"}).json()
        assert "750" in private_map["sections"][0]["text"]
        private_events = events(call("POST", "/chat", json={"query": "What is the review balance?", "document": private_doc, "privacy_mode": "private"}))
        assert "750" in "".join(event.get("token", "") for event in private_events)
        mode("normal")
        call("GET", "/files/" + private_doc, expected=404)
        call("GET", "/documents/" + private_doc + "/map", expected=404)
        refusal = events(call("POST", "/chat", json={"query": "What is my bank account number?", "privacy_mode": "normal"}))
        assert "Private mode" in "".join(event.get("token", "") for event in refusal)
        passed("Normal/Private isolation, sensitive refusal and real private answers")
    finally:
        for workspace in ("normal", "private"):
            mode(workspace)
            for item_mode, name in created:
                if item_mode == workspace:
                    call("DELETE", "/documents/" + name)
        mode(original_mode)
        passed("synthetic documents cleaned up and original mode restored")


if __name__ == "__main__":
    main()
