from app.models import Resume, Experience, Education
from app.services import ats, safety
from app.services.cover_letter import write_cover_letter


def sample_resume() -> Resume:
    return Resume(
        name="Alex Rivera", title="Backend Engineer",
        email="alex@example.com", phone="555-0100",
        summary="Backend engineer who builds APIs.",
        skills=["Python", "FastAPI", "PostgreSQL", "Docker"],
        experience=[Experience(role="Backend Engineer", company="Acme", start="Jan 2022",
                               end="Present",
                               bullets=["Built REST APIs in Python serving internal tools",
                                        "Helped with database migrations"])],
        education=[Education(school="State University", degree="BSc", field="Computer Science")],
    )


def test_format_score_without_jd():
    score, breakdown = ats.format_score(sample_resume())
    assert 0 <= score <= 100
    assert len(breakdown) == 5
    assert sum(b.weight for b in breakdown) == 100


def test_match_score_needs_jd_keywords():
    jd = "We need a Python engineer with FastAPI, Kubernetes and AWS experience."
    score, matched, missing, breakdown = ats.match_score(sample_resume(), jd)
    assert "python" in matched and "fastapi" in matched
    assert "kubernetes" in missing or "aws" in missing
    assert 0 <= score <= 100
    assert sum(b.weight for b in breakdown) == 100


def test_hidden_bullets_are_excluded_from_scoring_text():
    r = sample_resume()
    r.experience[0].hidden_bullets = [0]
    text = ats.resume_text(r)
    assert "REST APIs" not in text
    assert "database migrations" in text


def test_safety_flags_invented_metric():
    status, notes = safety.check("Built APIs in Python", "Built APIs in Python cutting costs by 42%")
    assert status == "flagged" and notes


def test_safety_ok_for_plain_rewrite():
    status, _ = safety.check("Helped with database migrations", "Delivered database migrations")
    assert status == "ok"


def test_safety_flags_new_tool_skill():
    # Rule 2: claiming a JD skill the candidate never had must be flagged
    status, notes = safety.check(
        "Built APIs in Python",
        "Built APIs in Python with Kubernetes on AWS",
        allowed_extra={"python"},
    )
    assert status == "flagged"
    assert any("kubernetes" in n.lower() or "aws" in n.lower() for n in notes)


def test_safety_allows_claimed_skill():
    status, _ = safety.check(
        "Built APIs with FastAPI",
        "Developed APIs with FastAPI",
        allowed_extra={"fastapi"},
    )
    assert status == "ok"


def test_local_cover_letter_does_not_invent_missing_skills():
    r = sample_resume()
    jd = "Senior Backend Engineer at Northwind. Requires Python, FastAPI, Kubernetes and AWS."
    result = write_cover_letter(r, jd, "llama-3.3-70b-versatile", api_key=None)
    assert result.mode == "local-fallback"
    assert "Alex Rivera" in result.text
    assert "kubernetes" not in result.text.lower()
    assert "aws" not in result.text.lower()
