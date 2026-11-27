"""Build the public guide from reviewed content; no backend or secrets are read."""
from pathlib import Path
from html import escape
import json, re, shutil
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph, Table, TableStyle, Spacer, Preformatted
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'output/pdf/DocuMind-AI-Project-Guide.pdf'
PUBLIC = ROOT / 'Frontend/public/documents'
FONT = Path('/System/Library/Fonts/Supplemental')
pdfmetrics.registerFont(TTFont('Guide', str(FONT / 'Arial.ttf')))
pdfmetrics.registerFont(TTFont('GuideBold', str(FONT / 'Arial Bold.ttf')))
pdfmetrics.registerFontFamily('Guide', normal='Guide', bold='GuideBold', italic='Guide', boldItalic='GuideBold')
W, H = 595.276, 841.89
M = 48
WIDTH = W - 2*M
INK, SILVER, RED, PAPER = map(HexColor, ['#2A2A2A','#C0C0C0','#E10600','#F4F4F4'])
styles = {
 'body': ParagraphStyle('body',fontName='Guide',fontSize=10,leading=14.2,textColor=INK,spaceAfter=5),
 'h2': ParagraphStyle('h2',fontName='GuideBold',fontSize=13,leading=17,textColor=INK,spaceBefore=7,spaceAfter=4),
 'cell': ParagraphStyle('cell',fontName='Guide',fontSize=8.3,leading=11.5,textColor=INK),
 'headcell': ParagraphStyle('headcell',fontName='GuideBold',fontSize=8.3,leading=11.5,textColor=SILVER),
 'code': ParagraphStyle('code',fontName='Courier',fontSize=8.1,leading=11.2,textColor=INK,backColor=HexColor('#E5E5E5'),borderPadding=10,spaceBefore=3,spaceAfter=13),
}
def markup(s):
 s=escape(s)
 s=re.sub(r'\*\*(.+?)\*\*',r'<b>\1</b>',s)
 s=re.sub(r'`([^`]+)`',r'<font name="Courier" size="9">\1</font>',s)
 return s

