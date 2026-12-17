import { AnswerChecks } from "../components/AnswerChecks";
import { TemporaryChat } from "../components/TemporaryChat";
import { chatStream, PrivacyRefusal } from "../utils/chatStream";
import { navigateWorkspace } from "../utils/workspaceRoutes";
import { OcrLanguageSelect } from "../components/OcrLanguageSelect";
import { readOptionalStorage, writeOptionalStorage } from "../utils/optionalStorage";
import { useWorkspaceMotion } from "../context/WorkspaceMotionContext";
import { readEventStream } from "../utils/readEventStream";
import { useCallback, useState, useRef, useEffect, useMemo, useLayoutEffect } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowUp,
  ArrowUpLeft,
  BookOpen,
  FileSearch,
  ListChecks,
  Table2,
  X,
  Compass,
  Plus,
  Paperclip,
  UploadCloud,
  Copy,
  Sparkles,
  Lock,
  Globe,
  Clock,
  SlidersHorizontal,
} from "lucide-react";
import { useUI } from "../context/UIContext";
import ReactMarkdown from "react-markdown";
import { copyText } from "../utils/clipboard";
import remarkGfm from "remark-gfm";
import toast from "react-hot-toast";
import { API_BASE } from "../config";
import { IndexingProgress } from "../components/IndexingProgress";
import { LocalDictation } from "../components/LocalDictation";
import { printReport, evidenceLabel } from "../utils/reviewEvidence";
import {
  getStoredSessions,
  getActiveSessionId,
  setActiveSessionId,
  saveSession,
  draftSession,
  createNewSession,
  deleteSession,
  updateSessionTitle,
  clearAllSessions,
  findOrCreateDocumentSession,
} from "../utils/chatSessionStore";
import { ConversationHistoryDrawer } from "../components/ConversationHistoryDrawer";
import { DocuMindLogo } from "../components/DocuMindLogo";
import { ConversationSummaryModal } from "../components/ConversationSummaryModal";
import { StudioDialog } from "../components/StudioDialog";
import "../styles/document-chat.css";
import { getSourcePresentation } from "../utils/sourcePresentation";

function CitationChip({ id, sourceData, onClick }) {
  const presentation = getSourcePresentation(sourceData);
  const getIcon = (type) => {
    switch (type) {
      case "table": return "📊";
      case "figure": return "🖼️";
      case "visual_page": return "👁️";
      case "diagram": return "📐";
      default: return "📄";
    }
  };
  
  return (
    <motion.button
      layoutId={`citation-${id}-${sourceData?.id || id}`}
      whileHover={{ scale: 1.08, y: -1 }}
      whileTap={{ scale: 0.94 }}
      transition={{ duration: 0.16 }}
      onClick={() => onClick(sourceData)}
      className={`inline-flex h-6 items-center gap-1.5 justify-center rounded-lg border px-2 text-[10px] font-data-mono font-semibold align-middle shadow-sm transition-colors cursor-pointer ${
        presentation.kind === "document"
          ? "border-brass/40 bg-brass/15 text-brass hover:bg-brass hover:text-white"
          : "border-fog/20 bg-ink/50 text-fog hover:text-parchment"
      }`}
      title={`${sourceData?.document || "Source"} · ${presentation.locationLabel}`}
      aria-label={presentation.actionLabel}
    >
      <span>{getIcon(sourceData?.chunk_type)}</span>
      [{id}]
      <span className="max-w-24 truncate">{presentation.locationLabel}</span>
    </motion.button>
  );
}

