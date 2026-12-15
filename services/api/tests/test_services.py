from app.models import DEFAULT_MODEL, Resume, Experience, Education
from app.services import ats, safety
from app.services.cover_letter import write_cover_letter
from app.services.import_parser import parse_resume_text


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


def test_local_parser_extracts_experience_education_and_skills():
    text = """Jane Cooper
Product Designer
jane@email.com · (555) 010-1234 · Austin, TX

Summary
Product designer with 5 years of experience building design systems.

Experience
Senior Product Designer — Studio North
Jan 2021 – Present
Austin, TX
• Built a design system used by four product teams
• Ran usability tests with 20 customers

Product Designer — Brightpath
Jun 2018 – Dec 2020
• Designed onboarding flows for a mobile app

Education
University of Texas at Austin
B.F.A. in Design
2014 – 2018

Skills
Figma, Design Systems, User Research, Prototyping
"""
    r = parse_resume_text(text)
    assert r.name == "Jane Cooper"
    assert r.title == "Product Designer"
    assert r.email == "jane@email.com"
    assert "Austin, TX" in r.location
    assert len(r.experience) == 2
    assert r.experience[0].company == "Studio North"
    assert "design system" in r.experience[0].bullets[0].lower()
    assert r.experience[0].start == "Jan 2021"
    assert r.experience[0].end == "Present"
    assert len(r.education) == 1
    assert "University of Texas" in r.education[0].school
    assert "Design" in r.education[0].field
    assert "Figma" in r.skills


def test_local_cover_letter_does_not_invent_missing_skills():
    r = sample_resume()
    jd = "Senior Backend Engineer at Northwind. Requires Python, FastAPI, Kubernetes and AWS."
    result = write_cover_letter(r, jd, DEFAULT_MODEL, api_key=None)
    assert result.mode == "local-fallback"
    assert "Alex Rivera" in result.text
    assert "kubernetes" not in result.text.lower()
    assert "aws" not in result.text.lower()
