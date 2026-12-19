import { useEffect, useMemo, useRef, useState } from "react";
import { frameStats } from "../../utils/atlasNavigation";
import { CLUSTER_COLORS, NODE_TYPE_CONFIG } from "./atlasTheme";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { EffectComposer, Bloom } from "@react-three/postprocessing";
import * as THREE from "three";

// Mounted only for an explicit measurement. Ignore the first half second
// of shader setup and count actual canvas frames, not unrelated UI paints.
function FrameProbe({ run, finish }) {
  const samples = useRef({ previous: null, durations: [], done: false });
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
      finish(current => current === run ? { ...run, running: false, stats } : current);
    }
  });
  return null;
}

function InstancedPoints({ lite, data, activeClusters, onClick }) {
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
    invalidate();
  }, [data, activeClusters, dummy, color, invalidate]);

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
    const step = motion ? 1 - Math.exp(-Math.min(delta, 0.05) * 5) : 1;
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
        autoRotate={motion && !selectedNode}
        autoRotateSpeed={0.3}
        onStart={() => { focusTarget.current = null; }}
        enableDamping={motion}
        dampingFactor={0.05}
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

export default function SpatialAtlas({
  viewMode, changeView, active, motion, lite, benchmark, setBenchmark,
  displayedNodes, visibleEdges, visibleNodeMap, selectedNode, selectNode,
  points, activeClusters, handlePointClick,
}) {
  return (
    <Canvas
      className="atlas-canvas"
      camera={{ position: [0, 0, 3] }}
      frameloop={active && (benchmark?.running || (motion && (viewMode !== "graph" || !selectedNode))) ? "always" : "demand"}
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
          selectedNode={selectedNode}
          onNodeSelect={selectNode}
          lite={lite}
          motion={motion}
        />
      ) : (
        <EmbeddingScene
          data={points}
          activeClusters={activeClusters}
          onPointClick={handlePointClick}
          lite={lite}
          motion={motion}
        />
      )}
    </Canvas>
  );
}
