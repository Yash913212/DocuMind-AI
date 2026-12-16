from pathlib import Path
import json
import pymupdf
from PIL import Image, ImageDraw
root=Path(__file__).resolve().parents[2]
doc=pymupdf.open(root/'output/pdf/DocuMind-AI-Project-Guide.pdf')
assert len(doc)==16
out=root/'tmp/pdfs';out.mkdir(parents=True,exist_ok=True)
for i,page in enumerate(doc):
 page.get_pixmap(matrix=pymupdf.Matrix(1.15,1.15)).save(out/f'page-{i+1:02}.png')
 for block in page.get_text('blocks'):
  assert block[1]>=0 and block[3]<=page.rect.height and block[0]>=0 and block[2]<=page.rect.width,(i,block)
 assert len(page.get_text().strip())>100,(i,'Empty or incomplete page')
text='\n'.join(p.get_text() for p in doc)
assert '21 NOVEMBER 2026' in text and 'Backend API map' in text and 'Source index and glossary' in text
assert len(doc.get_toc())==15
assert (root/'output/pdf/DocuMind-AI-Project-Guide.pdf').read_bytes()==(root/'Frontend/public/documents/documind-ai-project-guide.pdf').read_bytes()
doc[0].get_pixmap(matrix=pymupdf.Matrix(.75,.75)).save(root/'Frontend/public/documents/project-guide-cover.png')
for start in range(0,len(doc),4):
 sheet=Image.new('RGB',(1400,2010),'#dedede')
 for k in range(4):
  im=Image.open(out/f'page-{start+k+1:02}.png').convert('RGB');im.thumbnail((680,970));x=(k%2)*700+10;y=(k//2)*1005+25;sheet.paste(im,(x,y));ImageDraw.Draw(sheet).text((x,y-18),f'PAGE {start+k+1:02}',fill='black')
 sheet.save(out/f'review-{start//4+1}.png')
result={'pages':len(doc),'outlineEntries':len(doc.get_toc()),'textWithinPageBounds':True,'publicCopyMatches':True,'wordCount':len(text.split()),'edition':'21 November 2026'}
(root/'docs/project-guide/pdf-checks.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result))
