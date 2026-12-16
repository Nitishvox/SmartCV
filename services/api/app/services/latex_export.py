"""Overleaf-ready LaTeX export — plain Python, same data as the preview.

The output follows the familiar single-column "Jake's Resume" layout that
compiles on Overleaf with pdfLaTeX. Hidden master-resume bullets are left
out, exactly like the live preview and PDF print.
"""
from __future__ import annotations
import re
from ..models import Resume
from .ats import visible_bullets, visible_project_bullets

_LATEX_ESCAPES = {
    "\\": r"\textbackslash{}",
    "&": r"\&",
    "%": r"\%",
    "$": r"\$",
    "#": r"\#",
    "_": r"\_",
    "{": r"\{",
    "}": r"\}",
    "~": r"\textasciitilde{}",
    "^": r"\textasciicircum{}",
}

_UNICODE_REPLACEMENTS = {
    "–": "--",
    "—": "---",
    "’": "'",
    "‘": "'",
    "“": "''",
    "”": "''",
    "•": "",
    "…": "...",
    "\u00a0": " ",
}

PREAMBLE = r"""%-------------------------
% SmartCV resume export (Overleaf-ready)
% How to use:
%   1. Overleaf -> New Project -> Upload Project
%   2. Upload this .tex file
%   3. Compile with pdfLaTeX
%------------------------
\documentclass[letterpaper,11pt]{article}

\usepackage{latexsym}
\usepackage[empty]{fullpage}
\usepackage{titlesec}
\usepackage[usenames,dvipsnames]{color}
\usepackage{verbatim}
\usepackage{enumitem}
\usepackage[hidelinks]{hyperref}
\usepackage{fancyhdr}
\usepackage[english]{babel}
\usepackage{tabularx}
\input{glyphtounicode}

\pagestyle{fancy}
\fancyhf{}
\fancyfoot{}
\renewcommand{\headrulewidth}{0pt}
\renewcommand{\footrulewidth}{0pt}

% Adjust margins
\addtolength{\oddsidemargin}{-0.5in}
\addtolength{\evensidemargin}{-0.5in}
\addtolength{\textwidth}{1in}
\addtolength{\topmargin}{-0.6in}
\addtolength{\textheight}{1.2in}

\urlstyle{same}

\raggedbottom
\raggedright
\setlength{\tabcolsep}{0in}

% Sections formatting
\titleformat{\section}{
  \vspace{-4pt}\scshape\raggedright\large
}{}{0em}{}[\color{black}\titlerule \vspace{-5pt}]

% Ensure that generate pdf is machine readable/ATS parsable
\pdfgentounicode=1

% Custom commands
\newcommand{\resumeItem}[1]{\item\small{{#1 \vspace{-2pt}}}}
\newcommand{\resumeSubheading}[4]{
  \vspace{-2pt}\item
    \begin{tabular*}{0.97\textwidth}[t]{l@{\extracolsep{\fill}}r}
      \textbf{#1} & #2 \\
      \textit{\small#3} & \textit{\small #4} \\
    \end{tabular*}\vspace{-7pt}
}
\newcommand{\resumeSubHeadingListStart}{\begin{itemize}[leftmargin=0.15in, label={}]}
\newcommand{\resumeSubHeadingListEnd}{\end{itemize}}
\newcommand{\resumeItemListStart}{\begin{itemize}}
\newcommand{\resumeItemListEnd}{\end{itemize}\vspace{-5pt}}

\begin{document}
"""


def escape_latex(text: str) -> str:
    """Escape a plain string for LaTeX body text."""
    cleaned = (text or "").replace("\r", " ").replace("\n", " ")
    for src, dst in _UNICODE_REPLACEMENTS.items():
        cleaned = cleaned.replace(src, dst)
    cleaned = re.sub(r"[ \t]{2,}", " ", cleaned).strip()
    return "".join(_LATEX_ESCAPES.get(ch, ch) for ch in cleaned)


