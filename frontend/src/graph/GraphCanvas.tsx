// Die Zeichenfläche: D3-Kräftesimulation in ein SVG.
//
// Übernommen aus dem früheren GraphPanel.tsx (Zeilen 133–463) — der Kern hing
// nie an Mantine, nur seine Hülle. Eine Änderung gegenüber der Vorlage:
//
// Dort riss die Simulation bei **jeder** Änderung von `displayConfig` komplett
// ab (`svg.selectAll('*').remove()`, Abhängigkeiten [data, dimensions,
// displayConfig, gTheme]). Ein Häkchen für Knotenbeschriftungen startete den
// Kräftelauf neu und würfelte das Bild um. Reine Darstellungsschalter
// (Beschriftungen) wirken jetzt inkrementell; neu aufgebaut wird nur, wenn
// sich Daten, Größe, Anordnung oder Farbschema ändern.

import { useCallback, useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import * as d3 from 'd3';
import { getTheme } from './graphThemes';
import { RELATION_TYPES, endpointId, type GraphData, type GraphDisplayConfig, type GraphEdge, type GraphNode } from './types';

export interface GraphCanvasHandle {
  resetView: () => void;
  centerGraph: () => void;
  focusNode: (nodeId: string) => void;
  exportSVG: (filename: string) => void;
  exportPNG: (width: number, height: number, filename: string) => void;
}

interface Props {
  data: GraphData;
  config: GraphDisplayConfig;
  ref?: Ref<GraphCanvasHandle>;
}

const radiusOf = (d: GraphNode) => Math.max(6, Math.min(20, 4 + d.degree * 2));

export function GraphCanvas({ data, config, ref }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const simulationRef = useRef<d3.Simulation<GraphNode, GraphEdge> | null>(null);
  const livePositions = useRef(new Map<string, { x: number; y: number }>());
  const sizeRef = useRef({ width: 800, height: 600 });

  const theme = getTheme(config.theme);
  const { layout } = config;

  // ── Größe ───────────────────────────────────────────────────────────────
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      const { width, height } = el.getBoundingClientRect();
      const next = { width: Math.max(width, 100), height: Math.max(height, 200) };
      sizeRef.current = next;
      const svg = svgRef.current;
      if (svg) {
        svg.setAttribute('width', String(next.width));
        svg.setAttribute('height', String(next.height));
      }
      // Die Kräfte hängen an der Mitte — ohne Nachführen wandert der Graph
      // beim Verkleinern aus dem Bild.
      const simulation = simulationRef.current;
      const center = simulation?.force<d3.ForceCenter<GraphNode>>('center');
      if (center) {
        center.x(next.width / 2).y(next.height / 2);
        simulation?.alpha(0.15).restart();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // ── Bedienung von außen ─────────────────────────────────────────────────
  const resetView = useCallback(() => {
    if (!svgRef.current || !zoomRef.current) return;
    d3.select(svgRef.current).transition().duration(600)
      .call(zoomRef.current.transform, d3.zoomIdentity);
  }, []);

  const centerGraph = useCallback(() => {
    if (!svgRef.current || !zoomRef.current) return;
    const svg = d3.select(svgRef.current);
    const bounds = (svg.select('g.zoom-container').node() as SVGGElement | null)?.getBBox();
    if (!bounds || bounds.width === 0) return;
    const { width, height } = sizeRef.current;
    const scale = 0.85 / Math.max(bounds.width / width, bounds.height / height);
    const tx = width / 2 - scale * (bounds.x + bounds.width / 2);
    const ty = height / 2 - scale * (bounds.y + bounds.height / 2);
    svg.transition().duration(600)
      .call(zoomRef.current.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
  }, []);

  const focusNode = useCallback((nodeId: string) => {
    const pos = livePositions.current.get(nodeId);
    if (!pos || !svgRef.current || !zoomRef.current) return;
    const { width, height } = sizeRef.current;
    const scale = 3;
    d3.select(svgRef.current).transition().duration(700)
      .call(zoomRef.current.transform,
        d3.zoomIdentity.translate(width / 2 - scale * pos.x, height / 2 - scale * pos.y).scale(scale));
    d3.select(svgRef.current)
      .selectAll<SVGCircleElement, GraphNode>('g.nodes circle')
      .filter((d) => d.id === nodeId)
      .raise()
      .transition().duration(150)
      .attr('stroke', theme.highlightColor).attr('stroke-width', 5)
      .transition().duration(1200)
      .attr('stroke', theme.nodeStroke).attr('stroke-width', 1.5);
  }, [theme]);

  const download = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportSVG = useCallback((filename: string) => {
    if (!svgRef.current) return;
    download(
      new Blob([new XMLSerializer().serializeToString(svgRef.current)],
        { type: 'image/svg+xml;charset=utf-8' }),
      filename);
  }, []);

  const exportPNG = useCallback((targetWidth: number, targetHeight: number, filename: string) => {
    if (!svgRef.current) return;
    const { width, height } = sizeRef.current;
    // Kopie mit ausdrücklicher viewBox, damit sie in jeder Größe rendert.
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('width', String(targetWidth));
    clone.setAttribute('height', String(targetHeight));
    clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const url = URL.createObjectURL(
      new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d')!;
      // Echter Hexwert, keine CSS-Variable — siehe graphThemes.ts.
      ctx.fillStyle = theme.background;
      ctx.fillRect(0, 0, targetWidth, targetHeight);
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => blob && download(blob, filename), 'image/png');
    };
    img.src = url;
  }, [theme.background]);

  useImperativeHandle(ref, () => ({ resetView, centerGraph, focusNode, exportSVG, exportPNG }),
    [resetView, centerGraph, focusNode, exportSVG, exportPNG]);

  // ── Aufbau ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!svgRef.current) return;
    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();
    simulationRef.current?.stop();
    if (data.nodes.length === 0) return;

    const { width, height } = sizeRef.current;
    svg.style('background-color', theme.background);

    const defs = svg.append('defs');
    for (const relation of RELATION_TYPES) {
      defs.append('marker')
        .attr('id', `arrow-${relation}`)
        .attr('viewBox', '-0 -5 10 10')
        .attr('refX', 22).attr('refY', 0)
        .attr('orient', 'auto')
        .attr('markerWidth', 5).attr('markerHeight', 5)
        .append('path').attr('d', 'M 0,-5 L 10,0 L 0,5')
        .attr('fill', theme.edgeColors[relation]);
    }

    const container = svg.append('g').attr('class', 'zoom-container');
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.05, 10])
      .on('zoom', (event) => container.attr('transform', event.transform));
    zoomRef.current = zoom;
    svg.call(zoom);

    const nodes: GraphNode[] = data.nodes.map((d) => ({ ...d }));
    const edges: GraphEdge[] = data.edges.map((d) => ({ ...d }));

    let simulation: d3.Simulation<GraphNode, GraphEdge>;
    if (layout === 'radial') {
      const maxDegree = Math.max(...nodes.map((n) => n.degree), 1);
      nodes.forEach((n, i) => {
        const angle = (i / nodes.length) * 2 * Math.PI;
        const r = ((maxDegree - n.degree + 1) / (maxDegree + 1)) * Math.min(width, height) * 0.4;
        n.x = width / 2 + r * Math.cos(angle);
        n.y = height / 2 + r * Math.sin(angle);
      });
      simulation = d3.forceSimulation<GraphNode>(nodes)
        .force('link', d3.forceLink<GraphNode, GraphEdge>(edges).id((d) => d.id).distance(120).strength(0.3))
        .force('charge', d3.forceManyBody().strength(-80))
        .force('radial', d3.forceRadial((d) => {
          const node = d as GraphNode;
          return node.role === 'source' ? 0 : node.role === 'bidirectional' ? 100 : 220;
        }, width / 2, height / 2).strength(0.6))
        .force('collision', d3.forceCollide().radius(18));
    } else {
      simulation = d3.forceSimulation<GraphNode>(nodes)
        .force('link', d3.forceLink<GraphNode, GraphEdge>(edges).id((d) => d.id).distance(150).strength(0.4))
        .force('charge', d3.forceManyBody().strength(-300).distanceMax(400))
        .force('center', d3.forceCenter(width / 2, height / 2))
        .force('collision', d3.forceCollide().radius(30));
    }
    simulationRef.current = simulation;

    const link = container.append('g').attr('class', 'links')
      .selectAll<SVGLineElement, GraphEdge>('line').data(edges).join('line')
      .attr('stroke', (d) => theme.edgeColors[d.type])
      .attr('stroke-opacity', 0.7).attr('stroke-width', 1.5)
      .attr('marker-end', (d) => `url(#arrow-${d.type})`);

    const linkLabels = container.append('g').attr('class', 'link-labels')
      .selectAll<SVGTextElement, GraphEdge>('text').data(edges).join('text')
      .attr('font-size', '9px').attr('font-family', '"Noto Sans", sans-serif')
      .attr('fill', theme.edgeLabelColor)
      .attr('text-anchor', 'middle').attr('dominant-baseline', 'auto').attr('dy', '-3px')
      .text((d) => d.type);

    const node = container.append('g').attr('class', 'nodes')
      .selectAll<SVGGElement, GraphNode>('g').data(nodes).join('g')
      .attr('class', 'node');

    node.call(d3.drag<SVGGElement, GraphNode>()
      .on('start', (event, d) => {
        if (!event.active) simulation.alphaTarget(0.3).restart();
        d.fx = d.x; d.fy = d.y;
      })
      .on('drag', (event, d) => { d.fx = event.x; d.fy = event.y; })
      .on('end', (event, d) => {
        if (!event.active) simulation.alphaTarget(0);
        d.fx = null; d.fy = null;
      }));

    node.append('circle')
      .attr('r', radiusOf)
      .attr('fill', (d) => theme.nodeColors[d.role])
      // Ein Knoten ohne eigenen Artikel im Bestand wird gestrichelt gezeichnet:
      // Über einen Buchstaben-Ausschnitt sind das die meisten, über ein ganzes
      // Wörterbuch nur 3 %. Ohne dieses Zeichen sieht beides gleich aus.
      .attr('stroke', theme.nodeStroke)
      .attr('stroke-width', 1.5)
      .attr('stroke-dasharray', (d) => (d.resolved ? null : '2,2'))
      .on('mouseover', function (_event, d) {
        d3.select(this).transition().duration(120)
          .attr('stroke', theme.highlightColor).attr('stroke-width', 3);
        const touches = (e: GraphEdge) => endpointId(e.source) === d.id || endpointId(e.target) === d.id;
        link.attr('stroke-opacity', (e) => (touches(e) ? 1 : 0.15))
            .attr('stroke-width', (e) => (touches(e) ? 2.5 : 1.5));
      })
      .on('mouseout', function () {
        d3.select(this).transition().duration(120)
          .attr('stroke', theme.nodeStroke).attr('stroke-width', 1.5);
        link.attr('stroke-opacity', 0.7).attr('stroke-width', 1.5);
      });

    node.append('title').text((d) => `${d.label}\n${d.id}\n${d.degree}`);

    // Beschriftungen werden immer angelegt und nur ein-/ausgeblendet — sonst
    // müsste ein Häkchen die ganze Simulation neu starten.
    node.append('text')
      .attr('class', 'node-label')
      .text((d) => d.label)
      .attr('font-size', (d) => Math.max(9, Math.min(14, 8 + d.degree)))
      .attr('font-family', '"Noto Sans", sans-serif')
      .attr('fill', theme.labelColor)
      .attr('text-anchor', 'middle')
      .attr('dy', (d) => -(radiusOf(d) + 4))
      .attr('pointer-events', 'none');

    simulation.on('tick', () => {
      link
        .attr('x1', (d) => (d.source as GraphNode).x!)
        .attr('y1', (d) => (d.source as GraphNode).y!)
        .attr('x2', (d) => (d.target as GraphNode).x!)
        .attr('y2', (d) => (d.target as GraphNode).y!);

      linkLabels.attr('transform', (d) => {
        const sx = (d.source as GraphNode).x!;
        const sy = (d.source as GraphNode).y!;
        const tx = (d.target as GraphNode).x!;
        const ty = (d.target as GraphNode).y!;
        let angle = (Math.atan2(ty - sy, tx - sx) * 180) / Math.PI;
        // Umdrehen, damit Text nie auf dem Kopf steht.
        if (angle > 90 || angle < -90) angle += 180;
        return `translate(${(sx + tx) / 2},${(sy + ty) / 2}) rotate(${angle})`;
      });

      node.attr('transform', (d) => `translate(${d.x},${d.y})`);
      for (const n of nodes) {
        if (n.x !== undefined && n.y !== undefined) livePositions.current.set(n.id, { x: n.x, y: n.y });
      }
    });

    return () => { simulation.stop(); };
  }, [data, layout, theme]);

  // ── Reine Anzeigeschalter, ohne Neuaufbau ───────────────────────────────
  useEffect(() => {
    if (!svgRef.current) return;
    d3.select(svgRef.current).selectAll('g.nodes text.node-label')
      .attr('display', config.showLabels ? null : 'none');
  }, [config.showLabels, data]);

  useEffect(() => {
    if (!svgRef.current) return;
    d3.select(svgRef.current).selectAll('g.link-labels text')
      .attr('display', config.showEdgeLabels ? null : 'none');
  }, [config.showEdgeLabels, data]);

  return (
    <div ref={containerRef} style={{ width: '100%', height: '100%', minHeight: 0 }}>
      <svg ref={svgRef} className="graph-canvas" />
    </div>
  );
}
