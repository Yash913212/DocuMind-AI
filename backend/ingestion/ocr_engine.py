"""Docling's Tesseract adapter with explicit local models and safe auto fallback."""
import csv
import io
import subprocess
from typing import ClassVar, Literal

import pandas as pd
from docling.datamodel.pipeline_options import TesseractCliOcrOptions
from docling.models.stages.ocr.tesseract_ocr_cli_model import TesseractOcrCliModel
from docling.models.stages.ocr.tesseract_utils import tesseract_vocabulary, osd_script_to_tesseract_code

from backend.ingestion.ocr import warn, _warnings


class LocalOcrOptions(TesseractCliOcrOptions):
    kind: ClassVar[Literal["documind_local"]] = "documind_local"


class LocalOcrModel(TesseractOcrCliModel):
    def __call__(self, conv_res, page_batch):
        # Docling runs OCR in its own worker threads; bind warnings to the
        # conversion result rather than relying on request context propagation.
        messages = []
        token = _warnings.set(messages)
        try:
            yield from super().__call__(conv_res, page_batch)
        finally:
            conv_res.__dict__.setdefault("_documind_ocr_warnings", []).extend(messages)
            _warnings.reset(token)

    @classmethod
    def get_options_type(cls):
        return LocalOcrOptions

    def _set_languages(self):
        # Upstream's vocabulary/OSD probes omit options.path; include it in both.
        output = subprocess.run([self._safe_tesseract_cmd, "--tessdata-dir", self._safe_tessdata_path, "--list-langs"],
                                capture_output=True, check=True, timeout=20)
        self._tesseract_vocabulary = tesseract_vocabulary(output.stdout.decode("utf-8").splitlines()[1:])

    def _perform_osd(self, filename):
        try:
            output = subprocess.run([self._safe_tesseract_cmd, "--tessdata-dir", self._safe_tessdata_path,
                                     "--psm", "0", "-l", "osd", self._sanitize_filename(filename), "stdout"],
                                    capture_output=True, check=True, timeout=45)
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
            # Upstream skips the whole region when automatic OSD raises. Short
            # headings still need OCR, even when there is too little text for OSD.
            return pd.DataFrame({"key": ["Script", "Orientation in degrees", "Rotate"],
                                 "value": ["Unknown", "0", "0"]})
        return pd.read_csv(io.StringIO(output.stdout.decode("utf-8")), sep=":", header=None, names=["key", "value"])

    def _parse_language(self, osd):
        scripts = osd.loc[osd["key"] == "Script"].value.tolist()
        if scripts and scripts[0].strip() not in ("Unknown", "Common"):
            language = osd_script_to_tesseract_code(scripts[0].strip())
            if language not in self._tesseract_vocabulary:
                raise ValueError(f"OCR detected {scripts[0].strip()} but its model is missing. Install the script pack and re-upload.")
            # Latin can dominate orientation detection on mixed Telugu/English
            # pages. Keep the primary Telugu reader available in that case.
            return language + "+eng" if language != "script/Latin" else "script/Latin+tel"
        warn("Some text was too short to detect its script reliably. Telugu + English OCR was used for those regions; select the document language and re-upload if text is missing.")
        return "tel+eng"

    def _run_tesseract(self, filename, osd):
        if self._auto_script and osd is None:
            osd = pd.DataFrame({"key": ["Script"], "value": ["Unknown"]})
        language = self._parse_language(osd) if self._auto_script else "+".join(self._native_codes)
        command = [self._safe_tesseract_cmd, self._sanitize_filename(filename), "stdout",
                   "--tessdata-dir", self._safe_tessdata_path, "-l", self._sanitize_lang(language),
                   "-c", "tessedit_create_tsv=1"]
        # Enable TSV directly: a dedicated model directory need not contain the
        # system installation's configs/tsv file. Bound OCR time per region.
        if self.options.psm is not None:
            command.extend(["--psm", str(int(self.options.psm))])
        output = subprocess.run(command, capture_output=True, check=True, timeout=120)
        result = pd.read_csv(io.StringIO(output.stdout.decode("utf-8")), sep="\t",
                             quoting=csv.QUOTE_NONE, dtype={"text": str}, keep_default_na=False)
        required = {"text", "conf", "left", "top", "width", "height"}
        if not required.issubset(result.columns):
            raise ValueError("OCR returned an invalid text result. Check the local Tesseract installation.")
        result = result[result["text"].str.strip() != ""]
        if result.empty:
            warn("Some image regions contained no readable text. Check the scan quality and selected language; extraction may be incomplete.")
        elif result["conf"].astype(float).mean() < 55:
            warn("Some OCR text has low recognition confidence. Check names and numbers against the source image.")
        return result
