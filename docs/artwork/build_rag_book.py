"""Create editable, self-contained RAG diagrams for the book's image textures."""
from pathlib import Path
from html import escape
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'Frontend/public/assets/book'
INK='#2A2A2A'; SILVER='#C0C0C0'; RED='#E10600'
def text(x,y,s,size=26,fill=INK,weight=400,spacing=0):
 return f'<text x="{x}" y="{y}" fill="{fill}" font-family="Arial, Helvetica, sans-serif" font-size="{size}" font-weight="{weight}" letter-spacing="{spacing}">{escape(s)}</text>'
def rect(x,y,w,h,fill='none',stroke=INK,sw=2,rx=0):
 return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>'
def path(d,color=INK,width=3,arrow=False):
 return f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linejoin="round"'+(' marker-end="url(#arrow)"' if arrow else '')+'/>'
def arrow(d):return path(d,RED,5,True)
def page(title,desc,number):
 return [f'<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1920" viewBox="0 0 1400 1920" role="img"><title>{escape(title)}</title><desc>{escape(desc)}</desc><defs><marker id="arrow" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1 L11 6 L1 11" fill="none" stroke="{RED}" stroke-width="2"/></marker><pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="{INK}" stroke-opacity=".08" stroke-width="1"/></pattern></defs>',rect(0,0,1400,1920,SILVER,'none'),rect(34,34,1332,1852),rect(50,50,1300,1820,'url(#grid)','none'),text(85,112,'DOCUMIND  /  THE RAG ATLAS',24,weight=700,spacing=3),text(1130,112,f'PLATE {number}',24),path('M85 145H1315',INK,3),rect(85,176,9,27,RED,'none'),text(111,199,'RETRIEVAL-AUGMENTED GENERATION',23,spacing=2),path('M85 1820H1315',INK,2),text(85,1860,'SOURCE  →  CONTEXT  →  INTELLIGENCE',22,weight=700,spacing=1),text(1205,1860,number,25,RED,700)]
def stage(x,y,w,number,title,detail):
 return [rect(x,y,w,146,INK,INK),text(x+28,y+43,number,23,SILVER,700,3),text(x+95,y+61,title,39,SILVER,700),text(x+95,y+109,detail,24,SILVER)]
def section(x,y,label):return text(x,y,label,23,RED,700,2)
def write(name,items): (OUT/name).write_text('\n'.join(items)+ '\n</svg>\n')

s=page('Documents to knowledge — RAG indexing','Document ingestion, extraction, chunking, embedding and storage with source metadata.','01')
s += [text(85,292,'FROM DOCUMENTS',77,weight=700,spacing=-3),text(85,380,'TO KNOWLEDGE.',77,weight=700,spacing=-3),text(88,433,'A traceable path from source files to a searchable index.',28),section(85,504,'THE INDEXING PIPELINE')]
for i,(title,detail) in enumerate([('INGEST & EXTRACT','PDF · text · tables · diagrams'),('SPLIT INTO CHUNKS','Preserve context and overlap'),('CREATE EMBEDDINGS','Encode meaning as vectors'),('STORE & INDEX','Vectors + text + source metadata')]):
 y=550+i*258
 s+=stage(85,y,720,f'0{i+1}',title,detail)
 if i<3:s += [arrow(f'M445 {y+151}V{y+243}')]
# Explanatory side diagrams, aligned with each step.
s += [text(878,573,'SOURCE FILES',23,weight=700,spacing=2)]
for i,label in enumerate(['PDF','TXT','IMG']):
 x=879+i*122;s += [rect(x,596,102,107,'none',INK,2),path(f'M{x+69} 596V626H{x+102}',INK,2),text(x+15,675,label,22,weight=700)]
s += [path('M805 623H850',RED,3),text(878,820,'CONTEXT WINDOWS',23,weight=700,spacing=1)]
for i,w in enumerate([320,260,300]):
 y=848+i*36;s += [rect(878,y,w,22,INK,'none'),rect(878+w-65,y,65,22,RED,'none')]
s += [text(878,988,'Shared overlap',23),path('M805 881H850',RED,3),text(878,1089,'VECTOR SPACE',23,weight=700,spacing=2),path('M894 1241V1128M894 1241H1249',INK,2)]
for i in range(28):
 x=915+(i*73%303);y=1141+(i*37%86)
 s += [f'<circle cx="{x}" cy="{y}" r="{6 if i%6 else 9}" fill="{RED if i%6==0 else INK}" opacity="{.9 if i%6==0 else .5}"/>']
