import { GROUP_SIZE, indexLinks, indexNodes, layoutGroup, groupFor, nextMatch, searchNodes } from "../utils/atlasNavigation";
import { FrameProbe, RenderOptions } from "../components/knowledge/RenderOptions";
import { navigateWorkspace } from "../utils/workspaceRoutes";
import { DocumentContents } from "../components/knowledge/DocumentContents";
import { ConnectionAtlas } from "../components/knowledge/ConnectionAtlas";
import "../styles/knowledge-atlas.css";
import { useWorkspaceMotion } from "../context/WorkspaceMotionContext";
import { Suspense, useMemo, useRef, useState, useEffect } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { EffectComposer, Bloom } from "@react-three/postprocessing";
import * as THREE from "three";
import { useInView, useReducedMotion } from "framer-motion";
import {
  Network,
  RefreshCw,
  Zap,
  AlertTriangle,
  FileCode,
  Wrench,
  ChevronRight,
  X,
  Search,
  ArrowUpRight,
  ScanLine,
  ListTree,
  Box,
  Route,
  FileText,
  Table2,
  Layers,
  Upload,
  Compass,
  Lock,
} from "lucide-react";
import { API_BASE } from "../config";
import { useUI } from "../context/UIContext";
import { shouldMountInteractiveMap } from "../utils/mapActivation";

const CLUSTER_COLORS = [
  "#e10600", // Signal Red
  "#c0c0c0", // Moonlit Silver
  "#ffffff", // Luminous White
  "#ff453a", // Vivid Coral Red
  "#9c9ca3", // Muted Silver
];

const NODE_TYPE_CONFIG = {
  Document: { color: "#ed483e", label: "Document", icon: FileText, radius: 0.15 },
  Sheet: { color: "#f99769", label: "Sheet", icon: Layers, radius: 0.12 },
  Page: { color: "#f99769", label: "Page", icon: Layers, radius: 0.12 },
  table: { color: "#bed8e6", label: "Table", icon: Table2, radius: 0.085 },
  component: {
    color: "#c0c0c0", // Silver
    label: "Component",
    icon: Wrench,
    radius: 0.12,
  },
  specification: {
    color: "#8f8f8f", // Graphite Light
    label: "Specification",
    icon: Zap,
    radius: 0.08,
  },
  warning: {
    color: "#e10600", // Signal Red
    label: "Safety Warning",
    icon: AlertTriangle,
    radius: 0.1,
  },
  figure: {
    color: "#c0c0c0", // Silver
    label: "Figure / Schematic",
    icon: FileCode,
    radius: 0.09,
  },
  procedure: {
    color: "#a8a8a8", // Silver Dim
    label: "Procedure",
    icon: FileCode,
    radius: 0.08,
  },
};

// ── 3D Embedding Map Components ──

