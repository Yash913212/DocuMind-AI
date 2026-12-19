import { workspaceRead } from "../utils/workspaceRead";
import { createContext, useCallback, useContext, useState, useEffect, useRef, useReducer } from "react";
import { API_BASE } from "../config";
import { audioHaptics } from "../utils/audioHaptics";
import { readAppHealth } from "../utils/appHealth";

import toast from "react-hot-toast";
import { activityReducer, idleActivity, requestPrivacyMode } from "../utils/intelligenceActivity";

const UIContext = createContext();

export function UIProvider({ children }) {
  const [activity, dispatchActivity] = useReducer(activityReducer, idleActivity);
  const activityRef = useRef(activity);
  useEffect(() => { activityRef.current = activity; }, [activity]);
  const sequence = useRef(0);
  const timing = useRef(null);
  const [timings, setTimings] = useState({});
  const beginActivity = useCallback((kind, label, detail = {}) => {
    const id = ++sequence.current;
    timing.current = { id, kind, start: performance.now() };
    dispatchActivity({ type: 'begin', id, payload: { kind, phase: 'pending', label, ...detail } });
    return id;
  }, []);
  const updateActivity = useCallback((id, payload) => {
    const pending = timing.current;
    if (pending?.id === id && ['done', 'error'].includes(payload.phase)) {
      timing.current = null;
      const seconds = (performance.now() - pending.start) / 1000;
      if (payload.phase === 'done') setTimings(previous => ({ ...previous, [pending.kind]: seconds }));
    }
    dispatchActivity({ type: 'update', id, payload });
  }, []);
  const [privacyPolicy, setPrivacyPolicy] = useState(null);
  const [modeError, setModeError] = useState(null);
  const modeLock = useRef(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorContent, setInspectorContent] = useState("");
  const [privacyMode, setPrivacyModeState] = useState("normal");
  const [ocrLanguages, setOcrLanguages] = useState("auto");
  const [isModeLoading, setIsModeLoading] = useState(false);
  const [modeTransition, setModeTransition] = useState(null);
  const transitionTimerRef = useRef(null);

  const [documents, setDocuments] = useState([]);
  const [isDocsLoading, setIsDocsLoading] = useState(true);
  const [documentsError, setDocumentsError] = useState(null);
  const documentRequestRef = useRef(null);
  useEffect(() => () => documentRequestRef.current?.abort(), []);
  const documentsModeRef = useRef(null);
  const [appHealth, setAppHealth] = useState(null);
  const [isHealthLoading, setIsHealthLoading] = useState(false);
  const [reconnect, setReconnect] = useState(0);
  const retryWorkspace = useCallback(() => setReconnect(value => value + 1), []);

  const healthRequest = useRef(0);
  const refreshAppHealth = useCallback(async () => {
    const id = ++healthRequest.current;
    setIsHealthLoading(true);
    const health = await readAppHealth(window.fetch.bind(window), API_BASE);
    if (id !== healthRequest.current) return health;
    setAppHealth(health);
    setIsHealthLoading(false);
    return health;
  }, []);

  const fetchDocuments = useCallback(async (targetMode = null) => {
    const mode = targetMode || documentsModeRef.current;
    if (!mode) return;
    documentRequestRef.current?.abort();
    const controller = new AbortController();
    documentRequestRef.current = controller;
    setIsDocsLoading(true);
    setDocumentsError(null);
    if (documentsModeRef.current !== mode) setDocuments([]);
    documentsModeRef.current = mode;
    try {
      const { response: res, data } = await workspaceRead(`${API_BASE}/documents?mode=${mode}`, controller.signal);
      if (!res.ok) throw new Error("Could not load the document library. Check the backend connection and try again.");
      if (!Array.isArray(data)) throw new Error("The document service returned an unexpected response.");
      if (!controller.signal.aborted) setDocuments(data);
    } catch (err) {
      if (!controller.signal.aborted) {
        setDocumentsError(err instanceof TypeError ? "The document service is unavailable. Connect the backend and try again." : err.message || "The document service is unavailable.");
        setDocuments([]);
      }
    } finally {
      if (!controller.signal.aborted) setIsDocsLoading(false);
    }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-privacy-mode", privacyMode);
  }, [privacyMode]);

  useEffect(() => {
    const frameId = requestAnimationFrame(() => {
      void refreshAppHealth();
    });
    return () => cancelAnimationFrame(frameId);
  }, [refreshAppHealth, reconnect]);

  useEffect(() => {
    if (appHealth?.tone === 'ready' && !documentsError) return;
    const warming = appHealth?.tone === 'pending' && !documentsError;
    const timer = window.setInterval(() => {
      if (document.hidden || modeLock.current) return;
      if (!warming) retryWorkspace();
      else if (!isHealthLoading) void refreshAppHealth();
    }, warming ? 1500 : 10000);
    window.addEventListener("online", retryWorkspace);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", retryWorkspace);
    };
  }, [appHealth?.tone, documentsError, retryWorkspace, refreshAppHealth, isHealthLoading]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const previousRequest = documentRequestRef.current;
    workspaceRead(`${API_BASE}/mode`, controller.signal, 8500)
      .then(({ response, data }) => {
        if (!active || modeLock.current || documentRequestRef.current !== previousRequest) return;
        if (!response.ok) throw new Error("Privacy status unavailable");
        if (data && ["normal", "private"].includes(data.mode)) {
          if (documentsModeRef.current && documentsModeRef.current !== data.mode) {
            setInspectorOpen(false);
            setInspectorContent("");
            dispatchActivity({ type: 'reset' });
            timing.current = null;
            setTimings({});
          }
          setPrivacyPolicy(data.policy || null);
          setPrivacyModeState(data.mode);
          fetchDocuments(data.mode);
        } else {
          throw new Error("Privacy mode could not be confirmed.");
        }
      })
      .catch((err) => {
        if (!active || err.name === "AbortError") return;
        console.warn("Failed to fetch privacy mode:", err);
        if (modeLock.current || documentRequestRef.current !== previousRequest) return;
        documentRequestRef.current?.abort();
        setDocuments([]);
        setIsDocsLoading(false);
        setDocumentsError("Cannot confirm workspace mode. Reconnect to load documents.");
      });

    const handleDocUpdate = () => fetchDocuments();
    window.addEventListener("documentUpdated", handleDocUpdate);
    return () => { active = false; controller.abort(); window.removeEventListener("documentUpdated", handleDocUpdate); };
  }, [fetchDocuments, reconnect]);

  const dismissModeTransition = () => {
    if (transitionTimerRef.current) {
      clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
    setModeTransition(null);
  };

  const setPrivacyMode = useCallback(async (mode) => {
    if (!["idle", "done", "error", "selected"].includes(activityRef.current.phase)) {
      toast.error("Finish the current operation before changing privacy mode.");
      return { ok: false, error: "An operation is in progress." };
    }
    if (modeLock.current) return { ok: false, error: 'A policy change is already pending.' };
    if (mode === privacyMode && privacyPolicy) return { ok: true, mode, policy: privacyPolicy };
    modeLock.current = true;
    setIsModeLoading(true);
    setModeError(null);
    try {
      const data = await requestPrivacyMode(window.fetch.bind(window), API_BASE, mode);
      toast.dismiss("privacy-policy");
      setPrivacyModeState(data.mode);
      setPrivacyPolicy(data.policy || null);
      setInspectorOpen(false);
      setInspectorContent("");
      dispatchActivity({ type: 'reset' });
      timing.current = null;
      setTimings({});
      setModeTransition({ active: true, toMode: data.mode, fromMode: privacyMode, id: Date.now() });
      if (data.mode === 'private') audioHaptics.playPrivateEngaged();
      else audioHaptics.playNormalEngaged();
      clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = setTimeout(() => setModeTransition(null), 2400);
      await fetchDocuments(data.mode);
      void refreshAppHealth();
      window.dispatchEvent(new CustomEvent('privacyModeChanged', { detail: { mode: data.mode } }));
      return { ...data, ok: true };
    } catch (err) {
      const error = err.message || 'Could not confirm the privacy change.';
      setModeError(error);
      toast.error(error, { id: "privacy-policy" });
      return { ok: false, error };
    } finally {
      modeLock.current = false;
      setIsModeLoading(false);
    }
  }, [privacyMode, privacyPolicy, fetchDocuments, refreshAppHealth]);

  useEffect(() => () => {
    clearTimeout(transitionTimerRef.current);
    documentRequestRef.current += 1;
  }, []);

  const openInspector = (content) => {
    setInspectorContent(content);
    setInspectorOpen(true);
  };

  const closeInspector = () => {
    setInspectorOpen(false);
  };

  return (
    <UIContext.Provider
      value={{
        activity, beginActivity, updateActivity, privacyPolicy, modeError, timings, retryWorkspace,
        inspectorOpen,
        inspectorContent,
        openInspector,
        closeInspector,
        privacyMode,
        ocrLanguages,
        setOcrLanguages,
        setPrivacyMode,
        isModeLoading,
        modeTransition,
        dismissModeTransition,
        documents,
        isDocsLoading,
        documentsError,
        refreshDocuments: fetchDocuments,
        appHealth,
        isHealthLoading,
        refreshAppHealth,
      }}
    >
      {children}
    </UIContext.Provider>
  );
}

export function useUI() {
  return useContext(UIContext);
}
