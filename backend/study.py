"""Validate generated study material before it reaches the browser."""
import json


def parse_study_output(text, kind, count):
    if not isinstance(text, str) or "[" not in text:
        raise ValueError("The model did not return a study deck.")
    # Accept common fenced JSON/prefaces, but validate every returned item.
    items, _ = json.JSONDecoder().raw_decode(text[text.index("["):])
    if not isinstance(items, list) or not 1 <= len(items) <= count:
        raise ValueError("The model returned an invalid number of study items.")
    fields = ("front", "back") if kind == "flashcards" else ("question", "answer", "explanation")
    for item in items:
        if not isinstance(item, dict) or any(not isinstance(item.get(key), str) or not item[key].strip() for key in fields):
            raise ValueError("The model returned an incomplete study item.")
        if "source" in item and not isinstance(item["source"], str):
            raise ValueError("The model returned an invalid source excerpt.")
        if kind == "quiz":
            options = item.get("options")
            if (not isinstance(options, list) or len(options) != 4
                    or any(not isinstance(option, str) or not option.strip() for option in options)
                    or len(set(options)) != 4 or item["answer"] not in options):
                raise ValueError("The model returned invalid multiple-choice options.")
    return items
