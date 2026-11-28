"""Build the public guide from reviewed content; no backend or secrets are read."""
from pathlib import Path
from html import escape
import json
import re
import shutil

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'output/pdf/DocuMind-AI-Project-Guide.pdf'
PUBLIC = ROOT / 'Frontend/public/documents'
W, H = 595.276, 841.89
M = 48
WIDTH = W - 2 * M
EDITION_DATE = '28 NOVEMBER 2026'
EDITION_TITLE_DATE = '28 November 2026'


def _find_guide_fonts():
    for directory, regular, bold in (
        (Path('/System/Library/Fonts/Supplemental'), 'Arial.ttf', 'Arial Bold.ttf'),
        (Path('C:/Windows/Fonts'), 'arial.ttf', 'arialbd.ttf'),
        (Path('/usr/share/fonts/truetype/dejavu'), 'DejaVuSans.ttf', 'DejaVuSans-Bold.ttf'),
    ):
        reg_path, bold_path = directory / regular, directory / bold
        if reg_path.exists() and bold_path.exists():
            return reg_path, bold_path
    return None, None


def _markup_html(s: str) -> str:
    s = escape(s)
    s = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', s)
    s = re.sub(r'`([^`]+)`', r'<span style="font-family:monospace;font-size:8.8pt;">\1</span>', s)
    return s


