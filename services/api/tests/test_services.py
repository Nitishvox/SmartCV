from fastapi.testclient import TestClient

from app.main import app
from app.models import AIBuilderMessage, DEFAULT_MODEL, DesignState, Education, Experience, PdfRequest, Resume
from app.services import ats, safety
from app.services.agent import _clean_import_resume
from app.services.ai_builder import chat_with_builder
from app.services.groq_context import compact_messages
from app.services.ai_command import _sanitize, _with_mechanical, run_command
from app.services.cover_letter import write_cover_letter
from app.services.import_parser import parse_resume_text
from app.services.latex_export import escape_latex, resume_to_latex
from app.services.pdf_export import resume_to_pdf

client = TestClient(app)

PASTED_JD = """Senior Backend Engineer — Data Platform

About the role
We are hiring a Senior Backend Engineer to own services in our data platform.

Requirements:
- 4+ years of Python experience
- Production experience with FastAPI, Postgres, Docker and Kubernetes (K8s)
- Familiarity with AWS and CI/CD

Nice to have:
- Terraform and GraphQL
"""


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
    assert len(breakdown) == 8
    assert sum(b.weight for b in breakdown) == 100
    labels = {b.label for b in breakdown}
    assert {
        "Contact details", "Standard section headings", "Parseable dates",
        "Content depth", "Plain-text skills", "Quantified results",
        "Strong bullet openings", "Readable bullet length",
    } <= labels


def test_format_score_rewards_metrics_and_strong_openings():
    r = sample_resume()
    low, _ = ats.format_score(r)
    r.experience[0].bullets = [
        "Built REST APIs in Python that cut report time by 40% for 12 support agents",
        "Led migration of 3 services to Docker, reducing deploy time by 25%",
    ]
    high, _ = ats.format_score(r)
    assert high > low


def test_match_score_needs_jd_keywords():
    jd = "We need a Python engineer with FastAPI, Kubernetes and AWS experience."
    score, matched, missing, breakdown = ats.match_score(sample_resume(), jd)
    assert "python" in matched and "fastapi" in matched
    assert "kubernetes" in missing or "aws" in missing
    assert 0 <= score <= 100
    assert sum(b.weight for b in breakdown) == 100
    weights = {b.label: b.weight for b in breakdown}
    assert weights == {
        "Keyword coverage": 35,
        "Skills coverage": 20,
        "Title alignment": 15,
        "Section completeness": 10,
        "Date consistency": 10,
        "Quantified impact": 10,
    }


def test_jd_profile_splits_required_and_preferred_and_reads_aliases():
    profile = ats.extract_jd_profile(PASTED_JD)
    assert profile["title"] == "Senior Backend Engineer"
    assert profile["seniority"] == "senior"
    assert profile["years"] == 4
    for skill in ("python", "fastapi", "postgresql", "docker", "kubernetes", "aws", "ci/cd"):
        assert skill in profile["required"]
    assert "terraform" in profile["preferred"]
    assert "graphql" in profile["preferred"]
    assert "postgresql" not in profile["preferred"]


def test_alias_skills_match_resume_text():
    r = sample_resume()
    r.skills = ["Python", "Postgres", "K8s"]
    jd = "Backend Engineer. Requirements: Python, Postgres, K8s, AWS."
    _, matched, missing, _ = ats.match_score(r, jd)
    assert "python" in matched
    assert "postgresql" in matched
    assert "kubernetes" in matched
    assert "aws" in missing


def test_pasted_jd_scores_relevant_job_higher():
    r = sample_resume()
    good_jd = "Backend Engineer. Requirements: Python, FastAPI, PostgreSQL, Docker."
    bad_jd = "Florist. Requirements: floral arrangements, retail sales, visual merchandising."
    good_score, good_matched, _, _ = ats.match_score(r, good_jd)
    bad_score, _, _, _ = ats.match_score(r, bad_jd)
    assert "python" in good_matched
    assert good_score > bad_score
    assert good_score >= 70
    assert bad_score < 50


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


