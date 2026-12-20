import { AlertTriangle, FileCode, FileText, Layers, Table2, Wrench, Zap } from "lucide-react";

export const CLUSTER_COLORS = [
  "#e10600", // Signal Red
  "#c0c0c0", // Moonlit Silver
  "#ffffff", // Luminous White
  "#ff453a", // Vivid Coral Red
  "#9c9ca3", // Muted Silver
];

export const NODE_TYPE_CONFIG = {
  Document: { color: "#ed483e", label: "Document", icon: FileText, radius: 0.15 },
  Sheet: { color: "#f99769", label: "Sheet", icon: Layers, radius: 0.12 },
  Page: { color: "#f99769", label: "Page", icon: Layers, radius: 0.12 },
  field: { color: "#83d9bb", label: "Column", icon: Table2, radius: 0.105 },
  concept: { color: "#8ad7e9", label: "Concept", icon: Layers, radius: 0.115 },
  definition: { color: "#deb8f4", label: "Definition", icon: FileText, radius: 0.09 },
  standard: { color: "#e4cd89", label: "Standard", icon: FileCode, radius: 0.1 },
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
