// Graph type definitions for pdl-lt-wbgraph-v2

import * as d3 from 'd3';

export type RelationType = 'compound' | 'derivative' | 'family' | 'etymology';

export type NodeRole = 'source' | 'target' | 'bidirectional';

export type LayoutType = 'force' | 'radial';

export type GraphThemeName = 'green' | 'cosmic' | 'monochrome';

export interface GraphNode extends d3.SimulationNodeDatum {
  id: string;
  label: string;
  role: NodeRole;
  degree: number;
  // d3 simulation fields (optional, set by simulation)
  x?: number;
  y?: number;
  fx?: number | null;
  fy?: number | null;
}

export interface GraphEdge extends d3.SimulationLinkDatum<GraphNode> {
  source: string | GraphNode;
  target: string | GraphNode;
  type: RelationType;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface RelationConfig {
  compound: boolean;
  derivative: boolean;
  family: boolean;
  etymology: boolean;
}

export const defaultRelationConfig: RelationConfig = {
  compound: true,
  derivative: true,
  family: true,
  etymology: true,
};

export interface GraphDisplayConfig {
  showLabels: boolean;
  showEdgeLabels: boolean;
  minDegree: number;
  activeRelations: Set<RelationType>;
  layout: LayoutType;
  theme: GraphThemeName;
}

export const defaultDisplayConfig: GraphDisplayConfig = {
  showLabels: true,
  showEdgeLabels: false,
  minDegree: 1,
  activeRelations: new Set(['compound', 'derivative', 'family', 'etymology']),
  layout: 'force',
  theme: 'green',
};

export interface ParsedFileInfo {
  filename: string;
  edgeCount: number;
  nodeCount: number;
  error?: string;
}

export interface ImportResult {
  data: GraphData;
  fileInfos: ParsedFileInfo[];
  totalNodes: number;
  totalEdges: number;
}