def test_clean_import_resume_dedupes_roles_education_and_skills():
    from app.models import Certification, CustomSection, Project

    r = _clean_import_resume(Resume(
        name="  M. Nitish ",
        skills=["Python", "python", "React", "Machine Learning", "a very long sentence that is not a skill"]
        + [f"Skill {i}" for i in range(30)],
        experience=[
            Experience(role="Full Stack Intern", company="Acme", start="2025", end="2025",
                       bullets=["Built APIs", "Built APIs"]),
            Experience(role="full stack intern", company="acme", start="2025", end="2025",
                       bullets=["Built APIs", "Fixed bugs"]),
        ],
        education=[
            Education(school="State University", degree="B.Tech", field="CSE", start="2022", end="2026"),
            Education(school="State University", degree="B.Tech", field="CSE", start="2022", end="2026"),
        ],
        projects=[Project(name="SmartCV", bullets=["Built a resume builder", "Built a resume builder"])],
        certifications=[Certification(name="AWS Cloud"), Certification(name="aws cloud")],
        customSections=[CustomSection(title="Languages", items=["English", "English", "Hindi"])],
    ))
    assert len(r.experience) == 1
    assert r.experience[0].bullets == ["Built APIs", "Fixed bugs"]
    assert len(r.education) == 1
    assert len(r.projects) == 1
    assert r.projects[0].bullets == ["Built a resume builder"]
    assert len(r.certifications) == 1
    assert len(r.skills) <= 20
    assert "Python" in r.skills and "python" not in r.skills
    assert r.customSections[0].items == ["English", "Hindi"]
    assert r.name == "M. Nitish"


