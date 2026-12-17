"""Bounded optional suggestions, independent of the primary answer."""
import asyncio
import json
import re


async def generate_suggestions(answer_llm, full_answer, timeout):
    try:
        suggestion_prompt = (
            f"Based on the following conversation and answer, suggest 3 short follow-up questions the user could ask. "
            f"Return ONLY a JSON array of strings.\n\nAnswer: {full_answer}\n\nQuestions:"
        )
        sug_result = await asyncio.wait_for(
            answer_llm.ainvoke(suggestion_prompt), timeout=timeout
        )
        sug_text = sug_result.content if hasattr(sug_result, "content") else str(sug_result)
        match = re.search(r"\[.*\]", sug_text, re.DOTALL)
        suggestions = json.loads(match.group(0)) if match else []
        if not isinstance(suggestions, list) or not suggestions or any(
            not isinstance(item, str) or not item.strip() for item in suggestions
        ):
            raise ValueError("Invalid follow-up questions")
        suggestions = [item.strip()[:200] for item in suggestions[:3]]
    except Exception:
        suggestions = ["Can you elaborate?", "What are the key takeaways?", "Tell me more."]
    return suggestions