function EvidenceSources({ sources, onClick }) {
  const pageSourceCount = sources.filter((source) => getSourcePresentation(source).canPreviewPage).length;

  return (
    <div className="mt-4 border-t border-fog/10 pt-4">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="text-[10px] font-ui-label uppercase tracking-wider text-fog">Evidence</span>
        <span className="rounded-full border border-fog/15 bg-ink/40 px-2 py-0.5 text-[10px] font-data-mono text-silver-text">
          {sources.length} {sources.length === 1 ? "source" : "sources"}
        </span>
        {pageSourceCount > 0 && (
          <span className="text-[10px] font-data-mono text-fog">
            {pageSourceCount} page preview{pageSourceCount === 1 ? "" : "s"} available
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {sources.map((source, index) => (
          <CitationChip key={`${source.id || source.document}-${index}`} id={index + 1} sourceData={source} onClick={onClick} />
        ))}
      </div>
    </div>
  );
}

function CompassSpinner({ isSpinning }) {
  const { paused } = useWorkspaceMotion();
  const reduced = useReducedMotion();
  const spinning = isSpinning && !paused && !reduced;
  return (
    <motion.div
      animate={{ rotate: spinning ? 360 : 0 }}
      transition={{
        repeat: spinning ? Infinity : 0,
        duration: 2,
        ease: "linear",
      }}
      className="text-fog"
    >
      <Compass size={20} />
    </motion.div>
  );
}

export function Chat() {
  const { openInspector, beginActivity, updateActivity, privacyMode, setPrivacyMode, isModeLoading, modeError, appHealth, documentsError, documents: allDocuments, refreshDocuments, ocrLanguages } = useUI();
  const reducedPreference = useReducedMotion();
  const { paused } = useWorkspaceMotion();
  const reduceMotion = reducedPreference || paused;
  const scrollContainerRef = useRef(null);
  const transcriptContentRef = useRef(null);
  const followLatest = useRef(true);
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);
  const dragCounter = useRef(0);
  const requestRef = useRef(null);
  const resumeRef = useRef(null);
  useEffect(() => () => resumeRef.current?.abort(), [privacyMode]);
  useEffect(() => () => requestRef.current?.abort(), [privacyMode]);
  const prevPrivacyModeRef = useRef(privacyMode);

  // Multi-session state management initialized lazily without cascading re-renders
  const [sessions, setSessions] = useState(() => getStoredSessions());
  const visibleSessions = useMemo(() => sessions.filter(s => (s.privacyMode || "normal") === privacyMode), [sessions, privacyMode]);
  const [initialActive] = useState(() => {
    const stored = getStoredSessions().filter(s => (s.privacyMode || "normal") === privacyMode);
    const activeId = getActiveSessionId();
    return stored.find((s) => s.id === activeId) || stored[0] || null;
  });

  const [currentSessionId, setCurrentSessionId] = useState(() => initialActive?.id || null);
  const [messages, setMessages] = useState(() => initialActive?.messages || []);
  const [activeDocument, setActiveDocument] = useState(() => initialActive?.document || "ALL");
  const [technicalMode, setTechnicalMode] = useState(() => initialActive?.technicalMode !== undefined ? initialActive.technicalMode : true);

  const [input, setInput] = useState("");
  const [webSearch, setWebSearch] = useState(false);
  const [isComposerFocused, setIsComposerFocused] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [temporary, setTemporary] = useState(null);
  const closeTemporary = useCallback(() => setTemporary(false), []);
  const [refusal, setRefusal] = useState("");
  const [toolsOpen, setToolsOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isSummaryModalOpen, setIsSummaryModalOpen] = useState(false);

  const sourceName = activeDocument === "ALL" ? "my documents" : activeDocument;
  const starterCards = [
    { icon: FileSearch, title: "Find a specification", prompt: `Find the key specifications in ${sourceName} and cite the relevant passages.` },
    { icon: Table2, title: "Read a table", prompt: `Which values in the tables in ${sourceName} are important, and what do their units mean?` },
    { icon: ListChecks, title: "Explain a procedure", prompt: `Walk me through a procedure in ${sourceName}, citing the source for each step.` },
    { icon: BookOpen, title: "Summarize a source", prompt: `Summarize the main points in ${sourceName} and show where each comes from.` },
  ];

  const hasMessages = messages.length > 0;
  useLayoutEffect(() => {
    if (!hasMessages) return;
    const viewport = scrollContainerRef.current;
    const content = transcriptContentRef.current;
    followLatest.current = true;
    let lastTop = viewport.scrollTop;
    const followContent = () => {
      if (followLatest.current) {
        viewport.scrollTo({ top: viewport.scrollHeight, behavior: "instant" });
        lastTop = viewport.scrollTop;
      }
    };
    const onScroll = () => {
      const top = viewport.scrollTop;
      // A scroll we triggered can arrive after the next chunk has already grown the reply.
      if (top === lastTop) return;
      followLatest.current = viewport.scrollHeight - viewport.clientHeight - top <= 4;
      lastTop = top;
    };

    followContent();
    viewport.addEventListener("scroll", onScroll, { passive: true });
    const observer = new ResizeObserver(followContent);
    observer.observe(content);
    observer.observe(viewport);
    return () => {
      viewport.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, [currentSessionId, hasMessages]);

  // Sync sessions when updated from other tabs / components
  useEffect(() => {
    const handleSessionsChanged = (e) => {
      if (e.detail?.sessions) {
        setSessions(e.detail.sessions);
      }
    };

    window.addEventListener("documind_sessions_changed", handleSessionsChanged);
    return () => {
      window.removeEventListener("documind_sessions_changed", handleSessionsChanged);
    };
  }, []);

  const handleSelectSession = (sessionId) => {
    if (isLoading || isUploading) return toast.error("Wait for the current operation to finish.");
    // If currently has unsaved active messages, save them first
    if (currentSessionId && currentSessionId !== sessionId && messages.length > 0) {
      saveSession({
        id: currentSessionId,
        document: activeDocument,
        technicalMode,
        privacyMode,
        messages,
      });
    }

    const target = visibleSessions.find((s) => s.id === sessionId);
    if (!target) return;

    resumeRef.current?.abort();
    setRefusal("");
    setCurrentSessionId(target.id);
    setActiveSessionId(target.id);
    setMessages(target.messages || []);
    if (target.document) setActiveDocument(target.document);
    if (target.technicalMode !== undefined) setTechnicalMode(target.technicalMode);
    setInput("");
    setSuggestions([]);
    toast.success(`Loaded conversation: "${target.title}"`, { id: "session-loaded" });
  };

  const handleActiveDocumentChange = async (newDoc) => {
    if (isLoading || isUploading) return toast.error("Wait for the current operation to finish.");
    // 1. Save current active session state first
    if (currentSessionId && messages.length > 0) {
      saveSession({
        id: currentSessionId,
        document: activeDocument,
        technicalMode,
        privacyMode,
        messages,
      });
    }

    resumeRef.current?.abort();
    const resume = new AbortController();
    resumeRef.current = resume;
    setMessages([]);
    setSuggestions([]);
    setRefusal("");
    setActiveDocument(newDoc);

    // 2. Load or create document session
    const docSession = findOrCreateDocumentSession(newDoc, privacyMode);
    if (docSession) {
      setCurrentSessionId(docSession.id);
      setActiveSessionId(docSession.id);

      // If local session has no messages, attempt sync from server-side document store
      if (newDoc !== "ALL" && (!docSession.messages || docSession.messages.length === 0)) {
        try {
          const res = await fetch(`${API_BASE}/documents/${encodeURIComponent(newDoc)}/conversations`, { signal: resume.signal });
          if (res.ok) {
            const backendConvs = await res.json();
            if (resume.signal.aborted) return;
            if (Array.isArray(backendConvs) && backendConvs.length > 0) {
              const latest = backendConvs[0];
              if (latest.messages && latest.messages.length > 0) {
                docSession.messages = latest.messages;
                docSession.title = latest.title || docSession.title;
                docSession.backendSessionId = latest.id;
                saveSession(docSession);
              }
            }
          }
        } catch (e) {
          if (resume.signal.aborted) return;
          console.warn("Could not sync conversations for document", e);
        }
      }

      setMessages(docSession.messages || []);
      setSessions(getStoredSessions());
      if (docSession.messages && docSession.messages.length > 0) {
        const qCount = docSession.messages.filter((m) => m.role === "user").length;
        toast.success(`Resumed conversation for ${newDoc.replace(/\.[^/.]+$/, "")} (${qCount} question${qCount === 1 ? "" : "s"} asked)`, { id: "doc-session" });
      }
    }
  };

  useEffect(() => {
    const handleOpenDocumentChat = async (e) => {
      const { document: targetDoc, privacyMode: targetMode, sessionId } = e.detail || {};
      if (targetMode && targetMode !== privacyMode) {
        const result = await setPrivacyMode(targetMode);
        if (!result?.ok) return;
      }
      if (targetDoc) {
        resumeRef.current?.abort();
        setMessages([]);
        setCurrentSessionId(null);
        setActiveDocument(targetDoc);
        const stored = getStoredSessions();
        const found = stored.find((s) => (s.privacyMode || "normal") === (targetMode || privacyMode) && (s.id === sessionId || s.document === targetDoc));
        if (found) {
          setCurrentSessionId(found.id);
          setActiveSessionId(found.id);
          setMessages(found.messages || []);
          toast.success(`Loaded document conversation for ${targetDoc.replace(/\.[^/.]+$/, "")}`, { id: "doc-loaded" });
        }
      }
    };

    window.addEventListener("documind_open_document_chat", handleOpenDocumentChat);
    return () => {
      window.removeEventListener("documind_open_document_chat", handleOpenDocumentChat);
    };
  }, [privacyMode, setPrivacyMode]);

  const handleNewChat = (modeOverride = null, isModeSwitch = false) => {
    if (isLoading || isUploading) return toast.error("Wait for the current operation to finish.");
    resumeRef.current?.abort();
    setRefusal("");
    const currentMode = modeOverride || privacyMode;
    const isPrivate = currentMode === "private";

    // Save current session before creating a fresh one
    if (currentSessionId && messages.length > 0) {
      saveSession({
        id: currentSessionId,
        document: activeDocument,
        technicalMode,
        privacyMode: currentMode,
        messages,
      });
    } else if (messages.length === 0 && !isModeSwitch) {
      // Already on a fresh session - just focus input and inform user
      setInput("");
      setSuggestions([]);
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
        textareaRef.current.focus();
      }
      toast.success("Ready for a new conversation", { id: "new-chat" });
      return;
    }

    const fresh = createNewSession({
      title: isPrivate ? "Private Session (Local routing)" : "New Conversation",
      document: "ALL",
      technicalMode,
      privacyMode: currentMode,
    });

    setCurrentSessionId(fresh.id);
    setActiveSessionId(fresh.id);
    setMessages([]);
    setSuggestions(
      isPrivate
        ? [
            "How does local-first privacy work?",
            "How are private documents stored?",
            "Summarize private documents",
          ]
        : [
            "What are the key takeaways?",
            "Give an executive summary of the whole book",
            "What are the major milestones and breakthroughs?",
          ]
    );
    setInput("");
    setActiveDocument("ALL");
    setSessions(getStoredSessions());
    toast.success(isPrivate ? "New private conversation" : "New conversation", { id: "new-chat" });
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  // Always start a new chat when entering/leaving Private Mode
  useEffect(() => {
    if (prevPrivacyModeRef.current !== privacyMode) {
      prevPrivacyModeRef.current = privacyMode;
      setTemporary(false);
      setRefusal("");
      setToolsOpen(false);
      setWebSearch(false);
      const isPriv = privacyMode === "private";
      const fresh = createNewSession({
        title: isPriv ? "Private Session (Local routing)" : "New Conversation",
        document: "ALL",
        technicalMode,
        privacyMode,
      });
      setCurrentSessionId(fresh.id);
      setActiveSessionId(fresh.id);
      setMessages([]);
      setSuggestions(
        isPriv
          ? [
              "How does local-first privacy work?",
              "How are private documents stored?",
              "Summarize private documents",
            ]
          : [
              "What are the key takeaways?",
              "Give an executive summary of the whole book",
              "What are the major milestones and breakthroughs?",
            ]
      );
      setInput("");
      setActiveDocument("ALL");
      setSessions(getStoredSessions());
    }
  }, [privacyMode, technicalMode]);

  const handleDeleteSession = async (sessionId) => {
    if (isLoading || isUploading || isModeLoading) return toast.error("Finish the current operation before deleting history.");
    const session = sessions.find(item => item.id === sessionId && (item.privacyMode || "normal") === privacyMode);
    if (!session) return;
    try {
      for (const id of new Set([sessionId, session.backendSessionId].filter(Boolean))) {
        const response = await fetch(`${API_BASE}/conversations?privacy_mode=${privacyMode}&session_id=${encodeURIComponent(id)}`, { method: "DELETE" });
        if (!response.ok) throw new Error("Could not delete server history. Check the backend and try again.");
      }
    const updated = deleteSession(sessionId);
    setSessions(updated);

    if (currentSessionId === sessionId) {
      const next = updated.find(s => (s.privacyMode || "normal") === privacyMode);
      if (next) {
        setActiveSessionId(next.id);
        setCurrentSessionId(next.id);
        setMessages(next.messages || []);
        setActiveDocument(next.document || "ALL");
        setTechnicalMode(next.technicalMode ?? true);
      } else {
        const fresh = createNewSession({ document: activeDocument, technicalMode, privacyMode });
        setCurrentSessionId(fresh.id);
        setMessages([]);
        setSessions([fresh]);
      }
    }
    toast.success("Conversation deleted");
    } catch (error) { toast.error(error.message || "Could not delete the conversation."); }
  };

  const handleUpdateTitle = (sessionId, newTitle) => {
    updateSessionTitle(sessionId, newTitle);
    setSessions(getStoredSessions());
  };

  const handleClearAllSessions = async () => {
    if (isLoading || isUploading || isModeLoading) return toast.error("Finish the current operation before clearing history.");
    try {
    const response = await fetch(`${API_BASE}/conversations?privacy_mode=${privacyMode}`, { method: "DELETE" });
    if (!response.ok) throw new Error("Could not clear server history. Check the backend and try again.");
    const remaining = clearAllSessions(privacyMode);
    setSessions(remaining);
    if (remaining.length > 0) {
      setCurrentSessionId(getActiveSessionId());
      setActiveDocument("ALL");
      setMessages([]);
    }
    toast.success("History cleared for this workspace");
    } catch (error) { toast.error(error.message || "Could not clear history."); }
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    dragCounter.current += 1;
    if (dragCounter.current === 1) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    dragCounter.current -= 1;
    if (dragCounter.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    dragCounter.current = 0;
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFileUpload({ target: { files: [file] } });
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("file", file);

    requestRef.current?.abort();
    const controller = new AbortController(); requestRef.current = controller;
    const operation = beginActivity("upload", "Sending document…", { detail: file.name });
    setIsUploading(true);
    setUploadProgress({ phase: "uploading", percent: 0 });

    try {
      const response = await fetch(`${API_BASE}/upload?privacy_mode=${privacyMode}&ocr_languages=${encodeURIComponent(ocrLanguages)}`, {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });

      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).detail || "Upload failed");

      let completed = false;
      for await (const data of readEventStream(response.body)) {
        if (data.type === 'progress') {
          setUploadProgress({ phase: data.phase, percent: data.percent, detail: data.detail });
          updateActivity(operation, { phase: 'indexing', backendPhase: data.phase, percent: data.percent, label: data.phase, detail: data.detail || file.name });
        } else if (data.type === 'error') {
          throw new Error(data.message || 'Document indexing failed.');
        } else if (data.type === 'done') {
          completed = true;
          await refreshDocuments();
          setActiveDocument(data.filename || file.name);
          setMessages(prev => [...prev, { role: 'assistant', content: `**${data.filename || file.name}** is indexed. ${data.warning || 'Ask a question about this document.'}`, sources: [] }]);
          updateActivity(operation, { phase: 'done', label: 'Document indexed', detail: `${data.chunks_added} chunks stored` });
          window.dispatchEvent(new Event('documentUpdated'));
        }
      }
      if (!completed) throw new Error('The connection ended before indexing was confirmed.');
      setUploadProgress(null);
    } catch (err) {
      console.error(err);
      updateActivity(operation, { phase: "error", label: "Upload not confirmed", detail: err.message });
      toast.error(err.message || "Failed to upload file");
      setUploadProgress(null);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e, forcedInput = null, forcedDocument = null) => {
    if (e) e.preventDefault();
    const query = forcedInput || input;
    if (!query.trim() || isLoading) return;
    if (appHealth?.tone === "unavailable" || documentsError) {
      toast.error("Reconnect your document library before asking a question.");
      return;
    }
    resumeRef.current?.abort();
    const targetDocument = forcedDocument || activeDocument;
    if (forcedDocument) setActiveDocument(forcedDocument);
    requestRef.current?.abort();
    const controller = new AbortController(); requestRef.current = controller;
    setRefusal("");
    const operation = beginActivity("chat", "Requesting document context…", { detail: "Checking document access" });
    const started = performance.now();
    let sourceCount = 0, answerText = "", lastVisualUpdate = 0;

    const newMsg = { role: "user", content: query, timestamp: new Date().toISOString() };
    const conversationMessages = forcedDocument ? [] : messages;
    const history = conversationMessages.map((m) => ({ role: m.role, content: m.content }));

    const initialUpdated = [
      ...conversationMessages,
      newMsg,
      { role: "assistant", content: "", isStreaming: true, sources: [], timestamp: new Date().toISOString() },
    ];
    followLatest.current = true;
    setMessages(initialUpdated);
    setInput("");
    setIsComposerFocused(false);
    textareaRef.current?.blur();
    setIsLoading(true);
    setSuggestions([]);

    const pending = forcedDocument || !currentSessionId
      ? draftSession({ document: targetDocument, technicalMode, privacyMode })
      : null;
    const activeId = pending?.id || currentSessionId;

    // Keep a request-local transcript so React render retries and mode
    // switches cannot save messages from a different conversation.
    let reply = initialUpdated[initialUpdated.length - 1];
    const transcript = () => [...conversationMessages, newMsg, reply];
    const persist = () => saveSession({
      ...pending,
      id: activeId, document: targetDocument, technicalMode, privacyMode,
      messages: [...conversationMessages, newMsg, { ...reply, isStreaming: false }],
    });

    try {
      const response = await fetch(`${API_BASE}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ 
          query, 
          history,
          session_id: activeId,
          allow_web: privacyMode === "normal" && targetDocument === "ALL" && webSearch,
          document: targetDocument === "ALL" ? null : targetDocument,
          privacy_mode: privacyMode,
          technical_mode: technicalMode
        }),
      });

      for await (const data of chatStream(response)) {
        if (controller.signal.aborted) return;
        if (data.type === 'warning') toast(data.message);
        if (data.type === 'sources') {
          sourceCount = data.sources?.length || 0;
          updateActivity(operation, { phase: 'retrieved', sources: data.sources || [], label: sourceCount ? `${sourceCount} context sources retrieved` : 'No document sources returned' });
        } else if (data.type === 'content') {
          answerText += data.token || '';
          if (Date.now() - lastVisualUpdate > 100) {
            lastVisualUpdate = Date.now();
            updateActivity(operation, { phase: 'generating', label: 'The book is speaking', detail: 'Answer streaming in the conversation', answerPreview: answerText.slice(0, 160) });
          }
        } else if (data.type === 'end') {
          setSuggestions(data.suggestions || []);
          updateActivity(operation, { phase: 'done', label: 'Answer received', answerPreview: answerText.slice(0, 160), detail: sourceCount ? 'Review the cited evidence in the conversation.' : 'No document evidence was returned for this answer.' });
        }
        if (data.type === 'sources') reply = { ...reply, sources: data.sources || [] };
        if (data.type === 'content') reply = { ...reply, content: answerText };
        if (data.type === 'end') reply = { ...reply, evidence: data.evidence, isStreaming: false, seconds: ((performance.now() - started) / 1000).toFixed(1) };
        if (!controller.signal.aborted) setMessages(transcript());
      }
      if (!controller.signal.aborted) {
        const saved = persist();
        if (pending) {
          setCurrentSessionId(activeId);
          if (saved) setActiveSessionId(activeId);
        }
        if (!saved) toast.error("Browser history could not be saved. Check available storage.");
      }
    } catch (err) {
      const reason = controller.signal.aborted ? "Answer interrupted." : err.message || "Unable to connect to the backend.";
      updateActivity(operation, { phase: "error", label: "Answer interrupted", detail: reason });
      if (!controller.signal.aborted) {
        if (forcedDocument) setActiveDocument(activeDocument);
        setMessages(messages);
        if (err instanceof PrivacyRefusal) setRefusal(reason);
        else toast.error(reason);
      }
    } finally {
      if (requestRef.current === controller) {
        setIsLoading(false);
        if (!controller.signal.aborted) {
          setSessions(getStoredSessions());
        }
      }
    }
  };

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
    const raw = readOptionalStorage('sessionStorage', 'documind-pending-question');
    if (!raw) return;
    writeOptionalStorage('sessionStorage', 'documind-pending-question', null);
    try {
      const pending = JSON.parse(raw);
      if (pending.privacyMode !== privacyMode) { toast.error('The document policy changed. Generate the question again in this workspace.'); return; }
      void handleSubmit(null, pending.question, pending.document);
    } catch { toast.error('Could not open the generated question.'); }
    });
    return () => cancelAnimationFrame(frame);
  // Consume this navigation handoff once, rather than on every streamed token.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCitationClick = (source, answer) => {
    if (!source) return;
    beginActivity("source", "Source selected", { phase: "selected", detail: source.document, sources: [source] });
    openInspector({ source, answer });
  };

  const isComposerMinimized =
    messages.length > 0 && (isLoading || isUploading || (!isComposerFocused && !input.trim()));

  const composer = (
    <form
      className="question-paper"
      onSubmit={handleSubmit}
      onClick={() => {
        if (isComposerMinimized && !isLoading && !isUploading) {
          setIsComposerFocused(true);
          requestAnimationFrame(() => textareaRef.current?.focus());
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget) && !input.trim()) {
          setIsComposerFocused(false);
        }
      }}
    >
      <label htmlFor="document-question">{messages.length ? "Follow-up question" : "Your question"}</label>
      <textarea id="document-question" ref={textareaRef} aria-label="Ask a question about your documents"
        rows={isComposerMinimized ? 1 : 2} value={input} disabled={isLoading || isUploading}
        placeholder={
          isLoading
            ? "Generating answer…"
            : activeDocument === "ALL"
            ? "What would you like to find out?"
            : `Ask about ${activeDocument}…`
        }
        onFocus={() => {
          if (!isLoading && !isUploading) setIsComposerFocused(true);
        }}
        onChange={event => setInput(event.target.value)}
        onKeyDown={event => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (input.trim() && !isLoading && !isUploading) handleSubmit(event);
          }
        }} />
      {privacyMode === "private" && appHealth?.ollamaOnline === false && !isComposerMinimized && <p role="status" className="text-sm">Start Ollama on the computer running DocuMind to get private answers.</p>}
      {!isComposerMinimized && <OcrLanguageSelect compact disabled={isLoading || isUploading} />}
      <div className="question-actions">
        <button className="desk-attach" type="button" aria-label="Attach a document to this conversation"
          disabled={isLoading || isUploading} onClick={(event) => {
            event.stopPropagation();
            fileInputRef.current?.click();
          }}><Paperclip size={16} /><span className="desk-action-label">Attach file</span></button>
        <span className="desk-shortcut">Shift + Enter for a new line</span>
        {!isLoading && !isUploading && <LocalDictation key={privacyMode} onText={text => {
          setInput(previous => [previous, text].filter(Boolean).join(" "));
          textareaRef.current?.focus();
        }} />}
        {isLoading && <CompassSpinner isSpinning />}
        <button className="desk-send" type="submit" aria-label="Send question" disabled={!input.trim() || isLoading || isUploading}><span className="desk-action-label">Send</span> <ArrowUp size={16} /></button>
      </div>
    </form>
  );

  return (
    <div 
      className="chat-workspace h-full flex flex-col py-3 sm:py-6 px-3 sm:px-6 relative w-full overflow-x-hidden"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <div className="chat-ambient pointer-events-none absolute inset-0" aria-hidden="true" />

      <header className="desk-toolbar">
        <a href="/" className="desk-logo" aria-label="DocuMind AI main website"><DocuMindLogo size={32} /></a>
        <label className="desk-source"><span>Search within</span>
          <select aria-label="Document grounding source" value={activeDocument} onChange={event => handleActiveDocumentChange(event.target.value)}>
            <option value="ALL">{privacyMode === "private" ? "All private documents" : "All indexed documents"}</option>
            {allDocuments.map(doc => <option key={doc.name} value={doc.name}>{doc.name}</option>)}
          </select>
        </label>
        <div className="desk-tools">
          <button type="button" aria-haspopup="dialog" onClick={() => setToolsOpen(true)}><SlidersHorizontal size={16} />Chat tools</button>
          <button type="button" onClick={() => handleNewChat()}><Plus size={16} />New chat</button>
        </div>
      </header>
      {refusal && <div className="refusal-notice" role="alert">{refusal}
        <button type="button" className="studio-button" disabled={isModeLoading} onClick={() => setPrivacyMode("private")}>Switch to Private</button>
        <button type="button" aria-label="Dismiss privacy message" onClick={() => setRefusal("")}><X size={16} /></button>
      </div>}
      {temporary === privacyMode && <TemporaryChat mode={privacyMode} documentName={activeDocument} technicalMode={technicalMode} onClose={closeTemporary} />}
      <StudioDialog open={toolsOpen} onClose={() => setToolsOpen(false)} labelledBy="desk-tools-title" className="desk-tools-dialog">
        <header><h2 id="desk-tools-title">Chat tools</h2><button aria-label="Close chat tools" onClick={() => setToolsOpen(false)}><X size={18} /></button></header>
        <button type="button" disabled={isModeLoading} onClick={() => setPrivacyMode(privacyMode === "private" ? "normal" : "private")}>
          {privacyMode === "private" ? <Lock size={17} /> : <Globe size={17} />}Privacy mode <strong>{isModeLoading ? "Switching…" : privacyMode === "private" ? "Private" : "Normal"}</strong>
        </button>
        <p className="px-2 pb-2 text-sm">This setting changes the document collection and AI routing for the whole server.</p>
        {modeError && <p role="alert" className="px-2 pb-2 text-sm">{modeError}</p>}
        <button type="button" role="switch" aria-label="Technical mode" aria-checked={technicalMode} onClick={() => setTechnicalMode(!technicalMode)}>
          <ListChecks size={17} />Technical mode <strong>{technicalMode ? "On" : "Off"}</strong>
        </button>
        {privacyMode === "normal" && activeDocument === "ALL" && <>
          <button type="button" role="switch" aria-checked={webSearch} onClick={() => setWebSearch(!webSearch)}>Include web search <strong>{webSearch ? "On" : "Off"}</strong></button>
          <p className="px-2 pb-2 text-sm">When enabled, all-library questions may be sent to a search provider.</p>
        </>}
        <button disabled={isLoading || isUploading || isModeLoading} onClick={() => { setToolsOpen(false); setTemporary(privacyMode); }}><Clock size={17} />Temporary chat</button>
        <p className="px-2 pb-2 text-sm">No saved conversation. Clear on close or after 15 minutes idle.</p>
        <button onClick={() => { setToolsOpen(false); setIsHistoryOpen(true); }}><Clock size={17} />Conversation history</button>
        <button onClick={() => { setToolsOpen(false); setIsSummaryModalOpen(true); }}><Sparkles size={17} />Summarize conversations</button>
      </StudioDialog>

      {isDragging && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-ink/90 backdrop-blur-md border-2 border-dashed border-brass rounded-2xl m-4 pointer-events-none">
          <div className="text-brass flex flex-col items-center gap-4">
            <UploadCloud size={64} className="animate-bounce" />
            <h2 className="font-hero text-2xl">Drop document to upload</h2>
            <p className="font-ui-label text-sm text-fog">Supports PDF, MD, TXT, CSV, JPG, PNG</p>
          </div>
        </div>
      )}

      <div 
        ref={scrollContainerRef}
        role="region" aria-label="Conversation" tabIndex={hasMessages ? 0 : undefined}
        className="chat-transcript flex-1 min-h-0 overflow-y-auto pt-2 mx-auto w-full"
      >
        <div ref={transcriptContentRef} className="space-y-6">
        {messages.length === 0 ? (
          <section className="question-desk" aria-labelledby="question-desk-title">
            <div className="desk-cover">
              <div className="desk-cover-copy">
                <h1 id="question-desk-title">Ask your <em>documents.</em></h1>
                <p>Explore a specification, unpack a table, or trace an answer back to its source.</p>
              </div>
              <div className="desk-folios" aria-hidden="true">
                <img src="/assets/book/rag-index-page.svg" alt="" />
                <img src="/assets/book/rag-answer-page.svg" alt="" />
              </div>
            </div>
            {composer}
            <section className="desk-prompts" aria-label="Suggested questions">
              <h2>Start with a question</h2>
              <div>{starterCards.map(({ icon: Icon, title, prompt }) =>
                <button type="button" key={title} disabled={isUploading} onClick={() => { setInput(prompt); textareaRef.current?.focus(); }}>
                  <Icon size={18} strokeWidth={1.5} /><span>{title}</span><ArrowUpLeft size={14} />
                </button>
              )}</div>
            </section>
            <div className="desk-library-note"><BookOpen size={16} />
              <span>{documentsError ? "Your source library is unavailable." : allDocuments.length ? `${allDocuments.length} indexed ${allDocuments.length === 1 ? "document" : "documents"} in this collection.` : "Attach a document to get answers with citations."}</span>
              <button onClick={() => navigateWorkspace("library")}>Open library</button>
            </div>
          </section>
        ) : (
          messages.map((m, i) => (
            <motion.div
              key={i}
              initial={
                reduceMotion
                  ? false
                  : m.role === "user"
                  ? { opacity: 0, x: 8, y: 6 }
                  : { opacity: 0, y: 6 }
              }
              animate={reduceMotion ? {} : { opacity: 1, x: 0, y: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`min-w-0 max-w-[90%] sm:max-w-[85%] font-body group ${
                  m.role === "user"
                    ? "user-msg-bubble text-white rounded-2xl rounded-tr-sm p-4 w-auto"
                    : "glass-card text-parchment p-5 rounded-2xl rounded-tl-sm border border-fog/15 shadow-md w-full"
                }`}
              >
                {m.role === "assistant" && (
                  <div className="flex items-center justify-between mb-3 pb-2 border-b border-fog/10">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-lg bg-brass/20 border border-brass/30 flex items-center justify-center text-brass">
                        <Compass size={14} />
                      </div>
                      <span className="text-brass font-ui font-medium text-xs tracking-wide">
                        DocuMind
                      </span>
                    </div>

                    {!m.isStreaming && m.content && (
                      <button
                        onClick={async () => {
                          try {
                            await copyText(m.content);
                            toast.success("Answer copied to clipboard");
                          } catch (error) {
                            toast.error(error.message);
                          }
                        }}
                        className="opacity-80 hover:opacity-100 focus-visible:opacity-100 flex items-center gap-1 px-2 py-1 rounded-md bg-ink/50 hover:bg-brass/20 text-fog hover:text-brass text-xs font-ui-label transition-all"
                        title="Copy answer"
                      >
                        <Copy size={13} />
                        <span>Copy</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="markdown-body">
                  <ReactMarkdown disallowedElements={["img"]}
                    remarkPlugins={[remarkGfm]}
                    components={{
                      table: ({ node: _node, ...props }) => (
                        <div className="overflow-x-auto my-4">
                          <table
                            className="w-full text-left border-collapse"
                            {...props}
                          />
                        </div>
                      ),
                      th: ({ node: _node, ...props }) => (
                        <th
                          className="border-b border-fog/30 p-2 font-ui-label text-brass bg-indigo/20"
                          {...props}
                        />
                      ),
                      td: ({ node: _node, ...props }) => (
                        <td className="border-b border-fog/10 p-2" {...props} />
                      ),
                      a: ({ node: _node, ...props }) => (
                        <a
                          className="text-brass underline decoration-brass/30 underline-offset-2 hover:decoration-brass"
                          {...props}
                        />
                      ),
                      p: ({ node: _node, ...props }) => (
                        <p
                          className="mb-4 last:mb-0 leading-relaxed"
                          {...props}
                        />
                      ),
                      ul: ({ node: _node, ...props }) => (
                        <ul
                          className="list-disc pl-6 mb-4 space-y-1"
                          {...props}
                        />
                      ),
                      ol: ({ node: _node, ...props }) => (
                        <ol
                          className="list-decimal pl-6 mb-4 space-y-1"
                          {...props}
                        />
                      ),
                      h1: ({ node: _node, ...props }) => (
                        <h1
                          className="text-2xl font-hero text-brass mb-4 mt-6"
                          {...props}
                        />
                      ),
                      h2: ({ node: _node, ...props }) => (
                        <h2
                          className="text-xl font-hero text-brass mb-3 mt-5"
                          {...props}
                        />
                      ),
                      h3: ({ node: _node, ...props }) => (
                        <h3
                          className="text-lg font-hero text-parchment mb-2 mt-4"
                          {...props}
                        />
                      ),
                      code: ({ node: _node, inline, ...props }) =>
                        inline ? (
                          <code
                            className="bg-ink/50 text-fog px-1.5 py-0.5 rounded text-sm font-data-mono"
                            {...props}
                          />
                        ) : (
                          <pre className="bg-ink/50 p-4 rounded-lg overflow-x-auto text-sm font-data-mono text-fog my-4 border border-fog/20">
                            <code {...props} />
                          </pre>
                        ),
                    }}
                  >
                    {m.content}
                  </ReactMarkdown>
                </div>

                {m.role === "assistant" &&
                  m.sources &&
                  m.sources.length > 0 &&
                  !m.isStreaming && (
                    <><AnswerChecks evidence={m.evidence} />
                    <EvidenceSources sources={m.sources} onClick={source => handleCitationClick(source, m.content)} /></>
                  )}

                {m.role === "assistant" && !m.isStreaming && m.content && (
                  <div className="answer-receipt">
                    {m.seconds && <span>{evidenceLabel(m)} · {m.seconds} s</span>}
                    <button type="button" onClick={() => printReport("DocuMind AI", [
                      messages[i - 1]?.role === "user" ? messages[i - 1].content : "", m.content,
                      ...(m.sources || []).map((s, j) => `[${j + 1}] ${s.document} · ${getSourcePresentation(s).locationLabel}\n${s.text || ""}`)
                    ].filter(Boolean).join("\n\n"))}>Print / Save PDF</button>
                  </div>
                )}

                {m.isStreaming && (
                  <span className="response-streaming" aria-label="Answer streaming"><i/><i/><i/></span>
                )}
              </div>
            </motion.div>
          ))
        )}

        {isUploading && uploadProgress && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-ink/80 backdrop-blur-md rounded-xl m-4 border border-brass/10"
          >
            <div className="ingestion-scan" aria-hidden="true"><UploadCloud size={46} strokeWidth={1}/><span /></div>
            <IndexingProgress progress={uploadProgress} />
          </motion.div>
        )}

        {messages.length > 0 && suggestions.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-wrap gap-2 mt-4"
          >
            {suggestions.map((sug, i) => (
              <button
                key={i}
                onClick={() => handleSubmit(null, sug)}
                className="px-3 py-1.5 rounded-full border border-brass/30 text-brass text-sm font-ui-label hover:bg-brass/10 transition-colors"
              >
                {sug}
              </button>
            ))}
          </motion.div>
        )}
        <div className="h-6" />
        </div>
      </div>

      {messages.length > 0 && (
        <div className={`desk-dock${isComposerMinimized ? " is-minimized" : ""}`}>
          {composer}
        </div>
      )}
      <input type="file" ref={fileInputRef} onChange={handleFileUpload}
        accept=".pdf,.docx,.xlsx,.pptx,.md,.txt,.csv,.jpg,.jpeg,.png,.webp" className="hidden" />

      {/* Past Conversations Drawer */}
      <ConversationHistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        sessions={visibleSessions.filter(session => session.messages?.length)}
        activeSessionId={currentSessionId}
        onSelectSession={handleSelectSession}
        onNewChat={handleNewChat}
        onDeleteSession={handleDeleteSession}
        onUpdateTitle={handleUpdateTitle}
        onClearAll={handleClearAllSessions}
        onOpenSummary={() => {
          setIsHistoryOpen(false);
          setIsSummaryModalOpen(true);
        }}
      />

      {/* Multi-Session Intelligence Synthesis Modal */}
      <ConversationSummaryModal
        key={privacyMode}
        privacyMode={privacyMode}
        isOpen={isSummaryModalOpen}
        onClose={() => setIsSummaryModalOpen(false)}
        sessions={visibleSessions}
        onSelectSession={handleSelectSession}
      />
    </div>
  );
}
