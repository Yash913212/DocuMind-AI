import { navigateWorkspace } from "../utils/workspaceRoutes";
import { readOptionalStorage, writeOptionalStorage } from "../utils/optionalStorage";
import { useEffect, useState, lazy, Suspense } from 'react';
import { FileSearch, Database, ScanLine, MessageSquare, ArrowUpRight, RefreshCw, Workflow } from 'lucide-react';
import { API_BASE } from '../config';
import { useUI } from '../context/UIContext';
import { WorkspaceEntrance } from '../components/WorkspaceEntrance';
const RAGSimulator = lazy(()=>import('../components/InteractiveRAGSimulator').then(m=>({default:m.InteractiveRAGSimulator})));
const NLPLab = lazy(()=>import('../components/InteractiveNLPLab').then(m=>({default:m.InteractiveNLPLab})));
const steps = [
  { title:'Extract', icon:FileSearch, label:'DOCUMENT → CONTENT', text:'Supported documents are parsed into text and structured content. Tables and visual processing depend on the file and enabled backend capabilities.' },
  { title:'Index', icon:Database, label:'CONTENT → VECTORS', text:'Text chunks are embedded and stored in the configured vector database. Private mode uses local storage. The original source metadata travels with each chunk.' },
  { title:'Retrieve', icon:ScanLine, label:'QUESTION → CONTEXT', text:'The question selects relevant document context. Retrieval filters and available reranking determine which passages are supplied to the language model.' },
  { title:'Generate', icon:MessageSquare, label:'CONTEXT → ANSWER', text:'The model generates an answer using retrieved context. Tokens stream into the conversation with source references. This process does not retrain model weights.' },
];
export function Architecture() {
  const { privacyMode } = useUI();
  const [data,setData]=useState(null),[error,setError]=useState(''),[retry,setRetry]=useState(0),[selected,setSelected]=useState(0),[lab,setLab]=useState(()=>readOptionalStorage("sessionStorage", "documind-open-lab"));
  useEffect(()=>{const controller=new AbortController();const fetchArchitecture=async()=>{setError('');setData(null);try{const response=await fetch(`${API_BASE}/system/architecture`,{signal:controller.signal});if(!response.ok)throw new Error('Configuration unavailable');setData(await response.json());}catch(e){if(e.name!=='AbortError')setError('Connect the backend to read the active system configuration.');}};void fetchArchitecture();return()=>controller.abort();},[privacyMode,retry]);
  useEffect(()=>{ const open=event=>setLab(event.detail); writeOptionalStorage('sessionStorage', 'documind-open-lab', null); window.addEventListener('documind-open-lab',open); return()=>window.removeEventListener('documind-open-lab',open); },[]);
  useEffect(()=>{ if(!lab)return; const frame=requestAnimationFrame(()=>document.querySelector('.architecture-lab')?.scrollIntoView({block:'start'}));return()=>cancelAnimationFrame(frame); },[lab]);
  const openChat = query => { if(typeof query === 'string' && query.trim()) writeOptionalStorage('sessionStorage', 'documind-pending-question',JSON.stringify({question:query,document:'ALL',privacyMode}));navigateWorkspace("chat"); };
  const keys=['vector_backend','configured_backend','embedding_model','privacy_mode','private_storage'];
  const selectedStep=steps[selected], Icon=selectedStep.icon;
  return <section className="architecture-workspace workspace-scroll">
    <WorkspaceEntrance number="07" eyebrow="Inside the system" title={<>An answer, <span className="heading-silver">explained.</span></>} description="Trace the path from your document to its answer. Select a stage to explore how it works." />
    <div className="architecture-pipeline" role="group" aria-label="Explore the retrieval pipeline">{steps.map(({title,icon:StepIcon},i)=><button key={title} aria-pressed={selected===i} onClick={()=>setSelected(i)}><span>0{i+1}</span><StepIcon size={24}/><strong>{title}</strong><ArrowUpRight size={15}/></button>)}</div>
    <section className="pipeline-detail signal-panel" key={selected}><Icon size={46} strokeWidth={1}/><div><span className="instrument-label">{selectedStep.label}</span><h2>{selectedStep.title} the knowledge.</h2><p>{selectedStep.text}</p></div><span className="pipeline-stage-number">0{selected+1}</span></section>
    <div className="section-heading"><div><span className="instrument-label">REPORTED BY YOUR BACKEND</span><h2>Active configuration</h2></div><button className="studio-button" onClick={()=>setRetry(v=>v+1)}><RefreshCw size={14}/>Refresh</button></div>
    {error?<div className="workspace-recovery" role="alert"><Workflow size={27}/><div><h3>Configuration is out of reach.</h3><p>{error} You can still explore the pipeline above.</p></div><button className="studio-button" onClick={()=>setRetry(v=>v+1)}>Try again</button></div>:!data?<p className="workspace-loading-line" role="status">Reading the system configuration…</p>:<dl className="architecture-config">{keys.filter(key=>data[key]!==undefined).map(key=><div key={key}><dt>{key.replaceAll('_',' ')}</dt><dd>{typeof data[key]==='object'?JSON.stringify(data[key]):String(data[key])}</dd></div>)}</dl>}
    <div className="section-heading"><h2>Explore the mechanics</h2><span className="section-counter">INTERACTIVE DEMONSTRATIONS</span></div><div className="architecture-lab-actions"><button className="studio-button" aria-expanded={lab==='rag'} onClick={()=>setLab(lab==='rag'?null:'rag')}>RAG simulator <ArrowUpRight size={15}/></button><button className="studio-button" aria-expanded={lab==='nlp'} onClick={()=>setLab(lab==='nlp'?null:'nlp')}>Language processing lab <ArrowUpRight size={15}/></button></div>
    {lab&&<div className="architecture-lab"><Suspense fallback={<p>Opening demonstration…</p>}>{lab==='rag'?<RAGSimulator onLaunchChat={openChat}/>:<NLPLab onLaunchChat={openChat}/>}</Suspense></div>}
  </section>;
}