def _build_with_reportlab(parts):
    from reportlab.pdfgen import canvas
    from reportlab.lib.colors import HexColor
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.platypus import Paragraph, Table, TableStyle, Spacer, Preformatted, Image as RLImage
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    reg_path, bold_path = _find_guide_fonts()
    if reg_path and bold_path:
        pdfmetrics.registerFont(TTFont('Guide', str(reg_path)))
        pdfmetrics.registerFont(TTFont('GuideBold', str(bold_path)))
        pdfmetrics.registerFontFamily('Guide', normal='Guide', bold='GuideBold', italic='Guide', boldItalic='GuideBold')
        font_reg, font_bold = 'Guide', 'GuideBold'
    else:
        font_reg, font_bold = 'Helvetica', 'Helvetica-Bold'

    ink, silver, red, paper = map(HexColor, ['#2A2A2A', '#C0C0C0', '#E10600', '#F4F4F4'])
    styles = {
        'body': ParagraphStyle('body', fontName=font_reg, fontSize=10, leading=14.2, textColor=ink, spaceAfter=5),
        'h2': ParagraphStyle('h2', fontName=font_bold, fontSize=13, leading=17, textColor=ink, spaceBefore=7, spaceAfter=4),
        'cell': ParagraphStyle('cell', fontName=font_reg, fontSize=8.3, leading=11.5, textColor=ink),
        'headcell': ParagraphStyle('headcell', fontName=font_bold, fontSize=8.3, leading=11.5, textColor=silver),
        'code': ParagraphStyle('code', fontName='Courier', fontSize=8.1, leading=11.2, textColor=ink, backColor=HexColor('#E5E5E5'), borderPadding=10, spaceBefore=3, spaceAfter=13),
    }

    def markup(s):
        s = escape(s)
        s = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', s)
        s = re.sub(r'`([^`]+)`', r'<font name="Courier" size="9">\1</font>', s)
        return s

    def blocks(text):
        lines = text.strip().splitlines()
        flow = []
        i = 1
        while i < len(lines):
            line = lines[i].strip()
            if not line:
                i += 1
                continue
            if line.startswith('<!-- image:'):
                rel = line.split(':', 1)[1].rstrip('-> ').strip()
                img_path = ROOT / rel
                if img_path.exists():
                    inner_w = WIDTH - 12
                    img = RLImage(str(img_path), width=inner_w, height=inner_w * (9 / 21))
                    frame = Table([[img]], colWidths=[WIDTH])
                    frame.setStyle(TableStyle([
                        ('BACKGROUND', (0, 0), (-1, -1), HexColor('#060B1D')),
                        ('LEFTPADDING', (0, 0), (-1, -1), 6),
                        ('RIGHTPADDING', (0, 0), (-1, -1), 6),
                        ('TOPPADDING', (0, 0), (-1, -1), 6),
                        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
                        ('LINEBELOW', (0, 0), (-1, -1), 1.5, HexColor('#00E5FF')),
                    ]))
                    flow.extend([Spacer(1, 4), frame, Spacer(1, 10)])
                i += 1
                continue
            if line.startswith('## '):
                flow.append(Paragraph(markup(line[3:]), styles['h2']))
                i += 1
                continue
            if line.startswith('```'):
                code = []
                i += 1
                while i < len(lines) and not lines[i].startswith('```'):
                    code.append(lines[i])
                    i += 1
                code_box = Table([[Preformatted('\n'.join(code), styles['code'])]], colWidths=[WIDTH])
                code_box.setStyle(TableStyle([
                    ('BACKGROUND', (0, 0), (-1, -1), HexColor('#E5E5E5')),
                    ('LEFTPADDING', (0, 0), (-1, -1), 10),
                    ('RIGHTPADDING', (0, 0), (-1, -1), 10),
                    ('TOPPADDING', (0, 0), (-1, -1), 7),
                    ('BOTTOMPADDING', (0, 0), (-1, -1), 7),
                ]))
                flow.extend([code_box, Spacer(1, 8)])
                i += 1
                continue
            if line.startswith('|'):
                rows = []
                while i < len(lines) and lines[i].strip().startswith('|'):
                    cells = [x.strip() for x in lines[i].strip().strip('|').split('|')]
                    if not all(re.fullmatch(r'[:\- ]+', cell) for cell in cells):
                        rows.append(cells)
                    i += 1
                ratio = .11 if rows[0][0] == 'Page' else .4
                ratios = [ratio, 1 - ratio] if len(rows[0]) == 2 else [.23, .42, .35]
                if any(len(row) != len(ratios) for row in rows):
                    raise ValueError('Inconsistent table column count')
                table = Table(
                    [[Paragraph(markup(cell), styles['headcell'] if n == 0 else styles['cell']) for cell in row] for n, row in enumerate(rows)],
                    colWidths=[WIDTH * r for r in ratios],
                    hAlign='LEFT',
                )
                table.setStyle(TableStyle([
                    ('BACKGROUND', (0, 0), (-1, 0), ink),
                    ('VALIGN', (0, 0), (-1, -1), 'TOP'),
                    ('LEFTPADDING', (0, 0), (-1, -1), 10),
                    ('RIGHTPADDING', (0, 0), (-1, -1), 10),
                    ('TOPPADDING', (0, 0), (-1, -1), 5.5),
                    ('BOTTOMPADDING', (0, 0), (-1, -1), 5.5),
                    ('ROWBACKGROUNDS', (0, 1), (-1, -1), [HexColor('#E8E8E8'), HexColor('#F4F4F4')]),
                    ('LINEBELOW', (0, 0), (-1, 0), 1, red),
                ]))
                flow.extend([table, Spacer(1, 12)])
                continue
            if re.match(r'^\d+\. ', line):
                flow.append(Paragraph(markup(line), styles['body']))
                i += 1
                continue
            paragraph = [line]
            i += 1
            while i < len(lines) and lines[i].strip() and not lines[i].startswith(('## ', '|', '```', '<!-- image:')) and not re.match(r'^\d+\. ', lines[i]):
                paragraph.append(lines[i].strip())
                i += 1
            flow.append(Paragraph(markup(' '.join(paragraph)), styles['body']))
        return flow

    total = len(parts) + 1
    c = canvas.Canvas(str(OUT), pagesize=(W, H), pageCompression=1)
    c.setTitle('DocuMind AI - Complete Website and Project Guide')
    c.setAuthor('DocuMind AI Project')
    c.setSubject('Features, architecture, privacy, setup and operation of the DocuMind AI website')
    logo = ROOT / 'Frontend/public/assets/brand/documind-connected-page.png'

    def footer(n):
        c.setStrokeColor(silver)
        c.setLineWidth(.5)
        c.line(M, 46, W - M, 46)
        c.setFont(font_reg, 7)
        c.setFillColor(ink)
        c.drawString(M, 31, 'DOCUMIND AI / PROJECT GUIDE')
        c.drawRightString(W - M - 42, 31, EDITION_DATE)
        c.setFillColor(red)
        c.setFont(font_bold, 9)
        c.drawRightString(W - M, 31, f'{n:02} / {total:02}')

    c.setFillColor(silver)
    c.rect(0, 0, W, H, fill=1, stroke=0)
    c.setFillColor(ink)
    c.rect(0, 270, W, H - 270, fill=1, stroke=0)
    c.drawImage(str(logo), M, H - 136, 80, 80, mask='auto')
    c.setFillColor(silver)
    c.setFont(font_reg, 11)
    c.drawString(M, H - 178, 'DOCUMIND AI')
    c.setFont(font_bold, 47)
    for i, line in enumerate(['Beyond the pages.', 'Inside the project.']):
        c.drawString(M, H - 267 - i * 56, line)
    c.setStrokeColor(red)
    c.setLineWidth(3)
    c.line(M, 397, M + 60, 397)
    c.setFillColor(silver)
    c.setFont(font_reg, 12)
    c.drawString(M, 365, 'COMPLETE WEBSITE & PROJECT GUIDE')
    c.setFont(font_reg, 10)
    c.drawString(M, 338, 'Engineering intelligence. Grounded in evidence.')
    c.setFillColor(ink)
    c.setFont(font_bold, 18)
    c.drawString(M, 225, 'From first visit to first verified source.')
    p = Paragraph('A practical reference to the website, seven workspace tools, document processing, system architecture, privacy controls, local setup and development workflow.', ParagraphStyle('coverbody', parent=styles['body'], fontSize=12, leading=18))
    _, ph = p.wrap(WIDTH, 100)
    p.drawOn(c, M, 194 - ph)
    c.setFont(font_reg, 9)
    c.drawString(M, 91, f'{total} PAGES   /   EDITION 03   /   {EDITION_DATE}')
    footer(1)
    c.showPage()
    for page, part in enumerate(parts, 2):
        title = part.strip().splitlines()[0][2:]
        c.setFillColor(paper)
        c.rect(0, 0, W, H, fill=1, stroke=0)
        c.bookmarkPage(f'chapter-{page}')
        c.addOutlineEntry(title, f'chapter-{page}', 0, False)
        c.setFillColor(red)
        c.setFont(font_bold, 9)
        c.drawString(M, H - 43, f'{page - 1:02}')
        c.setFillColor(ink)
        c.setFont(font_reg, 7.5)
        c.drawString(M + 29, H - 43, 'DOCUMIND / THE PROJECT EXPLAINED')
        heading = Paragraph(escape(title), ParagraphStyle('title', fontName=font_bold, fontSize=27, leading=30, textColor=ink))
        _, hh = heading.wrap(WIDTH, 100)
        heading.drawOn(c, M, H - 73 - hh)
        y = H - 73 - hh - 22
        for item in blocks(part):
            before = item.getSpaceBefore()
            after = item.getSpaceAfter()
            y -= before
            _, height = item.wrap(WIDTH, y - 65)
            if y - height < 64.99:
                raise RuntimeError(f'Page {page} ({title}) overflows by {65 - y + height:.1f}pt; shorten or restructure content.')
            item.drawOn(c, M, y - height)
            y -= height + after
        footer(page)
        c.showPage()
    c.save()