def _safe_url(url: str) -> str:
    """Keep a URL usable inside \\href without breaking the argument."""
    url = (url or "").strip()
    if not url:
        return ""
    if not re.match(r"(?i)^https?://|^mailto:", url):
        if "@" in url and " " not in url and "linkedin" not in url.lower():
            url = "mailto:" + url
        else:
            url = "https://" + url
    # \href handles most characters, but these end or break the argument.
    return re.sub(r"[{}\\%#]", "", url)


def _link(url: str, label: str) -> str:
    safe = _safe_url(url)
    label_tex = escape_latex(label)
    if not safe:
        return label_tex
    return rf"\href{{{safe}}}{{{label_tex}}}"


def _date_range(start: str, end: str) -> str:
    start, end = (start or "").strip(), (end or "").strip()
    if start and end:
        return f"{start} -- {end}"
    return start or end


def _filename(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", (name or "").lower()).strip("-")
    return f"{slug}-resume.tex" if slug else "smartcv-resume.tex"


def _compact_preamble(preamble: str) -> str:
    """Tighter margins, font and list spacing so the resume fits fewer pages."""
    return (
        preamble.replace("[letterpaper,11pt]", "[letterpaper,10pt]")
        .replace(r"\addtolength{\topmargin}{-0.6in}", r"\addtolength{\topmargin}{-0.75in}")
        .replace(r"\addtolength{\textheight}{1.2in}", r"\addtolength{\textheight}{1.5in}")
        .replace(r"\vspace{-4pt}\scshape\raggedright\large", r"\vspace{-7pt}\scshape\raggedright\large")
        .replace(r"\titlerule \vspace{-5pt}", r"\titlerule \vspace{-8pt}")
        .replace(r"{#1 \vspace{-2pt}}", r"{#1 \vspace{-3pt}}")
        .replace(r"\end{tabular*}\vspace{-7pt}", r"\end{tabular*}\vspace{-10pt}")
        .replace(r"\end{itemize}\vspace{-5pt}", r"\end{itemize}\vspace{-8pt}")
        .replace(
            r"\usepackage{enumitem}",
            "\\usepackage{enumitem}\n\\setlist[itemize]{itemsep=-2pt, topsep=1pt, parsep=0pt}",
        )
    )


def resume_to_latex(
    r: Resume,
    density: str = "normal",
    hidden_sections: list[str] | None = None,
) -> str:
    """Build a complete, compilable .tex document from a Resume."""
    hidden = {s.strip().lower() for s in (hidden_sections or [])}
    preamble = _compact_preamble(PREAMBLE) if density == "compact" else PREAMBLE
    lines: list[str] = [preamble]

    # ---- Header
    name = escape_latex(r.name) or "Your Name"
    lines.append(r"\begin{center}")
    lines.append(r"    \textbf{\Huge \scshape " + name + r"} \\ \vspace{1pt}")
    if r.title.strip():
        lines.append(r"    \small " + escape_latex(r.title) + r" \\ \vspace{1pt}")
    contact: list[str] = []
    if r.phone.strip():
        contact.append(escape_latex(r.phone))
    if r.email.strip():
        contact.append(_link(r.email, r.email))
    if r.location.strip():
        contact.append(escape_latex(r.location))
    if r.linkedin.strip():
        contact.append(_link(r.linkedin, r.linkedin))
    if r.github.strip():
        contact.append(_link(r.github, r.github))
    if r.website.strip():
        contact.append(_link(r.website, r.website))
    for link in (r.links or []):
        if link.strip():
            contact.append(_link(link, link))
    if contact:
        lines.append(r"    \small " + r" $|$ ".join(contact))
    lines.append(r"\end{center}")
    lines.append("")

    # ---- Summary
    if r.summary.strip() and "summary" not in hidden:
        lines.append(r"\section{Summary}")
        lines.append(r"  \small{" + escape_latex(r.summary) + "}")
        lines.append("")

    # ---- Skills
    skills = [s.strip() for s in r.skills if s.strip()]
    if skills and "skills" not in hidden:
        lines.append(r"\section{Skills}")
        lines.append(r"  \small{" + ", ".join(escape_latex(s) for s in skills) + "}")
        lines.append("")

    # ---- Experience
    if r.experience and "experience" not in hidden:
        lines.append(r"\section{Experience}")
        lines.append(r"  \resumeSubHeadingListStart")
        for exp in r.experience:
            role = escape_latex(exp.role) or "Role"
            company = escape_latex(exp.company)
            location = escape_latex(exp.location)
            dates = escape_latex(_date_range(exp.start, exp.end))
            lines.append(
                r"    \resumeSubheading"
                + "\n      {" + role + "}{" + dates + "}"
                + "\n      {" + company + "}{" + location + "}"
            )
            bullets = visible_bullets(exp)
            if bullets:
                lines.append(r"      \resumeItemListStart")
                for bullet in bullets:
                    lines.append(r"        \resumeItem{" + escape_latex(bullet) + "}")
                lines.append(r"      \resumeItemListEnd")
        lines.append(r"  \resumeSubHeadingListEnd")
        lines.append("")

    # ---- Projects
    if r.projects and "projects" not in hidden:
        lines.append(r"\section{Projects}")
        lines.append(r"  \resumeSubHeadingListStart")
        for proj in r.projects:
            name = escape_latex(proj.name) or "Project"
            link = proj.link.strip()
            head = _link(link, name) if link else name
            dates = ""
            lines.append(
                r"    \resumeSubheading"
                + "\n      {" + head + "}{" + dates + "}"
                + "\n      {" + escape_latex(proj.description) + "}{" + escape_latex(proj.link) + "}"
            )
            bullets = visible_project_bullets(proj)
            if bullets:
                lines.append(r"      \resumeItemListStart")
                for bullet in bullets:
                    lines.append(r"        \resumeItem{" + escape_latex(bullet) + "}")
                lines.append(r"      \resumeItemListEnd")
        lines.append(r"  \resumeSubHeadingListEnd")
        lines.append("")

    # ---- Certifications
    if r.certifications and "certifications" not in hidden:
        lines.append(r"\section{Certifications}")
        lines.append(r"  \resumeSubHeadingListStart")
        for cert in r.certifications:
            name = escape_latex(cert.name) or "Certificate"
            issuer = escape_latex(cert.issuer)
            dates = escape_latex(cert.date)
            lines.append(
                r"    \resumeSubheading"
                + "\n      {" + name + "}{" + dates + "}"
                + "\n      {" + issuer + "}{" + escape_latex(cert.notes) + "}"
            )
        lines.append(r"  \resumeSubHeadingListEnd")
        lines.append("")

    # ---- Achievements
    if r.achievements and "achievements" not in hidden:
        lines.append(r"\section{Achievements}")
        lines.append(r"  \begin{itemize}")
        for a in r.achievements:
            if a.strip():
                lines.append(r"    \resumeItem{" + escape_latex(a) + "}")
        lines.append(r"  \end{itemize}")
        lines.append("")

    # ---- Custom sections
    for sec in r.customSections:
        if sec.hidden or not sec.items:
            continue
        title = escape_latex(sec.title) or "Additional"
        lines.append(r"\section{" + title + "}")
        lines.append(r"  \begin{itemize}")
        for item in sec.items:
            if item.strip():
                lines.append(r"    \resumeItem{" + escape_latex(item) + "}")
        lines.append(r"  \end{itemize}")
        lines.append("")

    # ---- Education
    if r.education and "education" not in hidden:
        lines.append(r"\section{Education}")
        lines.append(r"  \resumeSubHeadingListStart")
        for edu in r.education:
            school = escape_latex(edu.school) or "School"
            dates = escape_latex(_date_range(edu.start, edu.end))
            degree = escape_latex(edu.degree)
            if edu.field.strip():
                degree = (degree + " in " if degree else "") + escape_latex(edu.field)
            notes = escape_latex(edu.notes)
            lines.append(
                r"    \resumeSubheading"
                + "\n      {" + school + "}{" + dates + "}"
                + "\n      {" + degree + "}{" + notes + "}"
            )
        lines.append(r"  \resumeSubHeadingListEnd")
        lines.append("")

    lines.append(r"\end{document}")
    return "\n".join(lines) + "\n"


def export_filename(r: Resume) -> str:
    return _filename(r.name)