def test_local_cover_letter_does_not_invent_missing_skills(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    r = sample_resume()
    jd = "Senior Backend Engineer at Northwind. Requires Python, FastAPI, Kubernetes and AWS."
    result = write_cover_letter(r, jd, DEFAULT_MODEL, api_key=None)
    assert result.mode == "local-fallback"
    assert "Alex Rivera" in result.text
    assert "kubernetes" not in result.text.lower()
    assert "aws" not in result.text.lower()


def test_latex_escape_handles_special_characters():
    assert escape_latex("R&D 12% $5 #1 a_b") == r"R\&D 12\% \$5 \#1 a\_b"
    assert escape_latex("Cut costs — fast") == "Cut costs --- fast"


def test_latex_export_is_complete_and_hides_bullets():
    r = sample_resume()
    r.name = "José & Sons"
    r.summary = "Cut costs 12% on R&D_infra $5k projects"
    r.skills = ["C++", "C#", "Python"]
    r.experience[0].company = "Acme_Corp #1"
    r.experience[0].bullets.append("Secret hidden bullet")
    r.experience[0].hidden_bullets = [0, 2]

    tex = resume_to_latex(r)
    assert tex.startswith("%---")
    assert r"\documentclass[letterpaper,11pt]{article}" in tex
    assert r"\begin{document}" in tex and r"\end{document}" in tex
    assert r"José \& Sons" in tex
    assert r"12\%" in tex
    assert r"R\&D\_infra" in tex
    assert r"\$5k" in tex
    assert r"Acme\_Corp \#1" in tex
    assert "C++" in tex and r"C\#" in tex
    assert r"\section{Skills}" in tex and r"\section{Experience}" in tex
    assert "State University" in tex
    assert "Secret hidden bullet" not in tex
    assert "Built REST APIs in Python serving internal tools" not in tex
    assert "Helped with database migrations" in tex


def test_api_score_with_pasted_jd():
    res = client.post("/api/score", json={
        "resume": sample_resume().model_dump(),
        "job_description": PASTED_JD,
    })
    assert res.status_code == 200
    data = res.json()
    assert data["match_score"] is not None
    assert data["jd_title"] == "Senior Backend Engineer"
    assert data["jd_seniority"] == "senior"
    assert data["jd_years"] == 4
    assert "kubernetes" in data["jd_required_skills"]
    assert "terraform" in data["jd_preferred_skills"]
    assert "aws" in data["missing_keywords"]
    assert "python" in data["matched_keywords"]
    assert len(data["match_breakdown"]) == 6


def test_api_export_latex_endpoint():
    res = client.post("/api/export-latex", json={"resume": sample_resume().model_dump()})
    assert res.status_code == 200
    data = res.json()
    assert data["filename"] == "alex-rivera-resume.tex"
    assert r"\resumeSubheading" in data["tex"]
    assert "Alex Rivera" in data["tex"]
    assert data["warnings"] == []


def test_api_export_latex_rejects_empty_resume():
    res = client.post("/api/export-latex", json={"resume": Resume().model_dump()})
    assert res.status_code == 422


def test_api_export_pdf_returns_a_real_pdf_file():
    res = client.post("/api/export-pdf", json={
        "resume": sample_resume().model_dump(),
        "layout": "single",
        "accent": "#1e3a8a",
        "heading": "rule",
        "font": "sans",
        "density": "normal",
    })
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/pdf"
    assert 'filename="alex-rivera-resume.pdf"' in res.headers["content-disposition"]
    assert res.content.startswith(b"%PDF-")
    assert len(res.content) > 1000


def test_export_pdf_all_layouts_and_headings():
    for layout in ("single", "sidebar", "banner", "timeline", "latex"):
        for heading in ("rule", "band", "caps"):
            req = PdfRequest(resume=sample_resume(), layout=layout, heading=heading,
                             accent="#7f1d1d", font="serif", density="compact")
            data = resume_to_pdf(sample_resume(), req)
            assert data.startswith(b"%PDF-")


def test_api_export_pdf_rejects_empty_resume():
    res = client.post("/api/export-pdf", json={"resume": Resume().model_dump()})
    assert res.status_code == 422


def test_ai_builder_local_asks_about_missing_skills_and_links(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    messages = [
        AIBuilderMessage(role="user", content="Review my resume against this job description and ask me questions.")
    ]
    result = chat_with_builder(sample_resume(), PASTED_JD, messages, DEFAULT_MODEL, api_key=None)
    assert result.mode == "local-fallback"
    assert result.questions
    low = result.reply.lower()
    assert "kubernetes" in low and "aws" in low
    assert "missing keywords" in low
    assert "linkedin" in low
    assert "questions for you" in low


def test_ai_builder_local_drafts_from_user_words_only(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    messages = [
        AIBuilderMessage(role="user", content="Review my resume against this job description."),
        AIBuilderMessage(role="assistant", content="Have you used Kubernetes?"),
        AIBuilderMessage(
            role="user",
            content="I built an internal dashboard with React that cut weekly reporting time by 3 hours. My GitHub is github.com/alex.",
        ),
    ]
    result = chat_with_builder(sample_resume(), PASTED_JD, messages, DEFAULT_MODEL, api_key=None)
    assert result.mode == "local-fallback"
    assert "Built an internal dashboard with React" in result.reply
    assert "3 hours" in result.reply
    assert "github.com/alex" in result.reply
    assert "Links noted" in result.reply
    assert result.questions


def test_api_ai_builder_endpoint(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    res = client.post("/api/ai-builder", json={
        "resume": sample_resume().model_dump(),
        "job_description": PASTED_JD,
        "messages": [{"role": "user", "content": "Review my resume for this job."}],
    })
    assert res.status_code == 200
    data = res.json()
    assert data["reply"]
    assert data["mode"] == "local-fallback"
    assert data["questions"]


def test_ai_builder_chat_proposes_one_page_actions_for_yes_no(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    messages = [
        AIBuilderMessage(role="user", content="Make it fit one page and compact the Overleaf code")
    ]
    result = chat_with_builder(sample_resume(), PASTED_JD, messages, DEFAULT_MODEL, api_key=None)
    assert result.mode == "local-fallback"
    density = next(a for a in result.actions if a.kind == "density")
    assert density.value == "compact"
    assert "yes" in result.reply.lower()
    assert result.questions == []


def test_ai_builder_chat_keeps_coach_reply_when_no_actions(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    messages = [AIBuilderMessage(role="user", content="Which missing skills should I ask about?")]
    result = chat_with_builder(sample_resume(), PASTED_JD, messages, DEFAULT_MODEL, api_key=None)
    assert result.actions == []
    assert result.questions


def test_api_ai_builder_accepts_design_and_returns_actions(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    res = client.post("/api/ai-builder", json={
        "resume": sample_resume().model_dump(),
        "job_description": PASTED_JD,
        "messages": [{"role": "user", "content": "make it one page"}],
        "design": {"density": "normal"},
    })
    assert res.status_code == 200
    data = res.json()
    assert data["actions"][0]["kind"] == "density"
    assert data["actions"][0]["value"] == "compact"


def test_groq_context_budget_keeps_newest_messages():
    messages = [
        AIBuilderMessage(role="user" if i % 2 == 0 else "assistant", content=f"message {i} " + "x" * 3000)
        for i in range(12)
    ]
    kept = compact_messages(messages)
    assert len(kept) <= 8
    assert sum(len(m.content) for m in kept) <= 5000 + 200
    assert kept[-1].content.startswith("message 11")


def test_latex_export_compact_density_and_hidden_sections():
    r = sample_resume()
    tex = resume_to_latex(r, density="compact", hidden_sections=["summary"])
    assert "[letterpaper,10pt]" in tex
    assert "setlist[itemize]" in tex
    assert r"\section{Summary}" not in tex
    assert r"\section{Experience}" in tex
    normal = resume_to_latex(r)
    assert "[letterpaper,11pt]" in normal
    assert "setlist[itemize]" not in normal


def test_api_ai_builder_needs_jd():
    res = client.post("/api/ai-builder", json={"resume": sample_resume().model_dump(), "messages": []})
    assert res.status_code == 422


def test_ai_command_local_fills_page_from_resume_facts(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    r = sample_resume()
    r.summary = ""
    result = run_command(r, PASTED_JD, "fill my page", DesignState(), DEFAULT_MODEL, api_key=None)
    assert result.mode == "local-fallback"
    kinds = [a.kind for a in result.actions]
    assert "summary" in kinds and "skills" in kinds
    summary = next(a for a in result.actions if a.kind == "summary")
    assert summary.text.startswith("Backend Engineer with hands-on work in Python")
    skills = next(a for a in result.actions if a.kind == "skills")
    # Only skills the resume text already shows — never the JD's missing ones.
    assert "rest api" in skills.items
    assert "kubernetes" not in skills.items
    assert "aws" not in skills.items


def test_ai_command_local_moves_and_hides_sections(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    moved = run_command(sample_resume(), "", "move education up", DesignState(), DEFAULT_MODEL, None)
    order = next(a for a in moved.actions if a.kind == "section_order")
    assert order.order == ["summary", "skills", "education", "experience", "projects", "certifications", "achievements"]

    hidden = run_command(sample_resume(), "", "hide summary", DesignState(), DEFAULT_MODEL, None)
    action = next(a for a in hidden.actions if a.kind == "hidden_sections")
    assert action.hidden == ["summary"]


def test_ai_command_local_one_page_sets_compact_density(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    result = run_command(sample_resume(), "", "make it one page", DesignState(), DEFAULT_MODEL, None)
    density = next(a for a in result.actions if a.kind == "density")
    assert density.value == "compact"


def test_ai_command_local_asks_for_links_instead_of_guessing(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    result = run_command(sample_resume(), "", "add my links", DesignState(), DEFAULT_MODEL, None)
    assert result.actions == []
    assert "AI Builder" in result.reply


def test_ai_command_sanitize_drops_skills_not_on_resume():
    actions, warnings = _sanitize(
        [{"kind": "skills", "items": ["Kubernetes", "REST API"]}], sample_resume(), DesignState())
    assert actions[0].items == ["REST API"]
    assert any("Kubernetes" in w for w in warnings)


def test_ai_command_sanitize_flags_invented_numbers():
    actions, _ = _sanitize(
        [{"kind": "summary", "text": "Backend engineer who cut costs by 40%."}],
        sample_resume(), DesignState())
    assert actions[0].flagged is True
    assert actions[0].notes


def test_api_ai_command_endpoint(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    res = client.post("/api/ai-command", json={
        "resume": sample_resume().model_dump(),
        "command": "move education up",
        "design": {"section_order": ["summary", "skills", "experience", "education"]},
    })
    assert res.status_code == 200
    data = res.json()
    assert data["mode"] == "local-fallback"
    assert data["actions"][0]["kind"] == "section_order"
    assert data["actions"][0]["order"][2] == "education"


def test_api_ai_command_needs_a_command():
    res = client.post("/api/ai-command", json={"resume": sample_resume().model_dump(), "command": "  "})
    assert res.status_code == 422


def test_ai_command_keeps_rule_based_edits_the_model_skips(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    local = run_command(sample_resume(), "", "move education up", DesignState(), DEFAULT_MODEL, None)
    merged = _with_mechanical([], local)
    assert [a.kind for a in merged] == ["section_order"]
    # A model action of the same kind is never duplicated.
    assert len(_with_mechanical(list(merged), local)) == 1


def test_ai_command_sanitize_skips_skills_already_listed():
    actions, warnings = _sanitize(
        [{"kind": "skills", "items": ["Python", "Kubernetes"]}], sample_resume(), DesignState())
    assert actions == []
    assert any("Kubernetes" in w for w in warnings)


def test_ai_command_sanitize_drops_unchanged_summary():
    r = sample_resume()
    actions, _ = _sanitize([{"kind": "summary", "text": r.summary}], r, DesignState())
    assert actions == []


def test_ai_command_fill_page_tightens_spacing(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    r = sample_resume()
    r.summary = ""
    result = run_command(r, "", "fill my page", DesignState(), DEFAULT_MODEL, None)
    density = next(a for a in result.actions if a.kind == "density")
    assert density.value == "compact"