s += [path('M805 1139H850',RED,3),text(878,1346,'PROVENANCE',23,weight=700,spacing=2),text(878,1398,'document_id',30),text(878,1443,'page / section',30),text(878,1488,'source_chunk',30),path('M805 1397H850',RED,3),path('M85 1559H1315',INK,2),section(85,1620,'THE KNOWLEDGE INDEX'),text(85,1684,'Find meaning.',49,weight=700),text(85,1745,'Keep the source.',49,weight=700),rect(858,1622,420,126,'none',INK,3),text(885,1673,'DENSE VECTORS',27,weight=700),text(885,1717,'+ LEXICAL INDEX',27,weight=700)]
write('rag-index-page.svg',s)

s=page('Questions to evidence — RAG retrieval','A question searches semantic and lexical indexes. Fusion and reranking select context for a language model, which generates an answer with source citations.','02')
s += [text(85,292,'FROM QUESTIONS',77,weight=700,spacing=-3),text(85,380,'TO EVIDENCE.',77,weight=700,spacing=-3),text(88,433,'Retrieve relevant context. Generate with source references.',28),section(85,504,'THE ANSWERING PIPELINE'),rect(265,548,870,125,INK,INK),text(308,600,'USER QUESTION',39,SILVER,700),text(308,644,'Query + selected document scope',26,SILVER),arrow('M700 676V718H370V765'),arrow('M700 718H1030V765')]
for x,title,detail,sub in [(85,'SEMANTIC SEARCH','Embed the question','Retrieve similar vectors'),(745,'LEXICAL SEARCH','Match query terms','Retrieve relevant passages')]:
 s += [rect(x,789,570,181,'none',INK,3),text(x+27,839,title,34,weight=700),text(x+27,893,detail,28),text(x+27,936,sub,26)]
s += [arrow('M370 975V1010H700V1047'),path('M1030 975V1010H700',RED,5)]
for y,num,title,detail in [(1073,'01','FUSE & RERANK','Combine results · order by relevance'),(1292,'02','BUILD CONTEXT','Selected passages + source references'),(1511,'03','GENERATE ANSWER','Language model + retrieved evidence')]:
 s+=stage(175,y,1050,num,title,detail)
 if y<1500:s += [arrow(f'M700 {y+151}V{y+198}')]
s += [arrow('M700 1661V1702'),rect(175,1727,1050,62,'none',RED,3),text(204,1769,'GROUNDED ANSWER',29,weight=700),text(823,1769,'CITATIONS [1] [2]',27,RED,700)]
write('rag-answer-page.svg',s)

# A matching flat cover texture for the existing hinged hardcover.
s=[f'<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1920" viewBox="0 0 1400 1920" role="img"><title>DocuMind — The RAG Atlas</title><desc>A charcoal book cover with silver document, vector index and evidence flow diagrams.</desc>',rect(0,0,1400,1920,INK,'none'),rect(45,45,1310,1830,'none',SILVER,2),rect(73,73,1254,1774,'none','#555',1),rect(90,90,7,1740,RED,'none'),text(155,200,'DOCUMIND',48,SILVER,700,3),text(476,200,'AI',48,RED,700),text(155,355,'THE',68,SILVER,400,8),text(140,532,'RAG',205,SILVER,700,-8),text(150,665,'ATLAS',118,SILVER,400,8),path('M155 731H1245',SILVER,2),text(155,800,'RETRIEVAL-AUGMENTED',34,SILVER,400,3),text(155,849,'GENERATION',34,SILVER,400,3)]
# Document → index → model → cited answer emblem, a circuit rather than mechanics.
for x,y,label,sub in [(155,1000,'SOURCE','documents'),(825,1000,'INDEX','embeddings'),(155,1320,'CONTEXT','retrieval'),(825,1320,'ANSWER','citations')]:
 s += [rect(x,y,420,180,'none',SILVER,3),text(x+30,y+76,label,43,SILVER,700),text(x+30,y+128,sub,28,SILVER)]
s += [path('M575 1090H825M1035 1180V1250H365V1320M575 1410H825',RED,7)]
for x,y in [(700,1090),(700,1250),(700,1410)]:s += [rect(x-10,y-10,20,20,RED,'none')]
s += [path('M155 1610H1245',SILVER,2),text(155,1680,'FROM SOURCE TO UNDERSTANDING.',28,SILVER,400,2),text(155,1780,'THE BOOK OF INTELLIGENCE',25,SILVER,700,2),text(1120,1780,'VOL. 01',25,SILVER)]
write('rag-cover.svg',s)
print('Created three self-contained SVG textures in',OUT)
