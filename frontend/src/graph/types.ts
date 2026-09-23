// Client-seitige Graphtypen.
//
// Getrennt von api/types.ts, weil GraphNode hier d3.SimulationNodeDatum
// erweitert: Wer nur die API-Formen braucht, soll nicht @types/d3 mitziehen.

import type * as d3 from 'd3';
import type { ApiEdge, ApiNode, NodeRole, RelationType } from '../api/types';

export type { NodeRole, RelationType };
export { RELATION_TYPES } from '../api/types';

export type LayoutType = 'force' | 'radial';
export type GraphThemeName = 'green' | 'cosmic' | 'monochrome';

export interface GraphNode extends ApiNode, d3.SimulationNodeDatum {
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
  activeRelations: new Set<RelationType>(['compound', 'derivative', 'family', 'etymology']),
  layout: 'force',
  theme: 'green',
};

export function fromApi(nodes: ApiNode[], edges: ApiEdge[]): GraphData {
  return {
    nodes: nodes.map((n) => ({ ...n })),
    edges: edges.map((e) => ({ ...e })),
  };
}

/** Kanten-Endpunkt als id — d3 ersetzt die Strings während der Simulation
 *  durch die Knotenobjekte selbst. */
export function endpointId(endpoint: string | GraphNode): string {
  return typeof endpoint === 'string' ? endpoint : endpoint.id;
}
