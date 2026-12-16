"""A4 PDF export — a real downloadable .pdf file built on the server.

Uses ReportLab's built-in fonts (no system fonts needed), so it works on
Vercel. Reads the same design settings as the browser preview: layout,
palette accent, heading style, font family, density, section order and
hidden sections. Hidden master-resume bullets are left out.
"""
from __future__ import annotations
import io
import re
from xml.sax.saxutils import escape as xml_escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.platypus import (
    HRFlowable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from ..models import PdfRequest, Resume
from .ats import visible_bullets, visible_project_bullets

_LAYOUTS = ("single", "sidebar", "banner", "timeline", "latex")
_HEADINGS = ("rule", "band", "caps")
_FONTS = {
    "serif": ("Times-Roman", "Times-Bold"),
    "sans": ("Helvetica", "Helvetica-Bold"),
}
_DENSITY = {
    "compact": {"body": 9.2, "leading": 11.4, "name": 21.0, "gap": 8.0, "margin": 34.0},
    "normal": {"body": 10.0, "leading": 12.6, "name": 24.0, "gap": 12.0, "margin": 42.0},
    "relaxed": {"body": 11.0, "leading": 14.2, "name": 27.0, "gap": 17.0, "margin": 54.0},
}
_SECTION_LABELS = {
    "summary": "Summary",
    "skills": "Skills",
    "experience": "Experience",
    "education": "Education",
    "projects": "Projects",
    "certifications": "Certifications",
    "achievements": "Achievements",
}
_SIDE_SECTIONS = ("skills", "education")

_REPLACEMENTS = {
    "\u2013": "-",
    "\u2014": "-",
    "\u2018": "'",
    "\u2019": "'",
    "\u201c": '"',
    "\u201d": '"',
    "\u2022": "-",
    "\u2026": "...",
    "\u2192": "->",
    "\u00a0": " ",
    "\t": " ",
}

_HEX_RE = re.compile(r"^#[0-9a-fA-F]{6}$")


def _hex(value: str, default: str) -> colors.Color:
    """Keep only a plain #rrggbb colour; fall back to the default."""
    v = (value or "").strip()
    return colors.HexColor(v if _HEX_RE.match(v) else default)


def _clean(text: str) -> str:
    """Fold curly punctuation to plain ASCII so built-in PDF fonts can draw it."""
    out = (text or "").replace("\r", " ").replace("\n", " ")
    for src, dst in _REPLACEMENTS.items():
        out = out.replace(src, dst)
    out = "".join(ch if 32 <= ord(ch) < 256 else "?" for ch in out)
    return re.sub(r"[ ]{2,}", " ", out).strip()


def _esc(text: str) -> str:
    return xml_escape(_clean(text))


def _date_range(start: str, end: str) -> str:
    start, end = _clean(start), _clean(end)
    if start and end:
        return f"{start} - {end}"
    return start or end


def export_pdf_filename(r: Resume) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", (r.name or "").lower()).strip("-")
    return f"{slug}-resume.pdf" if slug else "smartcv-resume.pdf"


def _tight_style() -> TableStyle:
    return TableStyle(
        [
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 0),
            ("TOPPADDING", (0, 0), (-1, -1), 0),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
        ]
    )


