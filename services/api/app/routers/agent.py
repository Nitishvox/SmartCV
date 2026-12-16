from __future__ import annotations
import io
import ipaddress
import re
import socket
from urllib.parse import urlparse

import httpx
from fastapi import APIRouter, File, HTTPException, Response, UploadFile
from pypdf import PdfReader

from ..models import (
    AIBuilderRequest, AIBuilderResult, AICommandRequest, AICommandResult,
    AgentResult, CoverLetterRequest, CoverLetterResult, ImportResult,
    ImportTextRequest, LatexExportResult, LatexRequest, PdfRequest, ScoreRequest,
    TailorRequest, UrlRequest, Resume,
)
from ..services import ats
from ..services.agent import run_agent, structure_resume
from ..services.ai_builder import chat_with_builder
from ..services.ai_command import run_command
from ..services.cover_letter import write_cover_letter
from ..services.latex_export import export_filename, resume_to_latex
from ..services.pdf_export import export_pdf_filename, resume_to_pdf

router = APIRouter(tags=["agent"])


@router.get("/health")
def health():
    return {"status": "ok", "service": "smartcv"}


@router.post("/import-text", response_model=ImportResult)
def import_text(req: ImportTextRequest):
    """Turn pasted/uploaded resume text into structured fields via Groq (or a
    deterministic parser when no key is configured)."""
    if len(req.text.strip()) < 40:
        raise HTTPException(422, "That text is too short to be a resume — paste the full resume text.")
    return structure_resume(req.text, req.model, req.groq_api_key)


@router.post("/tailor", response_model=AgentResult)
def tailor(req: TailorRequest):
    if not req.job_description.strip():
        raise HTTPException(422, "Paste a job description first — tailoring needs a target job.")
    result = run_agent(req.resume, req.job_description, req.model, req.groq_api_key)
    return AgentResult(extracted_text="", **result)


@router.post("/score", response_model=AgentResult)
def score(req: ScoreRequest):
    f_score, f_break = ats.format_score(req.resume)
    result = AgentResult(format_score=f_score, format_breakdown=f_break,
                         steps=["Computed format + job-match scores (plain code, no AI)"])
    if req.job_description and req.job_description.strip():
        m_score, matched, missing, m_break = ats.match_score(req.resume, req.job_description)
        profile = ats.extract_jd_profile(req.job_description)
        result.match_score = m_score
        result.match_breakdown = m_break
        result.matched_keywords = matched
        result.missing_keywords = missing
        result.jd_title = profile["title"]
        result.jd_skills = profile["skills"]
        result.jd_required_skills = profile["required"]
        result.jd_preferred_skills = profile["preferred"]
        result.jd_seniority = profile["seniority"]
        result.jd_years = profile["years"]
    return result


@router.post("/ai-builder", response_model=AIBuilderResult)
def ai_builder(req: AIBuilderRequest):
    """Chat coach: reads the resume + job description, asks about work done,
    results and links, and drafts descriptions from the candidate's answers."""
    if not req.job_description.strip():
        raise HTTPException(422, "Paste a job description first — the AI Builder starts from a target job.")
    r = req.resume
    if not (r.name.strip() or r.skills or r.experience or r.projects or r.certifications or r.achievements or r.customSections or r.summary.strip()):
        raise HTTPException(422, "Add or import a resume first — the AI Builder reads your resume.")
    messages = [m for m in req.messages if m.content.strip()][-16:]
    return chat_with_builder(
        r, req.job_description, messages, req.model, req.groq_api_key, req.design)


@router.post("/ai-command", response_model=AICommandResult)
def ai_command(req: AICommandRequest):
    """One plain command ("fill my page", "move education up") becomes a list
    of reviewable edits. Nothing is applied here — the browser asks first."""
    if not req.command.strip():
        raise HTTPException(422, "Type a command first, for example “fill my page” or “move education up”.")
    r = req.resume
    if not (r.name.strip() or r.skills or r.experience or r.projects or r.certifications or r.achievements or r.customSections or r.summary.strip()):
        raise HTTPException(422, "Add or import a resume first — commands read your resume.")
    return run_command(r, req.job_description, req.command.strip(), req.design,
                       req.model, req.groq_api_key)


