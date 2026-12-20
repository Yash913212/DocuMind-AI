"""Tests for the unified Docling document loading pipeline."""

import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import docx
import openpyxl
import pptx
import pymupdf

from backend.ingestion import pdf_processor
from backend.ingestion.docling_loader import load_with_docling


class DoclingLoaderTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.patches = [
            patch.object(pdf_processor, "PAGE_IMAGES_DIR", str(self.root / "page_images")),
            patch.object(pdf_processor, "EXTRACTED_IMAGES_DIR", str(self.root / "extracted_images")),
        ]
        for active in self.patches:
            active.start()

    def tearDown(self):
        for active in reversed(self.patches):
            active.stop()
        self.tmp.cleanup()

    def test_empty_file_returns_empty_result(self):
        path = self.root / "empty.txt"
        path.write_bytes(b"")
        res = load_with_docling(str(path), "empty.txt", "doc-empty")
        self.assertEqual(res.chunks, [])

    def test_native_manual_keeps_pages_and_sends_mixed_layout_back_to_docling(self):
        from backend.ingestion.docling_loader import _native_manual
        path = self.root / "manual.pdf"
        with pymupdf.open() as pdf:
            for number in range(8):
                page = pdf.new_page()
                page.insert_text((30, 60), f"Station {number} inspection checklist")
                page.insert_text((30, 100), "Inspect wiring and strain relief before starting the control system.")
            pdf.save(str(path))
            page.draw_rect(pymupdf.Rect(20, 150, 90, 210))
            pdf.save(str(self.root / "layout.pdf"))
        result = load_with_docling(str(path), path.name, "manual")
        self.assertEqual(result.metadata["loader"], "native_pdf")
        self.assertEqual(result.chunks[-1].metadata["source_anchor"], "Page 8")
        self.assertIn("Station 7", result.chunks[-1].page_content)
        self.assertTrue(Path(result.pages[-1]["page_image_path"]).is_file())
        self.assertIsNone(_native_manual(str(self.root / "layout.pdf"), "layout.pdf", "layout"))

    def test_loads_pdf_with_page_provenance_and_page_image(self):
        pdf_path = self.root / "spec.pdf"
        with pymupdf.open() as doc:
            page = doc.new_page()
            page.insert_text((60, 72), "Operating Voltage: 24V DC")
            doc.save(str(pdf_path))

        res = load_with_docling(str(pdf_path), "spec.pdf", "doc-pdf")
        self.assertTrue(len(res.chunks) >= 1)
        self.assertTrue(any("24V DC" in c.page_content for c in res.chunks))
        self.assertEqual(res.chunks[0].metadata["loader"], "docling")
        self.assertEqual(res.chunks[0].metadata["page"], 0)
        self.assertTrue(res.chunks[0].metadata["source_anchor"].startswith("Page 1"))
        self.assertEqual(len(res.pages), 1)
        self.assertTrue(os.path.isfile(res.pages[0]["page_image_path"]))

    def test_loads_docx_with_tables_and_headings(self):
        docx_path = self.root / "guide.docx"
        document = docx.Document()
        document.add_heading("1. Architecture", level=1)
        document.add_paragraph("Core runtime uses FastAPI.")
        table = document.add_table(rows=2, cols=2)
        table.cell(0, 0).text = "Component"
        table.cell(0, 1).text = "Technology"
        table.cell(1, 0).text = "Vector Index"
        table.cell(1, 1).text = "pgvector"
        document.save(str(docx_path))

        res = load_with_docling(str(docx_path), "guide.docx", "doc-docx")
        joined = "\n".join(c.page_content for c in res.chunks)
        self.assertIn("FastAPI", joined)
        self.assertIn("pgvector", joined)
        self.assertTrue(all(c.metadata["loader"] == "docling" for c in res.chunks))
        self.assertTrue(any(c.metadata["chunk_type"] == "table" for c in res.chunks))

    def test_loads_xlsx_and_pptx_and_csv(self):
        xlsx_path = self.root / "metrics.xlsx"
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.append(["Metric", "Score"])
        ws.append(["MRR", "0.88"])
        wb.save(str(xlsx_path))

        xlsx_res = load_with_docling(str(xlsx_path), "metrics.xlsx", "doc-xlsx")
        self.assertTrue(any("0.88" in c.page_content for c in xlsx_res.chunks))
        self.assertEqual(xlsx_res.chunks[0].metadata["chunk_type"], "table")

        pptx_path = self.root / "deck.pptx"
        prs = pptx.Presentation()
        slide = prs.slides.add_slide(prs.slide_layouts[1])
        slide.shapes.title.text = "Power Budget"
        slide.placeholders[1].text = "Nominal draw is 45 W"
        prs.save(str(pptx_path))

        pptx_res = load_with_docling(str(pptx_path), "deck.pptx", "doc-pptx")
        self.assertTrue(any("45 W" in c.page_content for c in pptx_res.chunks))
        self.assertEqual(pptx_res.chunks[0].metadata["page"], 0)
        self.assertTrue(pptx_res.chunks[0].metadata["source_anchor"].startswith("Slide 1"))

        csv_path = self.root / "data.csv"
        csv_path.write_text("col_a,col_b\nalpha,42\n", encoding="utf-8")
        csv_res = load_with_docling(str(csv_path), "data.csv", "doc-csv")
        self.assertTrue(any("alpha" in c.page_content for c in csv_res.chunks))
        self.assertEqual(csv_res.chunks[0].metadata["chunk_type"], "table")