function InstancedPoints({ lite, data, activeClusters, onClick }) {
  const meshRef = useRef();
  const hovered = useRef(null);
  const previousColor = useMemo(() => new THREE.Color(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    if (!meshRef.current || data.length === 0) return;
    hovered.current = null;

    data.forEach((point, i) => {
      dummy.position.set(point.x, point.y, point.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);

      const isActive = activeClusters.has(point.cluster);
      const hex = CLUSTER_COLORS[point.cluster % CLUSTER_COLORS.length];
      color.set(hex);

      if (!isActive) {
        color.lerp(new THREE.Color("#4a4a4a"), 0.8);
      }

      meshRef.current.setColorAt(i, color);
    });

    meshRef.current.instanceMatrix.needsUpdate = true;
    meshRef.current.instanceColor.needsUpdate = true;
  }, [data, activeClusters, dummy, color]);

  // Update the two affected instances without re-rendering the entire map.
  const highlight = (id) => {
    const mesh = meshRef.current;
    if (!mesh?.instanceColor || hovered.current === id) return;
    if (hovered.current !== null) mesh.setColorAt(hovered.current, previousColor);
    hovered.current = id;
    if (id !== null) {
      mesh.getColorAt(id, previousColor);
      mesh.setColorAt(id, color.set("#ffffff"));
    }
    mesh.instanceColor.needsUpdate = true;
  };

  const handleClick = (e) => {
    if (e.instanceId !== undefined) {
      e.stopPropagation();
      onClick(data[e.instanceId]);
    }
  };

  if (data.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[null, null, data.length]}
      onPointerMove={event => {
        event.stopPropagation();
        highlight(event.instanceId ?? null);
      }}
      onPointerOut={() => highlight(null)}
      onClick={handleClick}
    >
      <sphereGeometry args={[0.08, lite ? 8 : 16, lite ? 8 : 16]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

function EmbeddingScene({
  data,
  activeClusters,
  onPointClick,
  isMapActive,
  lite,
}) {
  const controlsRef = useRef();
  const { paused } = useWorkspaceMotion();
  const prefersReducedMotion = useReducedMotion() || paused;
  const [isInteracting, setIsInteracting] = useState(false);
  const idleTimeout = useRef(null);

  useEffect(() => () => clearTimeout(idleTimeout.current), []);

  return (
    <>
      <OrbitControls
        ref={controlsRef}
        autoRotate={!prefersReducedMotion && !isInteracting}
        autoRotateSpeed={0.5}
        onStart={() => {
          clearTimeout(idleTimeout.current);
          setIsInteracting(true);
        }}
        onEnd={() => {
          clearTimeout(idleTimeout.current);
          idleTimeout.current = setTimeout(() => setIsInteracting(false), 3000);
        }}
        enableDamping={!prefersReducedMotion}
        dampingFactor={0.05}
        enableZoom={isMapActive}
        enablePan={isMapActive}
      />
      <InstancedPoints
        lite={lite}
        data={data}
        activeClusters={activeClusters}
        onClick={onPointClick}
      />
      {!lite && <EffectComposer disableNormalPass>
        <Bloom
          luminanceThreshold={0.2}
          luminanceSmoothing={0.8}
          intensity={0.9}
        />
      </EffectComposer>}
    </>
  );
}

function GraphEdgeLines({ edges, nodeMap, selectedNodeId }) {
  const lineGeometry = useMemo(() => {
    let validCount = 0;
    edges.forEach((edge) => {
      if (nodeMap[edge.source] && nodeMap[edge.target]) validCount++;
    });

    const positions = new Float32Array(validCount * 6);
    const colors = new Float32Array(validCount * 6);
    let pIdx = 0;
    let cIdx = 0;

    const connectedColor = new THREE.Color("#e10600");
    const normalColor = new THREE.Color("#4a4a4a");

    edges.forEach((edge) => {
      const src = nodeMap[edge.source];
      const tgt = nodeMap[edge.target];
      if (src && tgt) {
        positions[pIdx++] = src.x;
        positions[pIdx++] = src.y;
        positions[pIdx++] = src.z;
        positions[pIdx++] = tgt.x;
        positions[pIdx++] = tgt.y;
        positions[pIdx++] = tgt.z;

        const isConnected =
          selectedNodeId &&
          (edge.source === selectedNodeId || edge.target === selectedNodeId);
        const col = isConnected ? connectedColor : normalColor;

        colors[cIdx++] = col.r;
        colors[cIdx++] = col.g;
        colors[cIdx++] = col.b;
        colors[cIdx++] = col.r;
        colors[cIdx++] = col.g;
        colors[cIdx++] = col.b;
      }
    });

    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geom.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return geom;
  }, [edges, nodeMap, selectedNodeId]);
  useEffect(() => () => lineGeometry.dispose(), [lineGeometry]);

  return (
    <lineSegments geometry={lineGeometry}>
      <lineBasicMaterial
        vertexColors
        transparent
        opacity={0.65}
        linewidth={1.5}
      />
    </lineSegments>
  );
}

function GraphNodeSphere({ lite, node, isSelected, isNeighbor, onClick }) {
  const [hovered, setHovered] = useState(false);
  const config = NODE_TYPE_CONFIG[node.type] || NODE_TYPE_CONFIG.component;
  const color = useMemo(() => new THREE.Color(config.color), [config.color]);

  const scale = isSelected ? 1.4 : isNeighbor ? 1.15 : 1.0;
  const opacity = !isSelected && !isNeighbor ? 0.8 : 1.0;

  return (
    <group position={[node.x, node.y, node.z]}>
      <mesh
        scale={scale}
        onClick={(e) => {
          e.stopPropagation();
          onClick(node);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
      >
        <sphereGeometry args={[config.radius, lite ? 9 : 14, lite ? 9 : 14]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={hovered ? 1.25 : isSelected ? 0.9 : 0.3}
          roughness={0.3}
          metalness={0.2}
          transparent
          opacity={opacity}
        />
      </mesh>

      {/* Selected Halo Ring */}
      {isSelected && (
        <mesh>
          <ringGeometry args={[config.radius * 1.8, config.radius * 2.1, 32]} />
          <meshBasicMaterial
            color="#e10600"
            side={THREE.DoubleSide}
            transparent
            opacity={0.8}
          />
        </mesh>
      )}
    </group>
  );
}

function KnowledgeGraphScene({
  nodes,
  edges,
  nodeMap,
  selectedNode,
  onNodeSelect,
  isMapActive,
  lite,
}) {
  const controlsRef = useRef();
  const { paused } = useWorkspaceMotion();
  const prefersReducedMotion = useReducedMotion() || paused;

  const focused = useRef(null);
  const focusTarget = useRef(null);
  useEffect(() => {
    const node = nodeMap[selectedNode?.id];
    focusTarget.current = node
      ? new THREE.Vector3(node.x, node.y, node.z)
      : new THREE.Vector3();
    focused.current = null;
  }, [selectedNode, nodeMap]);
  useFrame(({ camera }, delta) => {
    const target = focusTarget.current,
      controls = controlsRef.current;
    if (!target || !controls || focused.current === selectedNode?.id) return;
    const next = target.clone().add(selectedNode ? new THREE.Vector3(0, 0.25, 2.6) : new THREE.Vector3(0, 0, 3));
    const step = prefersReducedMotion ? 1 : 1 - Math.exp(-delta * 5);
    controls.target.lerp(target, step);
    camera.position.lerp(next, step);
    controls.update();
    if (camera.position.distanceTo(next) < 0.01)
      focused.current = selectedNode?.id;
  });

  // Set of neighbor node IDs
  const neighborIds = useMemo(() => {
    if (!selectedNode) return new Set();
    const set = new Set();
    edges.forEach((e) => {
      if (e.source === selectedNode.id) set.add(e.target);
      if (e.target === selectedNode.id) set.add(e.source);
    });
    return set;
  }, [selectedNode, edges]);

  return (
    <>
      <ambientLight intensity={0.6} />
      <pointLight position={[10, 10, 10]} intensity={1.2} />
      <pointLight position={[-10, -10, -10]} intensity={0.5} />

      <OrbitControls
        ref={controlsRef}
        autoRotate={!prefersReducedMotion && !selectedNode}
        autoRotateSpeed={0.3}
        onStart={() => { focusTarget.current = null; }}
        enableDamping={!prefersReducedMotion}
        dampingFactor={0.05}
        enableZoom={isMapActive}
        enablePan={isMapActive}
      />

      <GraphEdgeLines
        edges={edges}
        nodeMap={nodeMap}
        selectedNodeId={selectedNode?.id}
      />

      {nodes.map((node) => (
        <GraphNodeSphere
          lite={lite}
          key={node.id}
          node={node}
          isSelected={selectedNode?.id === node.id}
          isNeighbor={neighborIds.has(node.id)}
          onClick={onNodeSelect}
        />
      ))}

      {!lite && <EffectComposer disableNormalPass>
        <Bloom
          luminanceThreshold={0.25}
          luminanceSmoothing={0.8}
          intensity={0.8}
        />
      </EffectComposer>}
    </>
  );
}

// ── Main KnowledgeMap Page ──

export function KnowledgeMap() {
  const { documents, privacyMode, closeInspector, isDocsLoading, documentsError, isModeLoading } = useUI();
  const [documentName, setDocumentName] = useState("");
  const [viewMode, setViewMode] = useState("atlas");
  const [isMapActive, setIsMapActive] = useState(false);
  const [revision, setRevision] = useState(0);
  const containerRef = useRef(null);
  const isInView = useInView(containerRef);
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
    <section className="knowledge-atlas" ref={containerRef}>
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
          isInView={isInView}
          refresh={refresh}
        />
      )}
    </section>
  );
}

// Remount only the map data and source panel when the file changes. The
// chosen view, activated 3D controls, scroll position and picker stay put.
function AtlasWorkbench({ documentName, viewMode, changeView, isMapActive, setIsMapActive, isInView, refresh }) {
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
  const [benchmark, setBenchmark] = useState(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  const links = useMemo(() => indexLinks(graphData.edges), [graphData.edges]);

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
        const res = await fetch(`${API_BASE}/map?${query}`, { signal, cache: "no-store" });
        if (!res.ok) throw new Error("Embedding atlas unavailable.");
        const json = await res.json();
        if (!Array.isArray(json.points) || !Array.isArray(json.clusters))
          throw new Error("Unexpected embedding response.");
        if (!signal.aborted) {
          setEmbeddingData(json);
          setActiveClusters(new Set(json.clusters.map((c) => c.id)));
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
        const res = await fetch(`${API_BASE}/knowledge-graph?${query}`, { signal, cache: "no-store" });
        if (res.status === 403) {
          if (!signal.aborted) setGraphError("restricted");
          return;
        }
        if (!res.ok) throw new Error("Graph unavailable");
        const data = await res.json();
        if (!Array.isArray(data.nodes) || !Array.isArray(data.edges))
          throw new Error("Unexpected graph response.");
        if (!signal.aborted) setGraphData(data);
      } catch {
        if (!signal.aborted)
          setGraphError(
            "Connect the backend to explore entities extracted from your documents.",
          );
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
  const indexed = useMemo(() => indexNodes(allNodes, links), [allNodes, links]);
  const matches = useMemo(() => searchNodes(indexed, selectedTypeFilter, nodeSearch),
    [indexed, selectedTypeFilter, nodeSearch]);
  const groupCount = Math.ceil(matches.length / GROUP_SIZE);
  const currentGroup = Math.max(0, Math.min(group, groupCount - 1));
  const offset = currentGroup * GROUP_SIZE;
  const displayedNodes = useMemo(() => layoutGroup(matches.slice(offset, offset + GROUP_SIZE), links),
    [matches, offset, links]);
  const goToGroup = (value) => {
    setSelectedNode(null);
    setGroup(value);
  };
  const filterNodes = (query, type) => {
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
      graphData.edges.filter(
        (edge) => visibleNodeMap[edge.source] && visibleNodeMap[edge.target],
      ),
    [graphData.edges, visibleNodeMap],
  );

  // Find relationships for the selected node
  const selectedNodeRelationships = useMemo(() => {
    if (!selectedNode || !graphData.edges) return [];
    return graphData.edges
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
          direction: isSource ? "outgoing" : "incoming",
          label: e.label || e.relationship || "Connected to",
        };
      })
      .filter((r) => r.targetNode !== undefined);
  }, [selectedNode, graphData.edges, nodeMap]);

  const selectNode = (node, relationship = null) => {
    setSelectedNode(node);
    setTrail((previous) =>
      previous.at(-1)?.id === node.id
        ? previous
        : [...previous, { id: node.id, label: node.label }].slice(-6),
    );
    if (relationship) resetFilters(node.id);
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
  const sourceCount = new Set(
    graphData.nodes.map((node) => node.document).filter(Boolean),
  ).size;
  const types = [...new Set(allNodes.map(node => node.type))];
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
                  All <small>{allNodes.length}</small>
                </button>
                {types.map((type) => {
                  const TypeIcon = NODE_TYPE_CONFIG[type]?.icon || FileText;
                  const count = allNodes.filter(
                    (n) => n.type === type,
                  ).length;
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
          {!isEmbedding && !loading && !error && (groupCount > 1 || nodeSearch) && (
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
                  <Canvas
                    camera={{ position: [0, 0, 3] }}
                    frameloop={isInView && visible ? "always" : "demand"}
                    gl={{ powerPreference: "low-power", antialias: true }}
                    dpr={lite ? 0.85 : [1, 1.5]}
                    fallback={
                      <div className="atlas-empty">
                        <h2>3D is unavailable on this device.</h2>
                        <button
                          className="atlas-primary"
                          onClick={() => changeView("atlas")}
                        >
                          Open connection atlas
                        </button>
                      </div>
                    }
                  >
                    {benchmark?.running && <FrameProbe run={benchmark} finish={setBenchmark} />}
                    {viewMode === "graph" ? (
                      <KnowledgeGraphScene
                        nodes={displayedNodes}
                        edges={visibleEdges}
                        nodeMap={visibleNodeMap}
                        selectedNode={selectionHidden ? null : selectedNode}
                        onNodeSelect={selectNode}
                        lite={lite}
                        isMapActive={isMapActive}
                      />
                    ) : (
                      <EmbeddingScene
                        data={embeddingData.points}
                        activeClusters={activeClusters}
                        onPointClick={handlePointClick}
                        lite={lite}
                        isMapActive={isMapActive}
                      />
                    )}
                  </Canvas>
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
            <RenderOptions lite={lite} setLite={setLite} result={benchmark} setResult={setBenchmark}
              active={visible && isInView} scene={isEmbedding ? embeddingData.points : displayedNodes} />
          )}
          <footer className="atlas-board-footer">
            <span>
              <i />{" "}
              {isEmbedding
                ? "SEMANTIC PROXIMITY ≠ A VERIFIED RELATIONSHIP"
                : graphData.passage_count
                  ? `SHOWING ${graphData.nodes.length - 1} OF ${graphData.passage_count} PASSAGES`
                  : graphData.structure_count
                    ? "Source links show containment and table order. Select a node to see the evidence."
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
              <button className="atlas-return-contents" onClick={() => setSelectedNode(null)}>Show contents</button>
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
                  onClick={() => setSelectedNode(null)}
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
                  selectedNodeRelationships.map((rel, i) => (
                    <button
                      key={i}
                      onClick={() => selectNode(rel.targetNode, rel.label)}
                    >
                      <span>
                        <small>
                          {rel.label} · {rel.direction}
                        </small>
                        <strong>{rel.targetNode.label}</strong>
                      </span>
                      <ChevronRight size={15} />
                    </button>
                  ))
                ) : (
                  <p>No relationships returned for this entity.</p>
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
              ["Other links", graphData.edges.length - graphData.structure_count],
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
