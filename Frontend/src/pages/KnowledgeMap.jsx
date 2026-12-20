import { workspaceRead } from "../utils/workspaceRead";
import { focusLayout, neighborhood, separateClusters, isSourceLink, GROUP_SIZE, indexLinks, indexNodes, layoutGroup, groupFor, nextMatch, searchNodes } from "../utils/atlasNavigation";
import { RenderOptions } from "../components/knowledge/RenderOptions";
import { navigateWorkspace } from "../utils/workspaceRoutes";
import { DocumentContents } from "../components/knowledge/DocumentContents";
import { ConnectionAtlas } from "../components/knowledge/ConnectionAtlas";
import "../styles/knowledge-atlas.css";
import { useWorkspaceMotion } from "../context/WorkspaceMotionContext";
import { Component, lazy, Suspense, useMemo, useRef, useState, useEffect } from "react";
import { NODE_TYPE_CONFIG } from "../components/knowledge/atlasTheme";
import { useInView, useReducedMotion } from "framer-motion";
import {
  Network,
  RefreshCw,
  ChevronRight,
  X,
  Search,
  ArrowUpRight,
  ScanLine,
  ListTree,
  Box,
  Route,
  FileText,
  Upload,
  Compass,
  Lock,
} from "lucide-react";
import { API_BASE } from "../config";
import { useUI } from "../context/UIContext";
import { shouldMountInteractiveMap } from "../utils/mapActivation";

const SpatialAtlas = lazy(() => import("../components/knowledge/SpatialAtlas"));

class SpatialBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="atlas-empty" role="alert">
        <h2>3D could not start.</h2>
        <button className="atlas-primary" onClick={this.props.onReturn}>Open connection atlas</button>
      </div>
    );
  }
}

