import { useEffect, useMemo, useRef, useState } from "react";
import { frameStats, renderAdvice } from "../../utils/atlasNavigation";
import { CLUSTER_COLORS, NODE_TYPE_CONFIG } from "./atlasTheme";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { EffectComposer, Bloom } from "@react-three/postprocessing";
import * as THREE from "three";

function AdaptiveProbe({ lite, adapt }) {
  const windowRef = useRef({ previous: null, durations: [], elapsed: 0 });
  useFrame(() => {
    const sample = windowRef.current;
    const now = performance.now();
    if (sample.previous !== null) {
      sample.elapsed += now - sample.previous;
      sample.durations.push(now - sample.previous);
    }
    sample.previous = now;
    if (sample.durations.length < 3) return;
    if (sample.elapsed < 1500) return;
    sample.elapsed = 0;
    const advice = renderAdvice(sample.durations, lite);
    sample.durations.length = 0;
    if (advice) adapt(advice);
  });
  return null;
}

// Mounted only for an explicit measurement. Ignore the first half second
// of shader setup and count actual canvas frames, not unrelated UI paints.
function FrameProbe({ run, finish }) {
  const samples = useRef({ previous: null, durations: [], browser: [], done: false });
  useEffect(() => {
    let id, previous;
    const compare = now => {
      if (now >= run.start + 500) {
        if (previous !== undefined) samples.current.browser.push(now - previous);
        previous = now;
      }
      id = requestAnimationFrame(compare);
    };
    id = requestAnimationFrame(compare);
    return () => cancelAnimationFrame(id);
  }, [run]);
  useFrame(() => {
    const now = performance.now();
    const sample = samples.current;
    if (sample.done || now < run.start + 500) return;
    if (sample.previous !== null) sample.durations.push(now - sample.previous);
    else sample.start = now;
    sample.previous = now;
    if (now - sample.start >= 5000) {
      sample.done = true;
      const stats = frameStats(sample.durations);
      const browser = frameStats(sample.browser);
      finish(current => current === run ? { ...run, running: false, stats, browser } : current);
    }
  });
  return null;
}