@router.post("/export-latex", response_model=LatexExportResult)
def export_latex(req: LatexRequest):
    """Return an Overleaf-ready .tex file built from the current resume."""
    r = req.resume
    if not (r.name.strip() or r.skills or r.experience or r.education or r.projects or r.certifications or r.achievements or r.customSections or r.summary.strip()):
        raise HTTPException(422, "Add your name, skills or a role before exporting LaTeX.")
    tex = resume_to_latex(r, density=req.density, hidden_sections=req.hidden_sections)
    warnings: list[str] = []
    if not r.experience:
        warnings.append("No roles yet — the Experience section is empty.")
    if not r.skills:
        warnings.append("No skills yet — the Skills section is empty.")
    return LatexExportResult(tex=tex, filename=export_filename(r), warnings=warnings)


@router.post("/export-pdf")
def export_pdf(req: PdfRequest):
    """Return a real A4 .pdf file the browser saves as a download."""
    r = req.resume
    if not (r.name.strip() or r.skills or r.experience or r.education or r.projects or r.certifications or r.achievements or r.customSections or r.summary.strip()):
        raise HTTPException(422, "Add your name, skills or a role before downloading a PDF.")
    try:
        data = resume_to_pdf(r, req)
    except Exception:  # never return a broken file or leak internals
        raise HTTPException(500, "Could not build the PDF file. Please try again or use the print option.")
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{export_pdf_filename(r)}"'},
    )


@router.post("/cover-letter", response_model=CoverLetterResult)
def cover_letter(req: CoverLetterRequest):
    if not req.job_description.strip():
        raise HTTPException(422, "Paste a job description first — the letter needs a target job.")
    return write_cover_letter(req.resume, req.job_description, req.model, req.groq_api_key)


@router.post("/parse-pdf")
async def parse_pdf(file: UploadFile = File(...)):
    """Extract raw text from an uploaded PDF (the 'parser X-ray').

    This is exactly the kind of text a basic ATS parser reads back.
    """
    data = await file.read()
    if len(data) > 8 * 1024 * 1024:
        raise HTTPException(413, "That PDF is larger than 8 MB.")
    try:
        reader = PdfReader(io.BytesIO(data))
        text = "\n".join((p.extract_text() or "") for p in reader.pages)
    except Exception:
        raise HTTPException(422, "Could not read that PDF. It may be scanned images or damaged.")
    if not text.strip():
        raise HTTPException(422, "No extractable text found — the file may be scanned images.")
    return {"text": text.strip(), "pages": len(reader.pages)}


_TAG = re.compile(r"<(script|style|noscript)[\s\S]*?</\1>", re.I)
_STRIP = re.compile(r"<[^>]+>")


def _assert_public_http_url(url: str) -> None:
    """Block non-http(s) schemes and private/loopback hosts (basic SSRF guard)."""
    parsed = urlparse((url or "").strip())
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise HTTPException(422, "Enter a full http(s) URL.")
    port = parsed.port or (443 if parsed.scheme == "https" else 80)
    try:
        infos = socket.getaddrinfo(parsed.hostname, port)
    except socket.gaierror as exc:
        raise HTTPException(422, "Could not resolve that URL's host.") from exc
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if (ip.is_private or ip.is_loopback or ip.is_link_local
                or ip.is_reserved or ip.is_multicast or ip.is_unspecified):
            raise HTTPException(422, "That address is not allowed.")


@router.post("/fetch-jd")
def fetch_jd(req: UrlRequest):
    """Fetch a job-posting URL and strip it to readable text. Best-effort."""
    _assert_public_http_url(req.url)
    try:
        resp = httpx.get(req.url.strip(), timeout=12, follow_redirects=True,
                         headers={"User-Agent": "Mozilla/5.0 (SmartCV/1.0)"})
        resp.raise_for_status()
        html = resp.text[:400_000]
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(422, "Could not fetch that URL. Paste the job description instead.")
    text = _STRIP.sub(" ", _TAG.sub(" ", html))
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n\s*\n+", "\n\n", text).strip()
    if len(text) < 80:
        raise HTTPException(422, "That page did not return enough readable text — paste the job description instead.")
    return {"text": text[:12000]}
