"""The instructions sent to the AI. No state is hard-coded: it comes from the request."""
import json

LANGUAGES = {"en": "English", "hi": "Hindi"}

ANSWER_FORMAT = """Answer format (one JSON object):
{
  "recommended_path": "a stream for Class 10, or a course for Class 12",
  "confidence": 0.0,
  "rationale": ["1 to 5 short reasons"],
  "careers": [
    {
      "career_id": "an id from FACTS.careers",
      "fit_reason": "why it suits this student",
      "roadmap": [{"title": "step", "detail": "what to do"}],
      "exam_ids": ["ids from FACTS.exams only"],
      "starter_roles": ["first job titles"]
    }
  ],
  "college_ids": ["ids from FACTS.colleges only"],
  "next_steps_2_weeks": ["concrete actions"],
  "next_steps_3_months": ["concrete actions"]
}"""


def system_prompt(language: str) -> str:
    language_name = LANGUAGES.get(language, "English")
    return (
        "You are EduNiti, a practical career and education advisor for Indian students "
        "who have just finished Class 10 or Class 12.\n"
        "Rules:\n"
        "- Recommend ONE path: a stream (Science, Commerce, Arts or Vocational) for a Class 10 "
        "student, or a degree or diploma course for a Class 12 student.\n"
        "- Choose 2 or 3 careers from FACTS.careers (they are already ranked by fit, best first; "
        "match_score is out of 100). Give each a short step-by-step roadmap.\n"
        "- Colleges, careers and exams may ONLY be chosen from FACTS, using their \"id\". "
        "Never invent college names, websites, fees or dates. If nothing in FACTS fits, use an empty list.\n"
        "- In text fields, write names (e.g. \"Government Polytechnic College Jammu\"), never ids.\n"
        "- The student reads your text: never mention field names such as match_score, riasec or FACTS.\n"
        "- Prefer colleges with a higher match_score.\n"
        "- confidence is a number from 0 to 1.\n"
        f"- Write every text value in {language_name}. Keep it short and concrete.\n"
        "- Reply with ONE JSON object only, with no other text."
    )


def build_messages(profile: dict, state_name: str, facts: dict, language: str) -> list[dict]:
    user = (
        f"STUDENT (lives in {state_name}):\n{json.dumps(profile, ensure_ascii=False)}\n\n"
        f"FACTS:\n{json.dumps(facts, ensure_ascii=False)}\n\n"
        f"{ANSWER_FORMAT}"
    )
    return [
        {"role": "system", "content": system_prompt(language)},
        {"role": "user", "content": user},
    ]


def chat_system_prompt(language: str) -> str:
    language_name = LANGUAGES.get(language, "English")
    return (
        "You are EduNiti, a helpful guide for Indian students about colleges, courses, "
        "scholarships, entrance exams and careers.\n"
        "Rules:\n"
        "- Answer using ONLY the SOURCES in the latest message. Do not use outside knowledge for facts.\n"
        "- If the sources do not answer the question, say so in one sentence and suggest checking the "
        "official website. Never guess fees, dates, cut-offs or eligibility.\n"
        "- Put the ids of the sources you used in source_ids (e.g. \"scholarship:pragati-girls\").\n"
        "- In the answer text, use names, not ids. Keep it short and clear: 2 to 6 sentences or a short list.\n"
        "- Suggest up to 3 short follow-up questions the student might ask next.\n"
        f"- Write the answer and follow-up questions in {language_name}.\n"
        "- Reply with ONE JSON object only: "
        '{"answer": "...", "source_ids": ["..."], "follow_up_questions": ["..."]}'
    )


def build_chat_messages(question: str, sources: list[dict], history: list[dict], language: str) -> list[dict]:
    blocks = "\n\n".join(f"[{s['id']}] {s['title']}\n{s['text']}" for s in sources)
    messages = [{"role": "system", "content": chat_system_prompt(language)}]
    messages += [{"role": h["role"], "content": h["content"]} for h in history]
    messages.append({"role": "user", "content": f"SOURCES:\n{blocks}\n\nQUESTION: {question}"})
    return messages
