export const GROUP_SIZE = 60;

export function indexLinks(edges) {
  const links = new Map();
  for (const { source, target } of edges) {
    if (!links.has(source)) links.set(source, new Set());
    if (!links.has(target)) links.set(target, new Set());
    links.get(source).add(target);
    links.get(target).add(source);
  }
  return links;
}

// Keep connected entities together across group boundaries wherever possible.
// Small maps retain their original numbering and layout.
export function indexNodes(nodes, links) {
  const remaining = new Map(nodes.map(node => [node.id, node]));
  const ordered = [];
  for (const start of nodes) {
    if (!remaining.has(start.id)) continue;
    const queue = [start];
    remaining.delete(start.id);
    for (const node of queue) {
      ordered.push({
        node,
        text: [node.label, node.document, node.details].join(" ").toLowerCase(),
      });
      if (nodes.length <= GROUP_SIZE) continue;
      for (const id of links.get(node.id) || []) {
        if (remaining.has(id)) {
          queue.push(remaining.get(id));
          remaining.delete(id);
        }
      }
    }
  }
  return ordered;
}

export function searchNodes(index, type, query) {
  const term = query.trim().toLowerCase();
  return index.filter(({ node, text }) =>
    (type === "all" || node.type === type) && text.includes(term)
  ).map(({ node }) => node);
}

export function groupFor(nodes, id) {
  return Math.max(0, Math.floor(nodes.findIndex(node => node.id === id) / GROUP_SIZE));
}

export function nextMatch(nodes, currentId, backwards) {
  const index = nodes.findIndex(node => node.id === currentId);
  if (index < 0) return backwards ? nodes.at(-1) : nodes[0];
  return nodes[(index + (backwards ? -1 : 1) + nodes.length) % nodes.length];
}

export function frameStats(durations) {
  if (!durations.length) return null;
  const sorted = [...durations].sort((a, b) => a - b);
  return {
    fps: Math.round(1000 * sorted.length / sorted.reduce((sum, ms) => sum + ms, 0)),
    p95: Math.round(sorted[Math.ceil(sorted.length * 0.95) - 1]),
    slow: Math.round(100 * sorted.filter(ms => ms > 1000 / 30).length / sorted.length),
  };
}

// Recompute positions for the visible group. A slice of the full graph's
// circle would place consecutive entities almost on top of each other.
export function layoutGroup(rawNodes, links) {
  if (rawNodes.length > 20) {
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    return rawNodes.map((node, index) => {
      const y = 1 - (2 * index + 1) / rawNodes.length;
      const radius = Math.sqrt(1 - y * y);
      const angle = index * goldenAngle;
      return { ...node, x: radius * Math.cos(angle), y, z: radius * Math.sin(angle) };
    });
  }

  const compNodes = rawNodes.filter((n) => n.type === "component");
  const otherNodes = rawNodes.filter((n) => n.type !== "component");

  const positions = new Map();

  // 1. Arrange components on an inner sphere / circle
  compNodes.forEach((node, i) => {
    const angle = (i / Math.max(compNodes.length, 1)) * Math.PI * 2;
    const radius = 0.8 + (i % 2) * 0.2;
    const x = Math.cos(angle) * radius;
    const y = ((i % 3) - 1) * 0.3;
    const z = Math.sin(angle) * radius;
    const pNode = { ...node, x, y, z };
    positions.set(node.id, pNode);
  });

  // 2. Position other entities connected to components or in outer ring
  otherNodes.forEach((node, i) => {
    const parentId = links.get(node.id)?.values().next().value;
    const parent = positions.get(parentId);

    let x, y, z;
    if (parent) {
      // Orbit around parent component
      const subAngle = (i * 1.618) % (Math.PI * 2);
      const subDist = 0.5 + (i % 3) * 0.15;
      x = parent.x + Math.cos(subAngle) * subDist;
      y = parent.y + (i % 2 === 0 ? 0.35 : -0.35);
      z = parent.z + Math.sin(subAngle) * subDist;
    } else {
      // Outer spherical distribution
      const phi = Math.acos(-1 + (2 * i) / Math.max(otherNodes.length, 1));
      const theta = Math.sqrt(otherNodes.length * Math.PI) * phi;
      const r = 1.6;
      x = r * Math.cos(theta) * Math.sin(phi);
      y = r * Math.sin(theta) * Math.sin(phi);
      z = r * Math.cos(phi);
    }

    const pNode = { ...node, x, y, z };
    positions.set(node.id, pNode);
  });

  return rawNodes.map(node => positions.get(node.id));
}

// React only sees a change when sustained frame loss warrants a cheaper view.
// A single slow frame (shader compilation, resizing) should never switch modes.
export function renderAdvice(durations, lite) {
  if (durations.length < 3 || durations.reduce((a, b) => a + b, 0) < 1500) return null;
  const threshold = lite ? 60 : 34;
  if (durations.filter(d => d > threshold).length < durations.length * 0.65) return null;
  return lite ? "manual" : "light";
}

export function isSourceLink(edge) {
  return ["CONTAINS", "NEXT_TABLE"].includes(edge.relationship);
}
// A focused group always retains the anchor, even for hubs with hundreds of links.
export function neighborhood(nodes, links, id, group = 0) {
  const anchor = nodes[id];
  if (!anchor) return [];
  const start = group * (GROUP_SIZE - 1);
  const neighbors = [...(links.get(id) || [])].slice(start, start + GROUP_SIZE - 1);
  return [anchor, ...neighbors.map(key => nodes[key]).filter(Boolean)];
}

// Keep the selected entity at the camera target. Distribute its direct
// connections over rings, so the nearest neighbor cannot cover the hub.
export function focusLayout(nodes) {
  const total = nodes.length - 1;
  return nodes.map((node, i) => {
    if (!i) return { ...node, x: 0, y: 0, z: 0 };
    const start = i <= 10 ? 0 : i <= 30 ? 10 : 30;
    const size = Math.min(total - start, start === 0 ? 10 : start === 10 ? 20 : 29);
    const angle = (2 * Math.PI * (i - start - 1)) / size + start * 0.08;
    const radius = total <= 10 ? 1 : start === 0 ? 0.52 : start === 10 ? 0.94 : 1.34;
    return { ...node, x: radius * Math.cos(angle), y: radius * Math.sin(angle), z: 0.12 * Math.sin(3 * angle) };
  });
}

// A display-only layout. The original projection and source records stay intact.
export function separateClusters(points) {
  const groups = new Map();
  for (const point of points) {
    if (!groups.has(point.cluster)) groups.set(point.cluster, []);
    groups.get(point.cluster).push(point);
  }
  const positions = new Map();
  const count = groups.size;
  let index = 0;
  for (const members of groups.values()) {
    const angle = index++ * Math.PI * 2 / count;
    const radius = count === 1 ? 0 : 1.16;
    const size = count === 1 ? 1.2 : Math.min(0.66, 0.95 * Math.sin(Math.PI / count));
    members.forEach((point, i) => {
      const y = 1 - 2 * (i + 0.5) / members.length;
      const ring = Math.sqrt(1 - y * y) * size;
      const turn = i * Math.PI * (3 - Math.sqrt(5));
      positions.set(point, {
        ...point,
        x: radius * Math.cos(angle) + ring * Math.cos(turn),
        y: radius * Math.sin(angle) + y * size,
        z: ring * Math.sin(turn),
      });
    });
  }
  return points.map(point => positions.get(point));
}
