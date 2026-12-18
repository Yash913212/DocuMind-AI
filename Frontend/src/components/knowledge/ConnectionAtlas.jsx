import { useEffect, useMemo, useRef, useState } from "react";
import { Crosshair, Minus, Plus, MoveUpRight } from "lucide-react";
import { useWorkspaceMotion } from "../../context/WorkspaceMotionContext";

// Positions describe a presentation layout; only backend edges create connections.
export function ConnectionAtlas({
  nodes,
  offset = 0,
  edges,
  selectedNode,
  onSelect,
  config,
}) {
  const viewportRef = useRef(null);
  const { paused } = useWorkspaceMotion();
  const [zoom, setZoom] = useState(1);
  const layout = useMemo(() => {
    const types = [...new Set(nodes.map((node) => node.type))];
    types.sort(
      (a, b) =>
        (Object.keys(config).indexOf(a) + 1 || 99) -
        (Object.keys(config).indexOf(b) + 1 || 99),
    );
    const positions = new Map();
    let rows = 0;
    const groups = types.map((type, column) => {
      const items = nodes
        .filter((node) => node.type === type)
        .sort((a, b) => a.label.localeCompare(b.label));
      rows = Math.max(rows, items.length);
      items.forEach((node, row) =>
        positions.set(node.id, {
          x: 36 + column * 220,
          y: 92 + row * 118 + (column % 2 ? 36 : 0),
        }),
      );
      return { type, count: items.length, x: 36 + column * 220 };
    });
    return {
      groups,
      positions,
      width: Math.max(520, types.length * 220 + 36),
      height: Math.max(440, rows * 118 + 150),
    };
  }, [nodes, config]);
  const fit = () => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    setZoom(
      viewport.clientWidth < 500
        ? 1
        : Math.max(
            0.65,
            Math.min(1, (viewport.clientWidth - 20) / layout.width),
          ),
    );
    viewport.scrollTo({ left: 0, top: 0 });
  };
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const resize = new ResizeObserver(() => {
      setZoom(
        viewport.clientWidth < 500
          ? 1
          : Math.max(
              0.65,
              Math.min(1, (viewport.clientWidth - 20) / layout.width),
            ),
      );
    });
    resize.observe(viewport);
    return () => resize.disconnect();
  }, [layout.width]);
  useEffect(() => {
    const position = layout.positions.get(selectedNode?.id),
      viewport = viewportRef.current;
    if (!position || !viewport) return;
    const left = position.x * zoom,
      top = position.y * zoom;
    if (
      left < viewport.scrollLeft ||
      left + 176 * zoom > viewport.scrollLeft + viewport.clientWidth ||
      top < viewport.scrollTop ||
      top + 80 * zoom > viewport.scrollTop + viewport.clientHeight
    ) {
      viewport.scrollTo({
        left: Math.max(0, left - viewport.clientWidth / 2 + 88 * zoom),
        top: Math.max(0, top - viewport.clientHeight / 2 + 40 * zoom),
        behavior: paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
          Math.abs(top - viewport.scrollTop) > viewport.clientHeight * 2 ? "instant" : "smooth",
      });
    }
  }, [selectedNode?.id, layout, zoom, paused]);
  const neighborIds = useMemo(
    () =>
      new Set(
        edges.flatMap((edge) =>
          edge.source === selectedNode?.id
            ? [edge.target]
            : edge.target === selectedNode?.id
              ? [edge.source]
              : [],
        ),
      ),
    [edges, selectedNode],
  );
  return (
    <div className="atlas-diagram">
      <div
        ref={viewportRef}
        className="atlas-viewport"
        tabIndex={0}
        aria-label="Connection diagram. Scroll to explore; select an entity to read its sources."
      >
        <div
          style={{
            width: layout.width * zoom,
            height: layout.height * zoom,
            minWidth: "100%",
          }}
        >
          <div
            className="atlas-plane"
            style={{
              width: layout.width,
              height: layout.height,
              transform: `scale(${zoom})`,
            }}
          >
            {layout.groups.map((group) => (
              <div
                className="atlas-lane"
                key={group.type}
                style={{ left: group.x, height: layout.height - 35 }}
              >
                <span>
                  {config[group.type]?.label || group.type}
                  <small>{String(group.count).padStart(2, "0")}</small>
                </span>
              </div>
            ))}
            <svg
              className="atlas-wires"
              width={layout.width}
              height={layout.height}
              aria-hidden="true"
            >
              <defs>
                <marker
                  id="atlas-arrow"
                  viewBox="0 0 8 8"
                  refX="7"
                  refY="4"
                  markerWidth="5"
                  markerHeight="5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 8 4 L 0 8" fill="currentColor" />
                </marker>
              </defs>
              {edges.map((edge, index) => {
                const a = layout.positions.get(edge.source),
                  b = layout.positions.get(edge.target);
                if (!a || !b) return null;
                const sameLane = a.x === b.x,
                  forwards = b.x > a.x;
                const x1 = a.x + (forwards || sameLane ? 176 : 0),
                  x2 = b.x + (forwards ? 0 : 176),
                  y1 = a.y + 34,
                  y2 = b.y + 34;
                const bend = sameLane
                  ? 65
                  : Math.max(45, Math.abs(x2 - x1) * 0.45);
                const channel = layout.height - 65 + (index % 3) * 16;
                const direction = forwards ? 1 : -1;
                const d =
                  edge.source === edge.target
                    ? `M${x1},${y1} C${x1 + 65},${y1 - 55} ${x1 + 65},${y1 + 55} ${x1},${y1 + 14}`
                    : Math.abs(x2 - x1) > 240
                      ? `M${x1},${y1} C${x1 + 30 * direction},${y1} ${x1 + 30 * direction},${channel} ${x1 + 70 * direction},${channel} L${x2 - 70 * direction},${channel} C${x2 - 30 * direction},${channel} ${x2 - 30 * direction},${y2} ${x2},${y2}`
                      : `M${x1},${y1} C${x1 + (forwards || sameLane ? bend : -bend)},${y1} ${x2 + (forwards ? -bend : bend)},${y2} ${x2},${y2}`;
                const active =
                  edge.source === selectedNode?.id ||
                  edge.target === selectedNode?.id;
                return (
                  <path
                    key={`${edge.source}-${edge.target}-${index}`}
                    d={d}
                    className={active ? "atlas-wire active" : "atlas-wire"}
                    markerEnd="url(#atlas-arrow)"
                  />
                );
              })}
            </svg>
            {nodes.map((node, index) => {
              const position = layout.positions.get(node.id),
                type = config[node.type] || config.component,
                Icon = type.icon;
              return (
                <button
                  key={node.id}
                  className={`atlas-entity ${selectedNode?.id === node.id ? "selected" : ""} ${neighborIds.has(node.id) ? "neighbor" : ""}`}
                  style={{
                    left: position.x,
                    top: position.y,
                    "--entity-delay": `${Math.floor(position.y / 118) * 30}ms`,
                  }}
                  data-reveal-card={position.y < 620 && position.x < 1350 ? "" : undefined}
                  aria-pressed={selectedNode?.id === node.id}
                  onClick={() => onSelect(node)}
                  aria-description={node.document || undefined}
                >
                  <span className="atlas-entity-port" />
                  <span className="atlas-entity-code">
                    <Icon size={13} />
                    {String(offset + index + 1).padStart(3, "0")}
                    <MoveUpRight size={12} />
                  </span>
                  <strong>{node.label}</strong>
                  <span className="atlas-entity-port end" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className="atlas-zoom">
        <button
          onClick={() =>
            setZoom((v) => Math.max(0.45, Math.round((v - 0.15) * 100) / 100))
          }
          disabled={zoom <= 0.45}
          aria-label="Zoom out"
        >
          <Minus size={15} />
        </button>
        <output aria-label="Diagram zoom">{Math.round(zoom * 100)}%</output>
        <button
          onClick={() =>
            setZoom((v) => Math.min(1.8, Math.round((v + 0.15) * 100) / 100))
          }
          disabled={zoom >= 1.8}
          aria-label="Zoom in"
        >
          <Plus size={15} />
        </button>
        <button onClick={fit} aria-label="Reset diagram view">
          <Crosshair size={15} />
        </button>
      </div>
    </div>
  );
}
