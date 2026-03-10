import markdown
from markdown.extensions.codehilite import CodeHiliteExtension
from markdown.extensions.tables import TableExtension
from markdown.extensions.toc import TocExtension


def md_to_html(text):
    """Convert markdown text to HTML with common extensions."""
    md = markdown.Markdown(
        extensions=[
            "markdown.extensions.fenced_code",
            "markdown.extensions.tables",
            "markdown.extensions.toc",
            "markdown.extensions.nl2br",
        ]
    )
    html = md.convert(text)
    toc = md.toc if hasattr(md, "toc") else ""

    return {
        "html": html,
        "toc": toc,
        "sourceLength": len(text),
        "outputLength": len(html),
    }
