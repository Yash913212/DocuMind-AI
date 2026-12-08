import asyncio
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import pandas as pd

from backend.ingestion import ocr
from backend.ingestion.ocr_engine import LocalOcrModel, LocalOcrOptions


class OcrConfigurationTests(unittest.TestCase):
    def tearDown(self):
        ocr.begin_ocr_request("auto")

    def test_language_validation(self):
        self.assertEqual(ocr.normalize_languages("auto"), ())
        self.assertEqual(ocr.normalize_languages("tel+eng+tel"), ("tel", "eng"))
        self.assertEqual(ocr.normalize_languages("script/Tamil+eng"), ("script/Tamil", "eng"))
        for invalid in ("../../tel", "--help", "eng;whoami", "osd", "eng+", "a+b+c+d+e+f"):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                ocr.normalize_languages(invalid)

    def test_concurrent_languages_and_warnings_are_isolated(self):
        async def upload(language):
            ocr.begin_ocr_request(language)
            await asyncio.to_thread(ocr.warn, language)
            await asyncio.sleep(0)
            return ocr.requested_languages(), ocr.extraction_warnings()

        async def run():
            return await asyncio.gather(upload("eng"), upload("tel+eng"))

        self.assertEqual(asyncio.run(run()), [(("eng",), ["eng"]), (("tel", "eng"), ["tel+eng"])])

    def test_missing_models_are_not_silently_replaced(self):
        with patch.object(ocr, "installed_models", return_value=["eng"]), patch.object(ocr, "tesseract_command", return_value="tesseract"):
            self.assertFalse(ocr.ocr_capabilities()["available"])
            with self.assertRaisesRegex(ValueError, "not ready"):
                ocr.ocr_options()
            with self.assertRaises(ValueError):
                ocr.validate_requested_models(("tel", "eng"))

    def test_registered_adapter_is_visible_to_docling_pipeline(self):
        from docling.models.factories import get_ocr_factory
        with patch.object(ocr, "installed_models", return_value=["eng", "tel", "osd"]), patch.object(ocr, "tesseract_command", return_value="tesseract"):
            ocr.begin_ocr_request("tel+eng")
            options = ocr.ocr_options()
        self.assertEqual(options.lang, ["tel", "eng"])
        self.assertIs(get_ocr_factory(allow_external_plugins=False).classes[LocalOcrOptions], LocalOcrModel)

    def test_pdf_and_image_share_selected_ocr_configuration(self):
        from backend.ingestion import docling_loader
        from docling.datamodel.base_models import InputFormat
        with patch.object(docling_loader, "_CONVERTERS", {}), patch.object(docling_loader, "ocr_options", side_effect=lambda: LocalOcrOptions(lang=list(ocr.requested_languages()))):
            ocr.begin_ocr_request("tel+eng")
            converter = docling_loader._get_converter()
            for filetype in (InputFormat.PDF, InputFormat.IMAGE):
                self.assertEqual(converter.format_to_options[filetype].pipeline_options.ocr_options.lang, ["tel", "eng"])
            ocr.begin_ocr_request("eng")
            self.assertIsNot(converter, docling_loader._get_converter())

    def test_auto_script_and_short_text_warning(self):
        engine = object.__new__(LocalOcrModel)
        engine._tesseract_vocabulary = ["script/Telugu", "script/Tamil", "script/Latin", "eng", "tel", "osd"]
        ocr.begin_ocr_request("auto")
        self.assertEqual(engine._parse_language(pd.DataFrame({"key": ["Script"], "value": [" Telugu"]})), "script/Telugu+eng")
        self.assertEqual(engine._parse_language(pd.DataFrame({"key": ["Script"], "value": [" Latin"]})), "script/Latin+tel")
        self.assertEqual(engine._parse_language(pd.DataFrame({"key": ["Script"], "value": ["Unknown"]})), "tel+eng")
        self.assertIn("too short", ocr.extraction_warnings()[0])
        with self.assertRaisesRegex(ValueError, "model is missing"):
            engine._parse_language(pd.DataFrame({"key": ["Script"], "value": ["Arabic"]}))


@unittest.skipUnless(os.environ.get("DOCUMIND_OCR_INTEGRATION") == "1", "Requires installed OCR/layout models and a Telugu font")
class TeluguOcrIntegrationTests(unittest.TestCase):
    def test_telugu_and_english_image_and_scanned_pdf(self):
        import pymupdf
        from backend.ingestion.docling_loader import _convert_source
        font = Path(os.environ.get("DOCUMIND_TELUGU_FONT", "C:/Windows/Fonts/Nirmala.ttc"))
        self.assertTrue(font.is_file(), "Set DOCUMIND_TELUGU_FONT to a Telugu font")
        with tempfile.TemporaryDirectory() as folder:
            folder = Path(folder)
            source = pymupdf.open()
            page = source.new_page(width=850, height=500)
            html = "<h1>తెలుగు భాషలో పత్రం</h1><p>నీటి పంపు ఒత్తిడి 25 బార్.</p><p>మోటారు విద్యుత్ 480 వోల్టులు.</p><p>Pump pressure: 25 bar.</p><p>Motor supply: 480 V.</p>"
            spare, _ = page.insert_htmlbox(pymupdf.Rect(25, 25, 825, 475), html,
                css=f"@font-face {{font-family: sample; src: url({font.name});}} body {{font-family:sample;font-size:28px;}}",
                archive=pymupdf.Archive(str(font.parent)))
            self.assertGreaterEqual(spare, 0)
            image = folder / "multilingual.jpg"
            page.get_pixmap(matrix=pymupdf.Matrix(2, 2)).save(str(image))
            source.close()
            scanned = pymupdf.open()
            page = scanned.new_page(width=850, height=500)
            page.insert_image(page.rect, filename=str(image))
            pdf = folder / "multilingual.pdf"
            scanned.save(str(pdf))
            scanned.close()
            for path, language in ((image, "tel+eng"), (image, "auto"), (pdf, "tel+eng")):
                with self.subTest(format=path.suffix, language=language):
                    ocr.begin_ocr_request(language)
                    result = _convert_source(str(path), path.name).document.export_to_markdown()
                    self.assertIn("తెలుగు", result)
                    self.assertIn("25", result)
                    self.assertIn("480", result)
                    self.assertIn("Pump", result)
                    if language == "auto":
                        self.assertTrue(any("too short" in warning for warning in ocr.extraction_warnings()))


if __name__ == "__main__":
    unittest.main()
