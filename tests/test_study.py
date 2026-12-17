import json
import unittest

from pydantic import ValidationError
from backend.models import QuizRequest
from backend.study import parse_study_output


class StudyValidationTests(unittest.TestCase):
    def test_request_limits_and_kind(self):
        for fields in ({"count": 0}, {"count": 21}, {"kind": "unknown"}):
            with self.subTest(fields=fields), self.assertRaises(ValidationError):
                QuizRequest(document="manual.pdf", **fields)

    def test_fenced_multilingual_cards_preserve_text(self):
        cards = [{"front": "నీటి ఒత్తిడి?", "back": "25 బార్", "source": "ఒత్తిడి 25 బార్"}]
        self.assertEqual(parse_study_output("```json\n" + json.dumps(cards) + "\n```", "flashcards", 5), cards)

    def test_invalid_model_payloads_are_rejected(self):
        for payload in ([], [None], [{}], [{"front": "Q", "back": {}}], [{"front": " ", "back": "A"}], [{"front": "Q", "back": "A", "source": []}]):
            with self.subTest(payload=payload), self.assertRaises(ValueError):
                parse_study_output(json.dumps(payload), "flashcards", 5)

    def test_quiz_answers_must_match_distinct_options(self):
        question = {"source": "Rated voltage is 24V.", "question": "Voltage?", "options": ["24V", "12V", "48V", "120V"], "answer": "24V", "explanation": "The document specifies 24V."}
        self.assertEqual(parse_study_output(json.dumps([question]), "quiz", 1), [question])
        question["answer"] = "unknown"
        with self.assertRaises(ValueError):
            parse_study_output(json.dumps([question]), "quiz", 1)
