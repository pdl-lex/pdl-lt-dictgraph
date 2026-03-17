// Central graph state management hook

import { useState, useCallback, useMemo } from 'react';
import {
  GraphData,
  GraphEdge,
  GraphDisplayConfig,
  defaultDisplayConfig,
  RelationType,
  GraphThemeName,
  LayoutType,
} from '../types/graph';

function resolveId(endpoint: GraphEdge['source']): string {
  if (typeof endpoint === 'string') return endpoint;
  if (typeof endpoint === 'number') return String(endpoint);
  return endpoint.id;
}

export function useGraphState() {
  const [graphData, setGraphData] = useState<GraphData>({ nodes: [], edges: [] });
  const [displayConfig, setDisplayConfig] = useState<GraphDisplayConfig>(defaultDisplayConfig);

  const filteredData = useMemo((): GraphData => {
    const { minDegree, activeRelations } = displayConfig;

    const filteredEdges = graphData.edges.filter((e) =>
      activeRelations.has(e.type as RelationType)
    );

    const degreeMap = new Map<string, number>();
    for (const edge of filteredEdges) {
      const src = resolveId(edge.source);
      const tgt = resolveId(edge.target);
      degreeMap.set(src, (degreeMap.get(src) ?? 0) + 1);
      degreeMap.set(tgt, (degreeMap.get(tgt) ?? 0) + 1);
    }

    const filteredNodes = graphData.nodes.filter(
      (n) => (degreeMap.get(n.id) ?? 0) >= minDegree
    );

    const nodeIdSet = new Set(filteredNodes.map((n) => n.id));
    const finalEdges = filteredEdges.filter((e) => {
      const src = resolveId(e.source);
      const tgt = resolveId(e.target);
      return nodeIdSet.has(src) && nodeIdSet.has(tgt);
    });

    return { nodes: filteredNodes, edges: finalEdges };
  }, [graphData, displayConfig]);

  const stats = useMemo(
    () => ({
      totalNodes: graphData.nodes.length,
      totalEdges: graphData.edges.length,
      filteredNodes: filteredData.nodes.length,
      filteredEdges: filteredData.edges.length,
    }),
    [graphData, filteredData]
  );

  const updateTheme = useCallback((theme: GraphThemeName) => {
    setDisplayConfig((prev) => ({ ...prev, theme }));
  }, []);

  const updateLayout = useCallback((layout: LayoutType) => {
    setDisplayConfig((prev) => ({ ...prev, layout }));
  }, []);

  const toggleRelation = useCallback((type: RelationType) => {
    setDisplayConfig((prev) => {
      const next = new Set(prev.activeRelations);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return { ...prev, activeRelations: next };
    });
  }, []);

  const updateMinDegree = useCallback((val: number) => {
    setDisplayConfig((prev) => ({ ...prev, minDegree: val }));
  }, []);

  const toggleLabels = useCallback(() => {
    setDisplayConfig((prev) => ({ ...prev, showLabels: !prev.showLabels }));
  }, []);

  const toggleEdgeLabels = useCallback(() => {
    setDisplayConfig((prev) => ({ ...prev, showEdgeLabels: !prev.showEdgeLabels }));
  }, []);

  const resetGraph = useCallback(() => {
    setGraphData({ nodes: [], edges: [] });
    setDisplayConfig(defaultDisplayConfig);
  }, []);

  return {
    graphData,
    setGraphData,
    displayConfig,
    filteredData,
    stats,
    updateTheme,
    updateLayout,
    toggleRelation,
    updateMinDegree,
    toggleLabels,
    toggleEdgeLabels,
    resetGraph,
  };
}