class _Story:
    """Builds the platypus flowables for one resume."""

    def __init__(self, r: Resume, req: PdfRequest, stacked: bool):
        self.r = r
        self.layout = req.layout if req.layout in _LAYOUTS else "single"
        self.heading = req.heading if req.heading in _HEADINGS else "rule"
        self.font = req.font if req.font in _FONTS else "sans"
        self.density = req.density if req.density in _DENSITY else "normal"
        self.size = _DENSITY[self.density]
        self.accent = _hex(req.accent, "#0d5c4a")
        self.soft = _hex(req.soft, "#e7f0ec")
        self.regular, self.bold = _FONTS[self.font]
        self.stacked = stacked or self.layout != "sidebar"
        self.margin = self.size["margin"]
        self.avail = A4[0] - 2 * self.margin

        order = [s for s in req.section_order if s in _SECTION_LABELS]
        for s in _SECTION_LABELS:
            if s not in order:
                order.append(s)
        self.order = order
        self.hidden = {s for s in req.hidden_sections if s in _SECTION_LABELS}

        body = self.size["body"]
        lead = self.size["leading"]
        self.st_body = ParagraphStyle(
            "body", fontName=self.regular, fontSize=body, leading=lead,
            textColor=colors.HexColor("#3f3f3f"),
        )
        self.st_bullet = ParagraphStyle(
            "bullet", parent=self.st_body, leftIndent=11, bulletIndent=0, spaceAfter=1.5,
        )
        self.st_detail = ParagraphStyle(
            "detail", parent=self.st_body, fontSize=body * 0.86,
            leading=lead * 0.9, textColor=colors.HexColor("#6b6b6b"),
        )
        self.st_detail_right = ParagraphStyle("detail_right", parent=self.st_detail, alignment=TA_RIGHT)

    # ---- helpers
    def has_content(self, sid: str) -> bool:
        r = self.r
        if sid == "summary":
            return bool(r.summary.strip())
        if sid == "skills":
            return any(s.strip() for s in r.skills)
        if sid == "experience":
            return bool(r.experience)
        if sid == "projects":
            return bool(r.projects)
        if sid == "certifications":
            return bool(r.certifications)
        if sid == "achievements":
            return any(a.strip() for a in r.achievements)
        return bool(r.education)

    def heading_flow(self, sid: str) -> list:
        label = _SECTION_LABELS[sid].upper()
        fs = self.size["body"] * 0.9
        gap = self.size["gap"]
        if self.heading == "band":
            width = stringWidth(label, self.bold, fs) + 14
            p = Paragraph(
                f"<b>{xml_escape(label)}</b>",
                ParagraphStyle(
                    "band", fontName=self.bold, fontSize=fs, leading=fs * 1.3, textColor=colors.white,
                ),
            )
            t = Table([[p]], colWidths=[width], hAlign="LEFT")
            t.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, -1), self.accent),
                        ("LEFTPADDING", (0, 0), (-1, -1), 6),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                        ("TOPPADDING", (0, 0), (-1, -1), 2.5),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5),
                    ]
                )
            )
            return [Spacer(1, gap * 0.85), t, Spacer(1, gap * 0.4)]
        p = Paragraph(
            f"<b>{xml_escape(label)}</b>",
            ParagraphStyle(
                "head", fontName=self.bold, fontSize=fs, leading=fs * 1.25,
                textColor=self.accent, spaceBefore=gap * 0.9, spaceAfter=1.5,
            ),
        )
        if self.heading == "caps":
            return [p]
        return [p, HRFlowable(width="100%", thickness=0.9, color=self.accent, spaceBefore=0, spaceAfter=gap * 0.4)]

    def date_row(self, left_markup: str, dates: str):
        left = Paragraph(left_markup, self.st_body)
        if not dates:
            return left
        dw = max(58.0, stringWidth(dates, self.regular, self.st_detail.fontSize) + 8)
        row = Table(
            [[left, Paragraph(xml_escape(dates), self.st_detail_right)]],
            colWidths=[self.avail - dw, dw],
        )
        row.setStyle(_tight_style())
        return row

    # ---- sections
    def section_body(self, sid: str) -> list:
        r = self.r
        gap = self.size["gap"]
        if sid == "summary":
            return [Paragraph(_esc(r.summary), self.st_body)]
        if sid == "skills":
            skills = [_clean(s) for s in r.skills if s.strip()]
            if self.layout == "sidebar" and not self.stacked:
                style = ParagraphStyle("skill", parent=self.st_body, spaceAfter=0.8)
                return [Paragraph(xml_escape(s), style) for s in skills]
            return [Paragraph(xml_escape("  \u00b7  ".join(skills)), self.st_body)]
        if sid == "projects":
            out: list = []
            for proj in r.projects:
                name = _clean(proj.name) or "Project"
                left = f"<b>{xml_escape(name)}</b>"
                if proj.description.strip():
                    left += f' <font color="#595959">- {xml_escape(_clean(proj.description))}</font>'
                out.append(self.date_row(left, _clean(proj.link)))
                bullets = [_clean(b) for b in visible_project_bullets(proj) if b.strip()]
                if bullets:
                    out.append(Spacer(1, 1.5))
                    for bullet in bullets:
                        out.append(Paragraph(xml_escape(bullet), self.st_bullet, bulletText="\u2022"))
                out.append(Spacer(1, gap * 0.55))
            return out
        if sid == "certifications":
            out: list = []
            for cert in r.certifications:
                name = _clean(cert.name) or "Certificate"
                left = f"<b>{xml_escape(name)}</b>"
                if cert.issuer.strip():
                    left += f' <font color="#595959">- {xml_escape(_clean(cert.issuer))}</font>'
                if cert.notes.strip():
                    left += f" {xml_escape(_clean(cert.notes))}"
                out.append(self.date_row(left, _clean(cert.date)))
                if cert.link.strip():
                    out.append(Paragraph(xml_escape(_clean(cert.link)), self.st_detail))
                out.append(Spacer(1, gap * 0.4))
            return out
        if sid == "achievements":
            out: list = []
            for a in r.achievements:
                if a.strip():
                    out.append(Paragraph(xml_escape(_clean(a)), self.st_bullet, bulletText="\u2022"))
            return out
        if sid == "experience":
            out: list = []
            for exp in r.experience:
                role = _clean(exp.role) or "Role"
                company = _clean(exp.company)
                left = f"<b>{xml_escape(role)}</b>"
                if company:
                    left += f' <font color="#595959">- {xml_escape(company)}</font>'
                out.append(self.date_row(left, _date_range(exp.start, exp.end)))
                if exp.location.strip():
                    out.append(Paragraph(_esc(exp.location), self.st_detail))
                bullets = [_clean(b) for b in visible_bullets(exp) if b.strip()]
                if bullets:
                    out.append(Spacer(1, 1.5))
                    for bullet in bullets:
                        out.append(Paragraph(xml_escape(bullet), self.st_bullet, bulletText="\u2022"))
                out.append(Spacer(1, gap * 0.55))
            return out
        out = []
        for edu in r.education:
            school = _clean(edu.school)
            degree = _clean(edu.degree)
            field = _clean(edu.field)
            head = degree or school or "Education"
            left = f"<b>{xml_escape(head)}</b>"
            if degree and school:
                left += f' <font color="#595959">- {xml_escape(school)}</font>'
            if field:
                left += f" {xml_escape(('in ' if degree else '') + field)}"
            out.append(self.date_row(left, _date_range(edu.start, edu.end)))
            if edu.notes.strip():
                out.append(Paragraph(_esc(edu.notes), self.st_detail))
            out.append(Spacer(1, gap * 0.55))
        return out

    # ---- header
    def _contact_line(self, light: bool = False) -> str:
        r = self.r
        parts = [_clean(p) for p in (r.location, r.email, r.phone, r.linkedin, r.github, r.website, *(r.links or [])) if p and p.strip()]
        if not parts:
            return ""
        sep = "  |  " if self.layout == "latex" else "  \u00b7  "
        color = "#ffffff" if light else "#595959"
        return f'<font color="{color}">{xml_escape(sep.join(parts))}</font>'

    def header_flow(self) -> list:
        r = self.r
        name = _clean(r.name) or "Your Name"
        title = _clean(r.title)
        contact = self._contact_line(light=self.layout == "banner")
        body = self.size["body"]
        centered = self.layout == "latex"

        if self.layout == "banner":
            white = colors.white
            st_name = ParagraphStyle(
                "bname", fontName=self.bold, fontSize=self.size["name"],
                leading=self.size["name"] * 1.15, textColor=white,
            )
            st_title = ParagraphStyle(
                "btitle", parent=st_name, fontSize=body * 1.05, leading=body * 1.35,
            )
            st_contact = ParagraphStyle(
                "bcontact", parent=st_name, fontSize=body * 0.84, leading=body * 1.2,
            )
            rows = [[Paragraph(f"<b>{xml_escape(name)}</b>", st_name)]]
            if title:
                rows.append([Paragraph(xml_escape(title), st_title)])
            if contact:
                rows.append([Paragraph(contact, st_contact)])
            t = Table(rows, colWidths=[self.avail])
            t.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, -1), self.accent),
                        ("LEFTPADDING", (0, 0), (-1, -1), 16),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 16),
                        ("TOPPADDING", (0, 0), (-1, -1), 3),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                        ("TOPPADDING", (0, 0), (0, 0), 14),
                        ("BOTTOMPADDING", (-1, -1), (-1, -1), 14),
                    ]
                )
            )
            return [t, Spacer(1, self.size["gap"] * 0.4)]

        st_name = ParagraphStyle(
            "name", fontName=self.bold, fontSize=self.size["name"],
            leading=self.size["name"] * 1.15, textColor=colors.HexColor("#171717"),
            alignment=TA_CENTER if centered else TA_LEFT, spaceAfter=1,
        )
        st_title = ParagraphStyle(
            "title", fontName=self.bold, fontSize=body * 1.06, leading=body * 1.35,
            textColor=self.accent, alignment=TA_CENTER if centered else TA_LEFT,
        )
        st_contact = ParagraphStyle(
            "contact", fontName=self.regular, fontSize=body * 0.84,
            leading=body * 1.25, textColor=colors.HexColor("#595959"),
            alignment=TA_CENTER if centered else TA_LEFT,
        )

        block: list = [Paragraph(f"<b>{xml_escape(name.upper() if centered else name)}</b>", st_name)]
        if title:
            block.append(Paragraph(xml_escape(title), st_title))
        if contact:
            block.append(Paragraph(contact, st_contact))

        if self.layout == "timeline":
            t = Table([[block]], colWidths=[self.avail])
            t.setStyle(
                TableStyle(
                    [
                        ("LINEBEFORE", (0, 0), (0, 0), 3, self.accent),
                        ("LEFTPADDING", (0, 0), (-1, -1), 10),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                        ("TOPPADDING", (0, 0), (-1, -1), 0),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                    ]
                )
            )
            return [t, Spacer(1, self.size["gap"] * 0.5)]

        header = list(block)
        if not centered:
            header.append(Spacer(1, 4))
            header.append(HRFlowable(width="100%", thickness=0.8, color=self.soft, spaceBefore=0, spaceAfter=0))
        return header

    def _custom_sections_flow(self) -> list:
        out: list = []
        for sec in self.r.customSections:
            if sec.hidden or not any(i.strip() for i in sec.items):
                continue
            label = (_clean(sec.title) or "Additional").upper()
            fs = self.size["body"] * 0.9
            gap = self.size["gap"]
            p = Paragraph(
                f"<b>{xml_escape(label)}</b>",
                ParagraphStyle(
                    "chead", fontName=self.bold, fontSize=fs, leading=fs * 1.25,
                    textColor=self.accent, spaceBefore=gap * 0.9, spaceAfter=1.5,
                ),
            )
            out.append(p)
            out.append(HRFlowable(width="100%", thickness=0.9, color=self.accent, spaceBefore=0, spaceAfter=gap * 0.4))
            for item in sec.items:
                if item.strip():
                    out.append(Paragraph(xml_escape(_clean(item)), self.st_bullet, bulletText="\u2022"))
            out.append(Spacer(1, gap * 0.4))
        return out

    # ---- whole story
    def build(self) -> list:
        story = self.header_flow()

        def add_section(out: list, sid: str) -> None:
            if sid in self.hidden or not self.has_content(sid):
                return
            out.extend(self.heading_flow(sid))
            out.extend(self.section_body(sid))

        if not self.stacked:
            left: list = []
            right: list = []
            for sid in self.order:
                if sid in _SIDE_SECTIONS:
                    add_section(left, sid)
                else:
                    add_section(right, sid)
            if left and right:
                col_l = self.avail * 0.31
                col_r = self.avail - col_l
                table = Table([[left, right]], colWidths=[col_l, col_r])
                table.setStyle(
                    TableStyle(
                        [
                            ("VALIGN", (0, 0), (-1, -1), "TOP"),
                            ("LEFTPADDING", (0, 0), (0, 0), 0),
                            ("RIGHTPADDING", (0, 0), (0, 0), 12),
                            ("LEFTPADDING", (1, 0), (1, 0), 14),
                            ("RIGHTPADDING", (1, 0), (1, 0), 0),
                            ("TOPPADDING", (0, 0), (-1, -1), 0),
                            ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                            ("LINEBEFORE", (1, 0), (1, 0), 0.6, colors.HexColor("#e2e2e2")),
                        ]
                    )
                )
                story.append(table)
                story.extend(self._custom_sections_flow())
                return story
            # one column empty — fall through to a normal stack

        for sid in self.order:
            add_section(story, sid)
        story.extend(self._custom_sections_flow())
        return story


def _render(r: Resume, req: PdfRequest, stacked: bool) -> bytes:
    story_builder = _Story(r, req, stacked)
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=story_builder.margin,
        rightMargin=story_builder.margin,
        topMargin=story_builder.margin,
        bottomMargin=story_builder.margin,
        title=f"{_clean(r.name) or 'Resume'} - Resume",
        author=_clean(r.name),
        subject="Resume",
        creator="SmartCV",
    )
    doc.build(story_builder.build())
    return buf.getvalue()


def resume_to_pdf(r: Resume, req: PdfRequest) -> bytes:
    """Return the bytes of an A4 PDF file for this resume and design."""
    try:
        return _render(r, req, stacked=False)
    except Exception:
        # A very long sidebar layout can overflow one page; stack it instead.
        if req.layout == "sidebar":
            return _render(r, req, stacked=True)
        raise