def blocks(text):
 lines=text.strip().splitlines(); flow=[];i=1
 while i<len(lines):
  line=lines[i].strip()
  if not line: i+=1;continue
  if line.startswith('## '):flow.append(Paragraph(markup(line[3:]),styles['h2']));i+=1;continue
  if line.startswith('```'):
   code=[];i+=1
   while i<len(lines) and not lines[i].startswith('```'):code.append(lines[i]);i+=1
   code_box=Table([[Preformatted('\n'.join(code),styles['code'])]],colWidths=[WIDTH])
   code_box.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,-1),HexColor('#E5E5E5')),('LEFTPADDING',(0,0),(-1,-1),10),('RIGHTPADDING',(0,0),(-1,-1),10),('TOPPADDING',(0,0),(-1,-1),7),('BOTTOMPADDING',(0,0),(-1,-1),7)]))
   flow.extend([code_box,Spacer(1,8)]);i+=1;continue
  if line.startswith('|'):
   rows=[]
   while i<len(lines) and lines[i].strip().startswith('|'):
    cells=[x.strip() for x in lines[i].strip().strip('|').split('|')]
    if not all(re.fullmatch(r'[:\- ]+',cell) for cell in cells):rows.append(cells)
    i+=1
   ratio=.11 if rows[0][0]=='Page' else .4
   ratios=[ratio,1-ratio] if len(rows[0])==2 else [.23,.42,.35]
   if any(len(row)!=len(ratios) for row in rows):raise ValueError('Inconsistent table column count')
   table=Table([[Paragraph(markup(cell),styles['headcell'] if n==0 else styles['cell']) for cell in row] for n,row in enumerate(rows)],colWidths=[WIDTH*r for r in ratios],hAlign='LEFT')
   table.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),INK),('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),10),('RIGHTPADDING',(0,0),(-1,-1),10),('TOPPADDING',(0,0),(-1,-1),5.5),('BOTTOMPADDING',(0,0),(-1,-1),5.5),('ROWBACKGROUNDS',(0,1),(-1,-1),[HexColor('#E8E8E8'),HexColor('#F4F4F4')]),('LINEBELOW',(0,0),(-1,0),1,RED)]))
   flow.extend([table,Spacer(1,12)]);continue
  if re.match(r'^\d+\. ',line):flow.append(Paragraph(markup(line),styles['body']));i+=1;continue
  paragraph=[line];i+=1
  while i<len(lines) and lines[i].strip() and not lines[i].startswith(('## ','|','```')) and not re.match(r'^\d+\. ',lines[i]):paragraph.append(lines[i].strip());i+=1
  flow.append(Paragraph(markup(' '.join(paragraph)),styles['body']))
 return flow

parts=(ROOT/'docs/project-guide/content.md').read_text().split('<!-- page -->')
TOTAL=len(parts)+1
OUT.parent.mkdir(parents=True,exist_ok=True);PUBLIC.mkdir(parents=True,exist_ok=True)
c=canvas.Canvas(str(OUT),pagesize=(W,H),pageCompression=1)
c.setTitle('DocuMind AI - Complete Website and Project Guide')
c.setAuthor('DocuMind AI Project')
c.setSubject('Features, architecture, privacy, setup and operation of the DocuMind AI website')
logo=ROOT/'Frontend/public/assets/brand/documind-connected-page.png'
def footer(n):
 c.setStrokeColor(SILVER);c.setLineWidth(.5);c.line(M,46,W-M,46)
 c.setFont('Guide',7);c.setFillColor(INK);c.drawString(M,31,'DOCUMIND AI / PROJECT GUIDE');c.drawRightString(W-M-42,31,'21 NOVEMBER 2026')
 c.setFillColor(RED);c.setFont('GuideBold',9);c.drawRightString(W-M,31,f'{n:02} / {TOTAL:02}')

# Cover
c.setFillColor(SILVER);c.rect(0,0,W,H,fill=1,stroke=0)
c.setFillColor(INK);c.rect(0,270,W,H-270,fill=1,stroke=0)
c.drawImage(str(logo),M,H-136,80,80,mask='auto')
c.setFillColor(SILVER);c.setFont('Guide',11);c.drawString(M,H-178,'DOCUMIND AI')
c.setFont('GuideBold',47)
for i,line in enumerate(['Beyond the pages.', 'Inside the project.']):c.drawString(M,H-267-i*56,line)
c.setStrokeColor(RED);c.setLineWidth(3);c.line(M,397,M+60,397)
c.setFillColor(SILVER);c.setFont('Guide',12);c.drawString(M,365,'COMPLETE WEBSITE & PROJECT GUIDE')
c.setFont('Guide',10);c.drawString(M,338,'Engineering intelligence. Grounded in evidence.')
c.setFillColor(INK);c.setFont('GuideBold',18);c.drawString(M,225,'From first visit to first verified source.')
p=Paragraph('A practical reference to the website, seven workspace tools, document processing, system architecture, privacy controls, local setup and development workflow.',ParagraphStyle('coverbody',parent=styles['body'],fontSize=12,leading=18))
pw,ph=p.wrap(WIDTH,100);p.drawOn(c,M,194-ph)
c.setFont('Guide',9);c.drawString(M,91,f'{TOTAL} PAGES   /   EDITION 02   /   21 NOVEMBER 2026')
footer(1);c.showPage()
for page,part in enumerate(parts,2):
 title=part.strip().splitlines()[0][2:]
 c.setFillColor(PAPER);c.rect(0,0,W,H,fill=1,stroke=0)
 c.bookmarkPage(f'chapter-{page}');c.addOutlineEntry(title,f'chapter-{page}',0,False)
 c.setFillColor(RED);c.setFont('GuideBold',9);c.drawString(M,H-43,f'{page-1:02}')
 c.setFillColor(INK);c.setFont('Guide',7.5);c.drawString(M+29,H-43,'DOCUMIND / THE PROJECT EXPLAINED')
 heading=Paragraph(escape(title),ParagraphStyle('title',fontName='GuideBold',fontSize=27,leading=30,textColor=INK))
 _,hh=heading.wrap(WIDTH,100);heading.drawOn(c,M,H-73-hh)
 y=H-73-hh-22
 items=blocks(part)
 for item in items:
  before=item.getSpaceBefore();after=item.getSpaceAfter()
  y-=before
  _,height=item.wrap(WIDTH,y-65)
  if y-height<64.99:raise RuntimeError(f'Page {page} ({title}) overflows by {65-y+height:.1f}pt; shorten or restructure content.')
  item.drawOn(c,M,y-height);y-=height+after
 footer(page);c.showPage()
c.save()
shutil.copy2(OUT,PUBLIC/'documind-ai-project-guide.pdf')
size=OUT.stat().st_size
metadata={'title':'The DocuMind project guide','pages':TOTAL,'edition':'21 November 2026','size':f'{size/1024/1024:.1f} MB','href':'/documents/documind-ai-project-guide.pdf','cover':'/documents/project-guide-cover.png'}
(ROOT/'Frontend/src/data/projectGuide.json').write_text(json.dumps(metadata,indent=2)+'\n')
print(json.dumps({'file':str(OUT),'pages':TOTAL,'bytes':size}))