function InstancedPoints({ lite, data, activeClusters, onClick, describe, spread }) {
  const invalidate = useThree(state => state.invalidate);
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
      dummy.scale.setScalar(spread ? 0.55 : 1);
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

    meshRef.current.computeBoundingSphere();
    meshRef.current.instanceMatrix.needsUpdate = true;
    meshRef.current.instanceColor.needsUpdate = true;
    invalidate();
  }, [data, activeClusters, dummy, color, invalidate, spread]);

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
    invalidate();
  };

  const handleClick = (e) => {
    if (e.instanceId !== undefined && e.delta < 5) {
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
        const point = data[event.instanceId];
        if (point) describe(event, "Cluster " + point.cluster + " · Point " + (event.instanceId + 1));
      }}
      onPointerOut={() => { highlight(null); describe(); }}
      onClick={handleClick}
    >
      <sphereGeometry args={[0.08, lite ? 8 : 16, lite ? 8 : 16]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

function EmbeddingScene({
  describe, spread,
  data,
  activeClusters,
  onPointClick,
  motion,
  lite,
}) {
  const controlsRef = useRef();
  const [isInteracting, setIsInteracting] = useState(false);
  const idleTimeout = useRef(null);

  useEffect(() => () => clearTimeout(idleTimeout.current), []);

  return (
    <>
      <OrbitControls
        ref={controlsRef}
        autoRotate={motion && !isInteracting}
        autoRotateSpeed={0.5}
        onStart={() => {
          clearTimeout(idleTimeout.current);
          setIsInteracting(true);
        }}
        onEnd={() => {
          clearTimeout(idleTimeout.current);
          idleTimeout.current = setTimeout(() => setIsInteracting(false), 3000);
        }}
        enableDamping={motion}
        dampingFactor={0.05}
      />
      <InstancedPoints
        describe={describe} spread={spread}
        lite={lite}
        data={data}
        activeClusters={activeClusters}
        onClick={onPointClick}
      />
      {!lite && <EffectComposer multisampling={0} disableNormalPass>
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

    const connectedColor = new THREE.Color("#ff735c");
    const normalColor = new THREE.Color(selectedNodeId ? "#33373b" : "#76818a");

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
        opacity={selectedNodeId ? 0.94 : 0.58}
        linewidth={1.5}
      />
    </lineSegments>
  );
}

// Keep a single draw call for the group, including hover and selection.
function GraphNodes({ lite, nodes, selectedId, neighborIds, onClick, onHover, describe }) {
  const mesh = useRef(null);
  const invalidate = useThree(state => state.invalidate);
  const colors = useMemo(() => nodes.map(node => {
    const config = NODE_TYPE_CONFIG[node.type] || NODE_TYPE_CONFIG.component;
    return new THREE.Color(config.color).multiplyScalar(
      node.id === selectedId ? 1.65 : neighborIds.has(node.id) ? 1.25 : selectedId ? 0.13 : 0.9);
  }), [nodes, selectedId, neighborIds]);
  useEffect(() => {
    const target = mesh.current;
    if (!target || !nodes.length) return;
    const transform = new THREE.Object3D();
    nodes.forEach((node, index) => {
      const config = NODE_TYPE_CONFIG[node.type] || NODE_TYPE_CONFIG.component;
      const scale = node.id === selectedId ? 1.4 : neighborIds.has(node.id) ? 1.15 : 1;
      transform.position.set(node.x, node.y, node.z);
      transform.scale.setScalar(config.radius * scale);
      transform.updateMatrix();
      target.setMatrixAt(index, transform.matrix);
      target.setColorAt(index, colors[index]);
    });
    target.instanceMatrix.needsUpdate = true;
    target.instanceColor.needsUpdate = true;
    target.computeBoundingSphere();
    invalidate();
  }, [nodes, colors, neighborIds, selectedId, invalidate]);

  const selected = nodes.find(node => node.id === selectedId);
  const radius = selected && (NODE_TYPE_CONFIG[selected.type] || NODE_TYPE_CONFIG.component).radius;
  return <>
    <instancedMesh ref={mesh} args={[null, null, nodes.length]}
      onPointerMove={event => {
        event.stopPropagation();
        const node = nodes[event.instanceId];
        if (node && !event.buttons) {
          onHover(node.id);
          describe(event, node.label);
        }
      }}
      onPointerOut={() => { onHover(null); describe(); }}
      onClick={event => {
        event.stopPropagation();
        if (nodes[event.instanceId] && event.delta < 5) onClick(nodes[event.instanceId]);
      }}>
      <sphereGeometry args={[1, lite ? 8 : 14, lite ? 8 : 14]} />
      <meshLambertMaterial toneMapped={false} />
    </instancedMesh>
    {selected && <mesh position={[selected.x, selected.y, selected.z]}>
      <ringGeometry args={[radius * 1.8, radius * 2.1, 32]} />
      <meshBasicMaterial color="#e10600" side={THREE.DoubleSide} transparent opacity={0.8} />
    </mesh>}
  </>;
}

function KnowledgeGraphScene({
  describe,
  nodes,
  edges,
  nodeMap,
  selectedNode,
  onNodeSelect,
  motion,
  lite,
}) {
  const controlsRef = useRef();

  const invalidate = useThree(state => state.invalidate);
  const focusTarget = useRef(null);
  const { center, cameraTarget } = useMemo(() => {
    const node = nodeMap[selectedNode?.id];
    const center = node ? new THREE.Vector3(node.x, node.y, node.z) : new THREE.Vector3();
    const offset = node ? new THREE.Vector3(0, 0.25, 2.6) : new THREE.Vector3(0, 0, 3);
    return { center, cameraTarget: center.clone().add(offset) };
  }, [selectedNode, nodeMap]);
  useEffect(() => {
    focusTarget.current = center;
    invalidate();
  }, [center, invalidate]);
  useFrame(({ camera }, delta) => {
    const target = focusTarget.current,
      controls = controlsRef.current;
    if (!target || !controls) return;
    const step = motion && delta < 0.15 ? 1 - Math.exp(-delta * 5) : 1;
    controls.target.lerp(target, step);
    camera.position.lerp(cameraTarget, step);
    controls.update();
    // An orbiting camera moves around the origin, so compare radius on reset.
    const distance = selectedNode ? camera.position.distanceTo(cameraTarget)
      : Math.abs(camera.position.length() - cameraTarget.length());
    if (distance < 0.01 && controls.target.distanceTo(target) < 0.01)
      focusTarget.current = null;
    else invalidate();
  });

  // Preview one hop without moving the camera or changing the reading pane.
  const [hoverId, setHoverId] = useState(null);
  const highlightId = nodeMap[hoverId] ? hoverId : selectedNode?.id;
  // Set of neighbor node IDs
  const neighborIds = useMemo(() => {
    if (!highlightId) return new Set();
    const set = new Set();
    edges.forEach((e) => {
      if (e.source === highlightId) set.add(e.target);
      if (e.target === highlightId) set.add(e.source);
    });
    return set;
  }, [highlightId, edges]);

  return (
    <>
      <ambientLight intensity={1.35} />
      <directionalLight position={[3, 5, 4]} intensity={1.15} />

      <OrbitControls
        ref={controlsRef}
        autoRotate={motion && !selectedNode && !hoverId}
        autoRotateSpeed={0.3}
        onStart={() => { focusTarget.current = null; }}
        enableDamping={motion}
        dampingFactor={0.05}
      />

      <GraphEdgeLines
        edges={edges}
        nodeMap={nodeMap}
        selectedNodeId={highlightId}
      />

      <GraphNodes lite={lite} nodes={nodes} selectedId={highlightId} onHover={setHoverId} describe={describe}
        neighborIds={neighborIds} onClick={onNodeSelect} />

      {!lite && <EffectComposer multisampling={0} disableNormalPass>
        <Bloom
          luminanceThreshold={0.25}
          luminanceSmoothing={0.8}
          intensity={0.8}
        />
      </EffectComposer>}
    </>
  );
}

export default function SpatialAtlas({
  viewMode, changeView, active, motion, lite, benchmark, setBenchmark, adapt,
  displayedNodes, visibleEdges, visibleNodeMap, selectedNode, selectNode,
  points, activeClusters, handlePointClick, spread,
}) {
  const tip = useRef(null);
  function describe(event, text) {
    const label = tip.current;
    if (!label) return;
    if (!event || event.pointerType === "touch" || !text) {
      label.hidden = true;
      return;
    }
    const box = label.parentElement.getBoundingClientRect();
    if (label.textContent !== text) label.textContent = text;
    label.hidden = false;
    const x = Math.max(8, Math.min(event.clientX - box.left + 12, box.width - label.offsetWidth - 8));
    const y = Math.max(8, Math.min(event.clientY - box.top - label.offsetHeight - 12, box.height - label.offsetHeight - 8));
    label.style.transform = "translate3d(" + x + "px," + y + "px,0)";
  }
  useEffect(() => { if (tip.current) tip.current.hidden = true; }, [displayedNodes, points, viewMode, active]);
  const rotating = motion && (viewMode !== "graph" || !selectedNode);
  return (
    <>
    <Canvas
      className="atlas-canvas"
      camera={{ position: [0, 0, 3] }}
      frameloop={active && (benchmark?.running || rotating) ? "always" : "demand"}
      gl={{ powerPreference: "default", antialias: false }}
      dpr={lite ? 0.8 : [1, 1.25]}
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
      {rotating && !benchmark?.running && adapt && <AdaptiveProbe key={String(lite)} lite={lite} adapt={adapt} />}
      {benchmark?.running && <FrameProbe run={benchmark} finish={setBenchmark} />}
      {viewMode === "graph" ? (
        <KnowledgeGraphScene
          describe={describe}
          nodes={displayedNodes}
          edges={visibleEdges}
          nodeMap={visibleNodeMap}
          selectedNode={selectedNode}
          onNodeSelect={selectNode}
          lite={lite}
          motion={motion}
        />
      ) : (
        <EmbeddingScene
          describe={describe} spread={spread}
          data={points}
          activeClusters={activeClusters}
          onPointClick={handlePointClick}
          lite={lite}
          motion={motion}
        />
      )}
    </Canvas>
    <span ref={tip} hidden aria-hidden="true" className="atlas-hover-label" />
    </>
  );
}