export function KnowledgeMap() {
  const { documents, privacyMode, closeInspector, isDocsLoading, documentsError, isModeLoading } = useUI();
  const [documentName, setDocumentName] = useState("");
  const [viewMode, setViewMode] = useState("atlas");
  const [isMapActive, setIsMapActive] = useState(false);
  const [revision, setRevision] = useState(0);
  const selected = documents.find(file => file.name === documentName);
  const missing = documentName && !selected;
  const changeView = (value) => {
    setViewMode(value);
    setIsMapActive(false);
  };
  const refresh = () => {
    closeInspector();
    setRevision(n => n + 1);
  };
  useEffect(() => {
    const updated = () => setRevision(n => n + 1);
    window.addEventListener("documentUpdated", updated);
    return () => window.removeEventListener("documentUpdated", updated);
  }, []);

  return (
    <section className="knowledge-atlas">
      <header className="atlas-masthead">
        <div>
          <div className="atlas-eyebrow">
            <span>05</span> KNOWLEDGE MAP & GRAPH <i />
          </div>
          <h1>
            Knowledge,
            <br />
            <em>connected.</em>
          </h1>
        </div>
        <div className="atlas-introduction">
          <Network size={30} strokeWidth={1} />
          <p>
            The detail is in your documents.
            <br />
            The bigger picture is in their connections.
          </p>
          <span>
            {privacyMode === "private" ? (
              <>
                <Lock size={11} /> PRIVATE COLLECTION
              </>
            ) : (
              "YOUR DOCUMENT INTELLIGENCE ATLAS"
            )}
          </span>
        </div>
      </header>
      <div className="atlas-navigation">
        <div className="atlas-view-switch" role="group" aria-label="Map view">
          {[
            { id: "atlas", label: "Connection atlas", icon: Network },
            { id: "graph", label: "3D space", icon: Box },
            { id: "embeddings", label: "Embedding atlas", icon: Compass },
            { id: "list", label: "Entity index", icon: ListTree },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => changeView(id)}
              aria-pressed={viewMode === id}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <label className="atlas-document-picker">
          <FileText size={15} aria-hidden="true" />
          <select
            aria-label="Filter knowledge map by document"
            value={documentName}
            disabled={isModeLoading || isDocsLoading}
            onChange={event => {
              closeInspector();
              setDocumentName(event.target.value);
            }}
          >
            <option value="">All documents</option>
            {missing && <option disabled value={documentName}>Document unavailable</option>}
            {documents.map(file => <option key={file.name} value={file.name}>{file.name}</option>)}
          </select>
        </label>
        <button
          className="atlas-refresh"
          onClick={refresh}
          aria-label="Refresh knowledge map"
        >
          <RefreshCw size={15} />
          <span>Refresh</span>
        </button>
      </div>
      {missing || isModeLoading ? (
        <p role="status">{isDocsLoading || isModeLoading ? "Loading documents…" :
          documentsError || "This file is no longer available. Choose another document."}</p>
      ) : (
        <AtlasWorkbench
          key={JSON.stringify([documentName, selected?.uploaded_at, revision])}
          documentName={documentName}
          viewMode={viewMode}
          changeView={changeView}
          isMapActive={isMapActive}
          setIsMapActive={setIsMapActive}
          refresh={refresh}
        />
      )}
    </section>
  );
}

// Remount only the map data and source panel when the file changes. The
// chosen view, activated 3D controls, scroll position and picker stay put.
function AtlasWorkbench({ documentName, viewMode, changeView, isMapActive, setIsMapActive, refresh }) {
  const { openInspector, privacyMode, beginActivity } = useUI();
  const [trail, setTrail] = useState([]);
  const shouldMountCanvas = shouldMountInteractiveMap(isMapActive);
  const scope = new URLSearchParams({ privacy_mode: privacyMode });
  if (documentName) scope.set("document", documentName);
  const query = scope.toString();

  // Embeddings map state
  const [embeddingData, setEmbeddingData] = useState({
    points: [],
    clusters: [],
  });
  const [activeClusters, setActiveClusters] = useState(new Set());
  const [embeddingError, setEmbeddingError] = useState("");
  const [embeddingLoading, setEmbeddingLoading] = useState(true);

  // Knowledge graph state
  const [graphData, setGraphData] = useState({ nodes: [], edges: [] });
  const [selectedNode, setSelectedNode] = useState(null);
  const [selectedTypeFilter, setSelectedTypeFilter] = useState("all");
  const [isLoading, setIsLoading] = useState(true);
  const [graphError, setGraphError] = useState("");
  const [nodeSearch, setNodeSearch] = useState("");
  const [group, setGroup] = useState(0);
  const [lite, setLite] = useState(() => typeof navigator !== "undefined" &&
    (navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 4));
  const [quality, setQuality] = useState("auto");
  const adapt = next => {
    setLite(true);
    setQuality(next);
  };
  const [benchmark, setBenchmark] = useState(null);
  const stageRef = useRef(null);
  const isInView = useInView(stageRef);
  const { paused } = useWorkspaceMotion();
  const reduced = useReducedMotion();
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  const active = visible && isInView;
  const [focus, setFocus] = useState(false);
  const [neighborPage, setNeighborPage] = useState(0);
  const [spread, setSpread] = useState(false);
  const projectedPoints = useMemo(() => spread ? separateClusters(embeddingData.points) : embeddingData.points,
    [spread, embeddingData.points]);
  const [linkMode, setLinkMode] = useState("all");
  const [relationLimit, setRelationLimit] = useState(20);
  const edges = useMemo(() => linkMode === "all" ? graphData.edges :
    graphData.edges.filter(edge => isSourceLink(edge) === (linkMode === "source")),
    [graphData.edges, linkMode]);
  const links = useMemo(() => indexLinks(edges), [edges]);

  const isEmbedding = viewMode === "embeddings";
  // Changing scope unmounts this workbench and cancels its in-flight reads.
  useEffect(() => {
    if (!isEmbedding || graphError === "restricted") return;
    const controller = new AbortController();
    const fetchMap = async () => {
      const signal = controller.signal;
      setEmbeddingData({ points: [], clusters: [] });
      setActiveClusters(new Set());
      setEmbeddingError("");
      setEmbeddingLoading(true);
      try {
        const { response: res, data } = await workspaceRead(`${API_BASE}/map?${query}`, signal, 45000);
        if (!res.ok) throw new Error("Embedding atlas unavailable.");
        if (!Array.isArray(data.points) || !Array.isArray(data.clusters))
          throw new Error("Unexpected embedding response.");
        if (!signal.aborted) {
          setEmbeddingData(data);
          setActiveClusters(new Set(data.clusters.map((c) => c.id)));
        }
      } catch (error) {
        if (!signal.aborted) setEmbeddingError(error.message);
      } finally {
        if (!signal.aborted) setEmbeddingLoading(false);
      }
    };
    void fetchMap();
    return () => controller.abort();
  }, [query, isEmbedding, graphError]);

  useEffect(() => {
    const controller = new AbortController();
    const fetchGraph = async () => {
      const signal = controller.signal;
      try {
        const { response: res, data } = await workspaceRead(`${API_BASE}/knowledge-graph?${query}`, signal, 45000);
        if (res.status === 403) {
          if (!signal.aborted) setGraphError("restricted");
          return;
        }
        if (!res.ok) throw new Error("Graph unavailable");
        if (!Array.isArray(data.nodes) || !Array.isArray(data.edges))
          throw new Error("Unexpected graph response.");
        if (!signal.aborted) setGraphData(data);
      } catch (error) {
        if (!signal.aborted)
          setGraphError(error instanceof TypeError ? "Connect the backend to explore entities extracted from your documents." : error.message);
      } finally {
        if (!signal.aborted) setIsLoading(false);
      }
    };
    void fetchGraph();
    return () => controller.abort();
  }, [query]);

  // Search and relationship navigation cover the entire selected scope.
  const allNodes = graphData.nodes;
  const nodeMap = useMemo(() => Object.fromEntries(allNodes.map(node => [node.id, node])), [allNodes]);
  const indexed = useMemo(() => indexNodes(
    linkMode === "all" ? allNodes : allNodes.filter(node => links.has(node.id)), links),
    [allNodes, links, linkMode]);
  const matches = useMemo(() => searchNodes(indexed, selectedTypeFilter, nodeSearch),
    [indexed, selectedTypeFilter, nodeSearch]);
  const groupCount = Math.ceil(matches.length / GROUP_SIZE);
  const currentGroup = Math.max(0, Math.min(group, groupCount - 1));
  const offset = currentGroup * GROUP_SIZE;
  const focusedId = focus && !isEmbedding ? selectedNode?.id : null;
  const degree = links.get(focusedId)?.size || 0;
  const neighborPages = Math.ceil(degree / (GROUP_SIZE - 1));
  const displayedNodes = useMemo(() => focusedId
    ? focusLayout(neighborhood(nodeMap, links, focusedId, neighborPage))
    : layoutGroup(matches.slice(offset, offset + GROUP_SIZE), links),
    [matches, offset, links, nodeMap, focusedId, neighborPage]);
  const goToGroup = (value) => {
    setFocus(false);
    setSelectedNode(null);
    setGroup(value);
  };
  const filterNodes = (query, type) => {
    setFocus(false);
    setGroup(0);
    setSelectedTypeFilter(type);
    setNodeSearch(query);
  };
  const visibleNodeMap = useMemo(
    () => Object.fromEntries(displayedNodes.map((node) => [node.id, node])),
    [displayedNodes],
  );
  const visibleEdges = useMemo(
    () =>
      edges.filter(
        (edge) => visibleNodeMap[edge.source] && visibleNodeMap[edge.target],
      ),
    [edges, visibleNodeMap],
  );

  // Find relationships for the selected node
  const selectedNodeRelationships = useMemo(() => {
    if (!selectedNode) return [];
    return edges
      .filter(
        (e) => e.source === selectedNode.id || e.target === selectedNode.id,
      )
      .map((e) => {
        const isSource = e.source === selectedNode.id;
        const targetId = isSource ? e.target : e.source;
        const targetNode = nodeMap[targetId];
        return {
          edge: e,
          targetNode,
          relationship: e.relationship,
          direction: ["CO_OCCURS", "RELATED_TO"].includes(e.relationship) ? "shared context" : isSource ? "outgoing" : "incoming",
          label: (!isSource && ({
            CONTAINS: "Part of", NEXT_TABLE: "Previous table", HAS_FIELD: "Column appears in",
            CAUSES: "Caused by", PRECEDES: "Follows", USES: "Used by", INCLUDES: "Included in",
            DEPENDS_ON: "Required by", DEFINED_AS: "Definition of", HAS_SPEC: "Specification of",
          })[e.relationship]) || e.label || e.relationship || "Connected to",
        };
      })
      .filter(r => r.targetNode !== undefined)
      .sort((a, b) => Number(isSourceLink(a.edge)) - Number(isSourceLink(b.edge)));
  }, [selectedNode, edges, nodeMap]);

  const selectNode = (node, relationship = null) => {
    setNeighborPage(0);
    setRelationLimit(20);
    setSelectedNode(node);
    setTrail((previous) =>
      previous.at(-1)?.id === node.id
        ? previous
        : [...previous, { id: node.id, label: node.label }].slice(-6),
    );
    if (relationship || focus) resetFilters(node.id);
    else setGroup(groupFor(matches, node.id));
    beginActivity(
      "graph",
      relationship ? `Following ${relationship}` : "Knowledge chapter selected",
      {
        phase: "selected",
        detail: node.label,
        sources: [
          {
            document: node.document,
            page: node.page,
            content: node.details,
            label: node.label,
          },
        ],
      },
    );
  };

  const handlePointClick = (point) => {
    openInspector(`**${point.source}**\n\n${point.text}`);
  };

  const inspectNodeInDetail = (node) => {
    if (graphData.passage_count && node.type === "Passage") {
      openInspector({ source: {
        document: documentName, text: node.details, page_number: node.page,
        source_anchor: node.source_anchor, chunk_type: node.chunk_type,
      } });
      return;
    }
    let content = `## ${node.label}\n\n`;
    content += `**Type:** ${(node.type || "entity").toUpperCase()}\n`;
    if (node.page) content += `**Page:** ${node.page}\n`;
    if (node.document) content += `**Document:** ${node.document}\n\n`;
    content += `---\n\n${node.details || ""}\n\n`;

    // Append connected specifications and warnings
    if (selectedNodeRelationships.length > 0) {
      content += `### Related sources and entities:\n`;
      selectedNodeRelationships.forEach((rel) => {
        content += `- **${rel.label}**: ${rel.targetNode.label} (${rel.targetNode.type})\n`;
      });
    }

    openInspector(content);
  };

  const restricted = graphError === "restricted";
  const loading = !restricted && (isEmbedding ? embeddingLoading : isLoading);
  const error = restricted ? "This file was flagged as sensitive. Use Private mode and upload it there to inspect its contents."
    : isEmbedding ? embeddingError : graphError;
  const empty = isEmbedding
    ? embeddingData.points.length === 0
    : allNodes.length === 0;
  const noMatches = !empty && !isEmbedding && displayedNodes.length === 0;
  const resetFilters = (id) => {
    setGroup(groupFor(indexed.map(item => item.node), id));
    setSelectedTypeFilter("all");
    setNodeSearch("");
  };
  const sourceCount = useMemo(() => new Set(allNodes.map(node => node.document).filter(Boolean)).size, [allNodes]);
  const typeCounts = useMemo(() => {
    const counts = new Map();
    for (const { node } of indexed) counts.set(node.type, (counts.get(node.type) || 0) + 1);
    return counts;
  }, [indexed]);
  const visibleCount = isEmbedding ? embeddingData.points.length : displayedNodes.length;
  const unit = isEmbedding ? (visibleCount === 1 ? "CHUNK" : "CHUNKS")
    : visibleCount === 1 ? "ENTITY" : "ENTITIES";
  const indexRef = useRef(null);
  useEffect(() => {
    const list = indexRef.current;
    const item = list?.querySelector('[aria-pressed="true"]');
    if (item) list.scrollTop = item.offsetTop - list.offsetTop - (list.clientHeight - item.clientHeight) / 2;
  }, [selectedNode, displayedNodes, viewMode]);
  const selectionHidden = selectedNode && !visibleNodeMap[selectedNode.id];

  return (
    <>
      <div className="atlas-workbench">
        <div className="atlas-board">
          <div className="atlas-board-heading">
            <span>
              <i /> {isEmbedding ? "SEMANTIC SPACE" : graphData.passage_count ? "DOCUMENT PASSAGES" : "THE CONNECTION FIELD"}
            </span>
            <span>
              {loading
                ? "READING SOURCES"
                : error
                  ? "AWAITING CONNECTION"
                  : empty
                    ? "AWAITING SOURCES"
                    : `${visibleCount} ${unit} IN VIEW`}
            </span>
          </div>
          {(isEmbedding ? embeddingData.restricted : graphData.restricted) && (
            <p className="atlas-restricted" role="status">Restricted documents are hidden. Use Private mode to work with sensitive records.</p>
          )}
          {!isEmbedding && (
            <div className="atlas-tools">
              <label className="atlas-search">
                <Search size={16} />
                <input
                  aria-label="Search knowledge nodes"
                  placeholder="Find an entity or document…"
                  value={nodeSearch}
                  onChange={(e) => filterNodes(e.target.value, selectedTypeFilter)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" || event.nativeEvent.isComposing || !matches.length) return;
                    event.preventDefault();
                    selectNode(nextMatch(matches, selectedNode?.id, event.shiftKey));
                  }}
                />
                {nodeSearch && (
                  <button
                    onClick={() => filterNodes("", selectedTypeFilter)}
                    aria-label="Clear entity search"
                  >
                    <X size={13} />
                  </button>
                )}
              </label>
              <div
                className="atlas-filter-list"
                role="group"
                aria-label="Entity type filters"
              >
                <button
                  aria-pressed={selectedTypeFilter === "all"}
                  onClick={() => filterNodes(nodeSearch, "all")}
                >
                  All <small>{indexed.length}</small>
                </button>
                {Array.from(typeCounts, ([type, count]) => {
                  const TypeIcon = NODE_TYPE_CONFIG[type]?.icon || FileText;
                  return (
                    <button
                      key={type}
                      aria-pressed={selectedTypeFilter === type}
                      onClick={() => filterNodes(nodeSearch, type)}
                    >
                      <TypeIcon size={12} />
                      {NODE_TYPE_CONFIG[type]?.label || type}
                      <small>{count}</small>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {!isEmbedding && !loading && !error && graphData.structure_count > 0 &&
            graphData.edges.length > graphData.structure_count && (
            <div className="atlas-link-modes" role="group" aria-label="Relationship filter">
              {[
                ["all", "All links", graphData.edges.length],
                ["content", "Content", graphData.edges.length - graphData.structure_count],
                ["source", "Source order", graphData.structure_count],
              ].map(([id, label, count]) => (
                <button key={id} aria-pressed={linkMode === id}
                  onClick={() => {
                    setLinkMode(id);
                    setFocus(false);
                    setSelectedNode(null);
                    setTrail([]);
                    filterNodes("", "all");
                  }}>{label} <small>{count}</small></button>
              ))}
            </div>
          )}
          {isEmbedding && embeddingData.clusters.length > 0 && (
            <div
              className="atlas-clusters"
              role="group"
              aria-label="Embedding clusters"
            >
              {embeddingData.clusters.map((cluster) => (
                <button
                  key={cluster.id}
                  aria-pressed={activeClusters.has(cluster.id)}
                  onClick={() =>
                    setActiveClusters((previous) => {
                      const next = new Set(previous);
                      if (next.has(cluster.id)) next.delete(cluster.id);
                      else next.add(cluster.id);
                      return next;
                    })
                  }
                >
                  {cluster.label || cluster.name || `Cluster ${cluster.id}`}
                </button>
              ))}
            </div>
          )}
          {isEmbedding && !loading && !error && !empty && (
            <div className="atlas-link-modes" role="group" aria-label="Embedding layout">
              <button aria-pressed={!spread} onClick={() => setSpread(false)}>Original projection</button>
              <button aria-pressed={spread} onClick={() => setSpread(true)}>Separate clusters</button>
              {spread && <span>Grouped for readability. Distances here do not indicate similarity.</span>}
            </div>
          )}
          {!isEmbedding && selectedNode && !selectionHidden && links.get(selectedNode.id)?.size > 0 && (
            <div className="atlas-link-modes" role="group" aria-label="Neighborhood">
              <button aria-pressed={focus} onClick={() => { setNeighborPage(0); setFocus(!focus); }}>
                {focus ? "Exit focus" : "Focus connections"}
              </button>
              {focus && <span aria-live="polite">{neighborPage * (GROUP_SIZE - 1) + 1}–{Math.min(degree, (neighborPage + 1) * (GROUP_SIZE - 1))} of {degree} direct connections</span>}
              {focus && neighborPages > 1 && <>
                <button disabled={!neighborPage} onClick={() => setNeighborPage(n => n-1)}>Previous neighbors</button>
                <button disabled={neighborPage + 1 >= neighborPages} onClick={() => setNeighborPage(n => n+1)}>Next neighbors</button>
              </>}
            </div>
          )}
          {!isEmbedding && !focus && !loading && !error && (groupCount > 1 || nodeSearch) && (
            <div className="atlas-paging">
              <span aria-live="polite">{matches.length ? offset + 1 : 0}–{offset + displayedNodes.length} of {matches.length}</span>
              {nodeSearch && matches.length > 0 && <span>Enter next · Shift+Enter previous</span>}
              {groupCount > 1 && <>
                <button disabled={!currentGroup} onClick={() => goToGroup(currentGroup - 1)}>Previous</button>
                <select aria-label="Jump to entity group" value={currentGroup}
                  onChange={event => goToGroup(Number(event.target.value))}>
                  {Array.from({ length: groupCount }, (_, index) =>
                    <option key={index} value={index}>Group {index + 1} of {groupCount}</option>)}
                </select>
                <button disabled={currentGroup + 1 >= groupCount} onClick={() => goToGroup(currentGroup + 1)}>Next</button>
              </>}
            </div>
          )}
          <div
            ref={stageRef}
            data-visible={active}
            className={`atlas-stage ${viewMode === "list" ? "index-mode" : ""}`}
          >
            {loading || error || empty || noMatches ? (
              <div className="atlas-empty" role={error ? "alert" : "status"}>
                <div className={`atlas-empty-mark ${loading ? "loading" : ""}`}>
                  <ScanLine size={62} strokeWidth={0.7} />
                  <span />
                </div>
                <span className="atlas-micro">
                  {loading
                    ? "01 / READING YOUR SOURCES"
                    : error
                      ? restricted ? "PRIVATE MODE REQUIRED" : "CONNECTION PENDING"
                      : noMatches
                        ? "REFINE YOUR VIEW"
                        : "A NEW FIELD OF DISCOVERY"}
                </span>
                <h2>
                  {loading
                    ? "Connecting the details."
                    : error
                      ? restricted ? "Protected document" : "Your atlas is waiting."
                      : noMatches
                        ? "No entities in this view."
                        : documentName ? "No connections found." : "One source. Many connections."}
                </h2>
                <p>
                  {loading
                    ? "Reading the knowledge extracted from your indexed documents."
                    : error
                      ? isEmbedding && !restricted
                        ? "Connect the backend to load your document embeddings."
                        : error
                      : noMatches
                        ? "Try a different search or clear the entity filters."
                        : documentName ? "Read the document contents in the source panel or select a different file."
                        : "Index a technical document to reveal its components, specifications and relationships here."}
                </p>
                <div>
                  {noMatches ? (
                    <button className="atlas-primary" onClick={() => resetFilters(selectedNode?.id)}>
                      Clear filters <X size={14} />
                    </button>
                  ) : (
                    !restricted && !loading && (error || !documentName) && (
                      <>
                        <button
                          className="atlas-primary"
                          onClick={() =>
                            error
                              ? refresh()
                              : (navigateWorkspace("library"))
                          }
                        >
                          {error ? "Reconnect" : "Add a source"}
                          {error ? (
                            <RefreshCw size={14} />
                          ) : (
                            <Upload size={14} />
                          )}
                        </button>
                        {error && (
                          <button
                            className="atlas-secondary"
                            onClick={() => (navigateWorkspace("library"))}
                          >
                            Open library <ArrowUpRight size={14} />
                          </button>
                        )}
                      </>
                    )
                  )}
                </div>
              </div>
            ) : viewMode === "atlas" ? (
              <ConnectionAtlas
                key={offset}
                offset={offset}
                nodes={displayedNodes}
                edges={visibleEdges}
                selectedNode={selectedNode}
                onSelect={selectNode}
                config={NODE_TYPE_CONFIG}
              />
            ) : viewMode === "list" ? (
              <div className="atlas-index" key={offset} ref={indexRef}>
                {displayedNodes.map((node, index) => {
                  const Icon = NODE_TYPE_CONFIG[node.type]?.icon || FileText;
                  return (
                    <button
                      key={node.id}
                      aria-pressed={selectedNode?.id === node.id}
                      onClick={() => selectNode(node)}
                    >
                      <span className="atlas-index-number">
                        {String(offset + index + 1).padStart(3, "0")}
                      </span>
                      <Icon size={19} />
                      <span>
                        <strong>{node.label}</strong>
                        <small>
                          {NODE_TYPE_CONFIG[node.type]?.label || node.type} ·{" "}
                          {node.document || "Source not supplied"}
                        </small>
                      </span>
                      <ArrowUpRight size={15} />
                    </button>
                  );
                })}
              </div>
            ) : (
              <Suspense
                fallback={
                  <div className="atlas-empty">
                    <p>Opening the spatial view…</p>
                  </div>
                }
              >
                {!shouldMountCanvas ? (
                  <div className="atlas-empty atlas-spatial-start">
                    <Box size={62} strokeWidth={0.7} />
                    <span className="atlas-micro">
                      {isEmbedding
                        ? "DOCUMENT EMBEDDINGS"
                        : "A DIFFERENT PERSPECTIVE"}
                    </span>
                    <h2>Step inside the knowledge.</h2>
                    <p>
                      Rotate, zoom and explore{" "}
                      {isEmbedding
                        ? "document chunks in semantic space."
                        : "the relationships between your document entities."}
                    </p>
                    <button
                      className="atlas-primary"
                      onClick={() => setIsMapActive(true)}
                      aria-label="Activate 3D graph interactions"
                    >
                      Enter 3D view <ArrowUpRight size={14} />
                    </button>
                  </div>
                ) : (
                  <SpatialBoundary onReturn={() => changeView("atlas")}>
                    <SpatialAtlas
                      viewMode={viewMode} changeView={changeView}
                      active={active} motion={active && !paused && !reduced && (quality !== "manual" || !!benchmark?.running)}
                      adapt={quality === "fixed" ? null : adapt}
                      lite={lite} benchmark={benchmark} setBenchmark={setBenchmark}
                      displayedNodes={displayedNodes} visibleEdges={visibleEdges}
                      visibleNodeMap={visibleNodeMap} selectNode={selectNode}
                      selectedNode={selectionHidden ? null : selectedNode}
                      points={projectedPoints} spread={spread} activeClusters={activeClusters}
                      handlePointClick={handlePointClick}
                    />
                  </SpatialBoundary>
                )}
                {shouldMountCanvas && (
                  <span className="atlas-spatial-hint">
                    DRAG TO ROTATE · SCROLL TO ZOOM
                  </span>
                )}
              </Suspense>
            )}
          </div>
          {shouldMountCanvas && !loading && !empty && !error && !noMatches && (
            <RenderOptions lite={lite} quality={quality} onReturn={() => changeView("atlas")}
              setLite={value => { setLite(value); setQuality("fixed"); setBenchmark(null); }}
              result={benchmark} setResult={setBenchmark}
              active={active} scene={isEmbedding ? projectedPoints : displayedNodes} />
          )}
          <footer className="atlas-board-footer">
            <span>
              <i />{" "}
              {isEmbedding
                ? "SEMANTIC PROXIMITY ≠ A VERIFIED RELATIONSHIP"
                : graphData.passage_count
                  ? `SHOWING ${graphData.nodes.length - 1} OF ${graphData.passage_count} PASSAGES`
                  : graphData.structure_count
                    ? linkMode === "content"
                      ? "Select a link in the details panel to follow a shared column or a stated relationship."
                      : "Source order shows containment and sequence. Content links include columns, stated facts and terms mentioned together."
                    : documentName ? "CONNECTIONS FROM THIS DOCUMENT" : "CONNECTIONS EXTRACTED FROM YOUR DOCUMENTS"}
            </span>
            <span>
              {viewMode === "atlas" && !empty && !error
                ? "SCROLL TO EXPLORE · SELECT TO INSPECT"
                : "DOCUMIND / ATLAS"}
            </span>
          </footer>
        </div>
        <aside className="atlas-dossier" aria-label="Entity source details">
          <div className="atlas-dossier-heading">
            <span>{documentName && (!selectedNode || isEmbedding) ? "DOCUMENT CONTENTS" : "THE SOURCE FILE"}</span>
            {documentName && selectedNode && !isEmbedding && (
              <button className="atlas-return-contents" onClick={() => { setFocus(false); setSelectedNode(null); }}>Show contents</button>
            )}
            <FileText size={17} />
          </div>
          {documentName && (
            <DocumentContents name={documentName} mode={privacyMode} hidden={!!selectedNode && !isEmbedding} />
          )}
          {selectedNode && !isEmbedding ? (
            <div className="atlas-dossier-content" key={selectedNode.id}>
              <div className="atlas-selection-top">
                <span className="atlas-micro">
                  {NODE_TYPE_CONFIG[selectedNode.type]?.label ||
                    selectedNode.type}
                </span>
                <button
                  onClick={() => { setFocus(false); setSelectedNode(null); }}
                  aria-label="Clear selected entity"
                >
                  <X size={15} />
                </button>
              </div>
              <h2>{selectedNode.label}</h2>
              {selectionHidden && (
                <button className="atlas-show-selection" onClick={() => resetFilters(selectedNode?.id)}>
                  Hidden by filters · Show in atlas
                </button>
              )}
              <p className="atlas-entity-description">
                {selectedNode.details ||
                  "No description was returned for this entity."}
              </p>
              <dl>
                <div>
                  <dt>DOCUMENT</dt>
                  <dd>{selectedNode.document || "Not supplied"}</dd>
                </div>
                <div>
                  <dt>LOCATION</dt>
                  <dd>
                    {selectedNode.source_anchor || (selectedNode.page
                      ? `Page ${selectedNode.page}`
                      : "Not supplied")}
                  </dd>
                </div>
              </dl>
              <button
                className="atlas-primary atlas-inspect"
                onClick={() => inspectNodeInDetail(selectedNode)}
              >
                Inspect source <ArrowUpRight size={15} />
              </button>
              <div className="atlas-related-heading">
                FOLLOW A CONNECTION{" "}
                <span>{selectedNodeRelationships.length}</span>
              </div>
              <div className="atlas-relations">
                {selectedNodeRelationships.length ? (
                  selectedNodeRelationships.slice(0, relationLimit).map((rel, i) => (
                    <button
                      key={i}
                      onClick={() => selectNode(rel.targetNode, rel.label)}
                    >
                      <span>
                        <small>
                          {rel.label} · {rel.direction}
                        </small>
                        <strong>{rel.targetNode.label}</strong>
                        {rel.edge.evidence && rel.relationship !== "HAS_FIELD" &&
                          <span className="atlas-proof" dir="auto">{rel.edge.evidence}</span>}
                      </span>
                      <ChevronRight size={15} />
                    </button>
                  ))
                ) : (
                  <p>No relationships returned for this entity.</p>
                )}
                {selectedNodeRelationships.length > relationLimit && (
                  <button onClick={() => setRelationLimit(limit => limit + 20)}>Show more connections</button>
                )}
              </div>
            </div>
          ) : documentName ? null : (
            <div className="atlas-dossier-intro">
              <Route size={36} strokeWidth={1} />
              <h2>
                Follow a thread.
                <br />
                <em>Find the context.</em>
              </h2>
              <p>
                {isEmbedding
                  ? "Select a point in the embedding view to inspect its source passage. Nearby points indicate similarity, not a verified factual connection."
                  : "Select any entity to uncover its source, inspect the details, and follow its relationships."}
              </p>
              <ol>
                <li>
                  <span>01</span>
                  <div>
                    <strong>Find a starting point</strong>
                    <p>Search a component, concept or document.</p>
                  </div>
                </li>
                <li>
                  <span>02</span>
                  <div>
                    <strong>Trace the connection</strong>
                    <p>Follow the relationships returned by your documents.</p>
                  </div>
                </li>
                <li>
                  <span>03</span>
                  <div>
                    <strong>Read the source</strong>
                    <p>
                      Inspect the underlying detail before drawing a conclusion.
                    </p>
                  </div>
                </li>
              </ol>
              <span className="atlas-dossier-note">
                CONTEXT BEFORE CONCLUSIONS <ArrowUpRight size={15} />
              </span>
            </div>
          )}
        </aside>
      </div>
      <div className="atlas-bottom">
        <div className="atlas-totals">
          {[
            ["Entities", graphData.nodes.length],
            ...(graphData.structure_count ? [
              ["Source links", graphData.structure_count],
              ["Content links", graphData.edges.length - graphData.structure_count],
            ] : [["Relationships", graphData.edges.length]]),
            ["Source documents", documentName ? 1 : sourceCount],
          ].map(([label, count]) => (
            <div key={label}>
              <strong>
                {isLoading || graphError ? "—" : String(count).padStart(2, "0")}
              </strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
        <nav className="atlas-trail" aria-label="Exploration trail">
          <span>
            <Route size={13} /> YOUR EXPLORATION TRAIL
          </span>
          <div>
            {trail.length ? (
              trail.map((item, index) => (
                <button
                  key={`${item.id}-${index}`}
                  onClick={() => {
                    const node = nodeMap[item.id];
                    if (node) {
                      selectNode(node, "exploration trail");
                    }
                  }}
                >
                  <span dir="auto">{item.label}</span>
                  {index < trail.length - 1 && <ChevronRight size={12} />}
                </button>
              ))
            ) : (
              <p>Your path through the knowledge starts with a selection.</p>
            )}
          </div>
          {trail.length > 0 && (
            <button className="atlas-clear-trail" onClick={() => setTrail([])}>
              Clear trail
            </button>
          )}
        </nav>
      </div>
    </>
  );
}