def _markdown_to_html(part: str, base_dir: Path) -> tuple[str, str]:
    lines = part.strip().splitlines()
    title = lines[0][2:].strip()
    html_parts = []
    i = 1
    while i < len(lines):
        line = lines[i].strip()
        if not line:
            i += 1
            continue
        if line.startswith('<!-- image:'):
            rel = line.split(':', 1)[1].rstrip('-> ').strip()
            img_name = Path(rel).name
            if (base_dir / img_name).exists():
                html_parts.append(
                    f'<div class="infographic-frame"><img src="{escape(img_name)}" /></div>'
                )
            i += 1
            continue
        if line.startswith('## '):
            html_parts.append(f'<h2>{_markup_html(line[3:].strip())}</h2>')
            i += 1
            continue
        if line.startswith('```'):
            code = []
            i += 1
            while i < len(lines) and not lines[i].startswith('```'):
                code.append(lines[i])
                i += 1
            html_parts.append(f'<pre>{escape(chr(10).join(code))}</pre>')
            i += 1
            continue
        if line.startswith('|'):
            rows = []
            while i < len(lines) and lines[i].strip().startswith('|'):
                cells = [x.strip() for x in lines[i].strip().strip('|').split('|')]
                if not all(re.fullmatch(r'[:\- ]+', cell) for cell in cells):
                    rows.append(cells)
                i += 1
            ratio = 11 if rows[0][0] == 'Page' else 40
            widths = [ratio, 100 - ratio] if len(rows[0]) == 2 else [23, 42, 35]
            if any(len(row) != len(widths) for row in rows):
                raise ValueError('Inconsistent table column count')
            table_html = ['<table>']
            for r_idx, row in enumerate(rows):
                tag = 'th' if r_idx == 0 else 'td'
                cells_html = ''.join(
                    f'<{tag} style="width:{widths[c_idx]}%;">{_markup_html(cell)}</{tag}>'
                    for c_idx, cell in enumerate(row)
                )
                table_html.append(f'<tr>{cells_html}</tr>')
            table_html.append('</table>')
            html_parts.append(''.join(table_html))
            continue
        if re.match(r'^\d+\. ', line):
            html_parts.append(f'<p class="list-item">{_markup_html(line)}</p>')
            i += 1
            continue
        paragraph = [line]
        i += 1
        while i < len(lines) and lines[i].strip() and not lines[i].startswith(('## ', '|', '```', '<!-- image:')) and not re.match(r'^\d+\. ', lines[i]):
            paragraph.append(lines[i].strip())
            i += 1
        html_parts.append(f'<p>{_markup_html(" ".join(paragraph))}</p>')
    return title, '\n'.join(html_parts)


