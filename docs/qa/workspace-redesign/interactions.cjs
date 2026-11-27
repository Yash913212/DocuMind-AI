// Browser-only fixtures verify UI behavior; they do not represent live model results.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const base=process.env.PREVIEW_URL||'http://127.0.0.1:3101';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
 const errors=[],checks=[],requests=[];page.on('pageerror',e=>errors.push(e.message));
 const docs=[{name:'fixture-rev-a.pdf',pages:4,chunks:12},{name:'fixture-rev-b.pdf',pages:5,chunks:15}];
 const stream=(route,events)=>route.fulfill({contentType:'text/event-stream',body:events.map(e=>`data: ${JSON.stringify(e)}\n\n`).join('')});
 await page.route('http://localhost:8000/**',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname;
  const json=body=>route.fulfill({contentType:'application/json',body:JSON.stringify(body)});
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'*','Access-Control-Allow-Headers':'*'}});
  if(p==='/mode')return json({mode:'normal',policy:{external_search_allowed:true,cloud_inference_allowed:true,local_vector_store:false}});
  if(p==='/health')return json({status:'ok',rag_initialized:true,ollama_available:true});
  if(p==='/documents')return json(docs);
  if(p==='/quiz'){requests.push({type:'quiz',body:req.postDataJSON()});return json([{front:'What is the fixture pressure limit?',back:'12 bar.',source:'fixture-rev-b.pdf, page 2'}]);}
  if(p==='/chat'){requests.push({type:'chat',body:req.postDataJSON()});return stream(route,[{type:'sources',sources:[{document:'fixture-rev-b.pdf',page_number:2,content:'Fixture pressure limit: 12 bar.'}]},{type:'content',token:'The fixture pressure limit is **12 bar**.'},{type:'end',suggestions:[]}]);}
  if(p==='/compare'){requests.push({type:'compare',body:req.postDataJSON()});return json({doc_a:docs[0].name,doc_b:docs[1].name,aligned_sections:1,summary:'Fixture pressure changed.',changes:[{category:'value',severity:'critical',item:'Pressure limit',old_value:'10 bar',new_value:'12 bar',page_old:2,page_new:2,details:'Fixture revision change.'}]});}
  if(p==='/upload'){docs.push({name:'fixture-upload.md',pages:1,chunks:2});return stream(route,[{type:'progress',phase:'Indexing',percent:70},{type:'done',filename:'fixture-upload.md',chunks_added:2}]);}
  if(p==='/knowledge-graph')return json({nodes:[{id:'pump',label:'Fixture pump',type:'component',document:docs[0].name},{id:'pressure',label:'Fixture pressure',type:'specification',document:docs[1].name}],edges:[{source:'pump',target:'pressure',relation:'rated for'}]});
  if(p==='/map')return json({points:[],clusters:[]});
  if(p==='/system/architecture')return json({vector_backend:'chroma',configured_backend:'chroma',embedding_model:'fixture-embedding',privacy_mode:'normal',private_storage:'local'});
  return json([]);
 });
 const go=async view=>{await page.goto(base+'/workspace#'+view);await page.locator('.workspace-topbar').waitFor();};
 await go('home');await page.locator('.overview-metrics').getByText('27',{exact:true}).waitFor();checks.push('Overview displays actual fixture counts, not hardcoded metrics');
 await page.locator('#workspace-book-toggle').click();await page.locator('#intelligence-book').waitFor();await page.keyboard.press('Escape');assert.equal(await page.locator('#workspace-book-toggle').getAttribute('aria-expanded'),'false');assert.equal(await page.evaluate(()=>document.activeElement.id),'workspace-book-toggle');checks.push('Book opens on demand; Escape closes it and restores focus');
 await page.getByRole('button',{name:'Pause workspace animations',exact:true}).click();await page.reload();await page.getByRole('button',{name:'Enable workspace animations',exact:true}).waitFor();await page.getByRole('button',{name:'Enable workspace animations',exact:true}).click();checks.push('Motion pause persists after reload');
 await go('compare');await page.getByLabel('Target revision').selectOption(docs[0].name);assert.equal(await page.getByRole('button',{name:/Compare Revisions/i}).isDisabled(),true);await page.getByLabel('Target revision').selectOption(docs[1].name);await page.getByRole('button',{name:/Compare Revisions/i}).click();await page.getByText('Fixture pressure changed.',{exact:true}).waitFor();await page.getByText('12 bar',{exact:true}).waitFor();checks.push('Revision selectors prevent same-document comparison; changes render');
 await page.screenshot({path:path.join(__dirname,'after','compare-populated-fixture.png')});
 await go('study');await page.getByLabel('Study document').selectOption(docs[1].name);await page.getByLabel('Number of questions').selectOption('3');await page.getByRole('button',{name:'Generate Deck from Document'}).click();await page.getByRole('button',{name:'Flip question card'}).click();await page.getByRole('button',{name:'Ask this question with document evidence'}).click();await page.locator('.chat-transcript').getByText('The fixture pressure limit is',{exact:false}).waitFor();assert.deepEqual(requests.find(r=>r.type==='quiz').body,{document:docs[1].name,count:3,kind:'flashcards'});const chat=requests.filter(r=>r.type==='chat');assert.equal(chat.length,1);assert.equal(chat[0].body.document,docs[1].name);assert.deepEqual(chat[0].body.history,[]);checks.push('Question generation, card flip and single document-grounded chat handoff');
 await page.screenshot({path:path.join(__dirname,'after','chat-populated-fixture.png')});
 await page.locator('input[type=file]').first().setInputFiles({name:'fixture-upload.md',mimeType:'text/markdown',buffer:Buffer.from('Fixture upload')});await page.getByText('is indexed. Ask a question about this document.',{exact:false}).waitFor();checks.push('Upload completion updates collection and chat only after indexing receipt');
 await go('map');await page.getByRole('button',{name:/Fixture pump/}).click();await page.locator('.atlas-dossier').waitFor();await page.getByLabel('Search knowledge nodes').fill('no-match');await page.getByText('No entities in this view.').waitFor();checks.push('Knowledge map node selection and search');
 await go('architecture');await page.getByRole('button',{name:/03 Retrieve/}).click();await page.getByRole('heading',{name:'Retrieve the knowledge.'}).waitFor();await page.getByText('fixture-embedding',{exact:true}).waitFor();await page.getByRole('button',{name:'Language processing lab'}).click();await page.locator('.architecture-lab input').first().waitFor();checks.push('Interactive pipeline, backend configuration and language lab');
 await page.locator('.workspace-topbar').getByRole('button',{name:'Open command palette',exact:true}).click();await page.getByLabel('Search commands').fill('Architecture');await page.getByText('Explore System Architecture',{exact:true}).click();checks.push('Command palette navigation');
 await page.setViewportSize({width:390,height:844});await go('chat');await page.locator('.workspace-topbar').getByRole('button',{name:'Open command palette',exact:true}).waitFor({state:'visible'});const composer=await page.locator('.chat-composer').boundingBox();assert.ok(composer.y+composer.height<=781,JSON.stringify(composer));assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);checks.push('Mobile composer and command launcher remain reachable without horizontal overflow');
 await browser.close();const result={checks,errors,backendResponses:'Browser fixtures only; live backend/model unavailable'};fs.writeFileSync(path.join(__dirname,'interactions.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));assert.deepEqual(errors,[]);
})().catch(e=>{console.error(e);process.exit(1)});