def _build_with_pymupdf(parts):
    import tempfile
    import pymupdf
    from PIL import Image

    ink = (42 / 255, 42 / 255, 42 / 255)
    silver = (192 / 255, 192 / 255, 192 / 255)
    red = (225 / 255, 6 / 255, 0 / 255)
    paper = (244 / 255, 244 / 255, 244 / 255)

    reg_path, bold_path = _find_guide_fonts()
    with tempfile.TemporaryDirectory() as tmp_assets:
        tmp_dir = Path(tmp_assets)
        journey_png = ROOT / 'docs/documind-ai-journey-map.png'
        if journey_png.exists():
            with Image.open(journey_png) as im:
                im.convert('RGB').resize((1890, 810), Image.Resampling.LANCZOS).save(
                    tmp_dir / 'documind-ai-journey-map.png', format='JPEG', quality=92, optimize=True
                )
        archive = pymupdf.Archive(str(tmp_dir))

        total = len(parts) + 1
        doc = pymupdf.open()
        doc.set_metadata({
            'title': 'DocuMind AI - Complete Website and Project Guide',
            'author': 'DocuMind AI Project',
            'subject': 'Features, architecture, privacy, setup and operation of the DocuMind AI website',
        })

        if reg_path and bold_path:
            font_css = f"""
            @font-face {{ font-family: 'GuideSans'; src: url('{reg_path.as_posix()}'); font-weight: normal; }}
            @font-face {{ font-family: 'GuideSans'; src: url('{bold_path.as_posix()}'); font-weight: bold; }}
            """
            body_font = 'GuideSans, sans-serif'
        else:
            font_css = ''
            body_font = 'sans-serif'

        def draw_footer(page_obj, n: int):
            page_obj.draw_line((M, H - 46), (W - M, H - 46), color=silver, width=0.5)
            page_obj.insert_text((M, H - 31), 'DOCUMIND AI / PROJECT GUIDE', fontname='helv', fontsize=7, color=ink)
            tw = pymupdf.get_text_length(EDITION_DATE, fontname='helv', fontsize=7)
            page_obj.insert_text((W - M - 42 - tw, H - 31), EDITION_DATE, fontname='helv', fontsize=7, color=ink)
            num_str = f'{n:02} / {total:02}'
            nw = pymupdf.get_text_length(num_str, fontname='hebo', fontsize=9)
            page_obj.insert_text((W - M - nw, H - 31), num_str, fontname='hebo', fontsize=9, color=red)

        # Cover page
        cover = doc.new_page(width=W, height=H)
        cover.draw_rect(pymupdf.Rect(0, 0, W, H), color=None, fill=silver)
        cover.draw_rect(pymupdf.Rect(0, 0, W, H - 270), color=None, fill=ink)
        logo_path = ROOT / 'Frontend/public/assets/brand/documind-connected-page.png'
        if logo_path.exists():
            cover.insert_image(pymupdf.Rect(M, 56, M + 80, 136), filename=str(logo_path))
        cover.insert_text((M, 178), 'DOCUMIND AI', fontname='helv', fontsize=11, color=silver)
        for idx, line in enumerate(['Beyond the pages.', 'Inside the project.']):
            cover.insert_text((M, 267 + idx * 56), line, fontname='hebo', fontsize=44, color=silver)
        cover.draw_line((M, H - 397), (M + 60, H - 397), color=red, width=3)
        cover.insert_text((M, H - 365), 'COMPLETE WEBSITE & PROJECT GUIDE', fontname='helv', fontsize=12, color=silver)
        cover.insert_text((M, H - 338), 'Engineering intelligence. Grounded in evidence.', fontname='helv', fontsize=10, color=silver)
        cover.insert_text((M, H - 225), 'From first visit to first verified source.', fontname='hebo', fontsize=18, color=ink)
        cover.insert_textbox(
            pymupdf.Rect(M, H - 204, W - M, H - 110),
            'A practical reference to the website, seven workspace tools, document processing, system architecture, privacy controls, local setup and development workflow.',
            fontname='helv', fontsize=11.5, color=ink,
        )
        cover.insert_text((M, H - 91), f'{total} PAGES   /   EDITION 03   /   {EDITION_DATE}', fontname='helv', fontsize=9, color=ink)
        draw_footer(cover, 1)

        base_css = f"""
        {font_css}
        body {{ font-family: {body_font}; font-size: 9.4pt; line-height: 1.42; color: #2A2A2A; margin: 0; padding: 0; }}
        h1 {{ font-size: 24pt; line-height: 1.12; font-weight: bold; color: #2A2A2A; margin: 0 0 12pt 0; }}
        h2 {{ font-size: 12.2pt; line-height: 1.3; font-weight: bold; color: #2A2A2A; margin: 9pt 0 4pt 0; }}
        p {{ margin: 0 0 5pt 0; }}
        p.list-item {{ margin: 0 0 4pt 0; }}
        pre {{ font-family: monospace; font-size: 7.8pt; line-height: 1.35; background-color: #E5E5E5; padding: 7pt 9pt; margin: 3pt 0 9pt 0; white-space: pre-wrap; }}
        table {{ width: 100%; border-collapse: collapse; margin: 3pt 0 10pt 0; }}
        th {{ background-color: #2A2A2A; color: #C0C0C0; font-size: 8pt; font-weight: bold; text-align: left; padding: 5pt 8pt; border-bottom: 1.2pt solid #E10600; }}
        td {{ font-size: 8pt; line-height: 1.32; color: #2A2A2A; padding: 4.5pt 8pt; vertical-align: top; }}
        tr:nth-child(even) td {{ background-color: #E8E8E8; }}
        tr:nth-child(odd) td {{ background-color: #F4F4F4; }}
        .infographic-frame {{ background-color: #060B1D; padding: 6pt; margin: 4pt 0 10pt 0; border-bottom: 1.5pt solid #00E5FF; }}
        .infographic-frame img {{ width: 100%; display: block; }}
        """

        toc = []
        for page_num, part in enumerate(parts, 2):
            title, body_html = _markdown_to_html(part, tmp_dir)
            toc.append([1, title, page_num])
            pg = doc.new_page(width=W, height=H)
            pg.draw_rect(pymupdf.Rect(0, 0, W, H), color=None, fill=paper)
            pg.insert_text((M, 43), f'{page_num - 1:02}', fontname='hebo', fontsize=9, color=red)
            pg.insert_text((M + 29, 43), 'DOCUMIND / THE PROJECT EXPLAINED', fontname='helv', fontsize=7.5, color=ink)
            content_rect = pymupdf.Rect(M, 60, W - M, H - 62)
            spare, scale = pg.insert_htmlbox(
                content_rect,
                f'<h1>{escape(title)}</h1>\n{body_html}',
                css=base_css,
                archive=archive,
                scale_low=1.0,
            )
            if spare < 0 or scale < 1.0:
                raise RuntimeError(f'Page {page_num} ({title}) overflows page area (spare={spare:.1f}, scale={scale:.2f}).')
            draw_footer(pg, page_num)

        doc.set_toc(toc)
        doc.subset_fonts()
        doc.save(str(OUT), deflate=True, garbage=4)


def main():
    parts = (ROOT / 'docs/project-guide/content.md').read_text(encoding='utf-8').split('<!-- page -->')
    total = len(parts) + 1
    OUT.parent.mkdir(parents=True, exist_ok=True)
    PUBLIC.mkdir(parents=True, exist_ok=True)
    try:
        import reportlab  # noqa: F401
        _build_with_reportlab(parts)
    except ImportError:
        _build_with_pymupdf(parts)
    shutil.copy2(OUT, PUBLIC / 'documind-ai-project-guide.pdf')
    size = OUT.stat().st_size
    metadata = {
        'title': 'The DocuMind project guide',
        'pages': total,
        'edition': EDITION_TITLE_DATE,
        'size': f'{size / 1024:.0f} KB' if size < 1024 * 1024 else f'{size / 1024 / 1024:.1f} MB',
        'href': '/documents/documind-ai-project-guide.pdf',
        'cover': '/documents/project-guide-cover.png',
    }
    (ROOT / 'Frontend/src/data/projectGuide.json').write_text(json.dumps(metadata, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({'file': str(OUT), 'pages': total, 'bytes': size}))


if __name__ == '__main__':
    main()
