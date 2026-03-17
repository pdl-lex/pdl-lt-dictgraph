// Graph Visualization Panel using D3.js force simulation

import { useEffect, useRef, useState, useCallback } from 'react';
import { Paper, Box, Title, Text, Group, ActionIcon, Menu, Tooltip, Modal, Stack, NumberInput, Button, Select, Switch, Autocomplete } from '@mantine/core';
import * as d3 from 'd3';
import { GraphData, GraphNode, GraphEdge, GraphDisplayConfig } from '../types/graph';
import { getTheme } from '../config/graphThemes';
import { UILanguage, getTranslation } from '../config/i18n';

// ── Download helpers ───────────────────────────────────────────────────────────

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadGraphJson(data: GraphData, filename: string) {
  const payload = {
    nodes: data.nodes.map((n) => ({ id: n.id, label: n.label })),
    links: data.edges.map((e) => ({
      source: typeof e.source === 'string' ? e.source : (e.source as { id: string }).id,
      target: typeof e.target === 'string' ? e.target : (e.target as { id: string }).id,
      type: e.type,
    })),
  };
  triggerDownload(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    filename
  );
}

function downloadGraphCsv(data: GraphData, filename: string) {
  const rows = data.edges.map((e) => {
    const s = typeof e.source === 'string' ? e.source : (e.source as { id: string }).id;
    const t = typeof e.target === 'string' ? e.target : (e.target as { id: string }).id;
    return `${s},${t},${e.type}`;
  });
  triggerDownload(
    new Blob([['source_node,target_node,type', ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8',
    }),
    filename
  );
}

interface GraphPanelProps {
  data: GraphData;
  displayConfig: GraphDisplayConfig;
  uiLanguage: UILanguage;
}

// Icons
const ResetIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
  </svg>
);

const DownloadIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7,10 12,15 17,10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

const CenterIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="12" cy="12" r="3" />
    <line x1="12" y1="2" x2="12" y2="6" />
    <line x1="12" y1="18" x2="12" y2="22" />
    <line x1="2" y1="12" x2="6" y2="12" />
    <line x1="18" y1="12" x2="22" y2="12" />
  </svg>
);

export const GraphPanel = ({ data, displayConfig, uiLanguage }: GraphPanelProps) => {
  const t = getTranslation(uiLanguage);
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const simulationRef = useRef<d3.Simulation<GraphNode, GraphEdge> | null>(null);
  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  // Live node positions updated each simulation tick
  const livePositions = useRef<Map<string, { x: number; y: number }>>(new Map());

  // PNG export modal state
  const [pngModalOpen, setPngModalOpen] = useState(false);
  const [exportWidth, setExportWidth] = useState<number>(1920);
  const [exportHeight, setExportHeight] = useState<number>(1080);
  const [lockAspect, setLockAspect] = useState(true);

  const aspectRatio = dimensions.width / Math.max(dimensions.height, 1);

  const PNG_PRESETS = [
    { value: '1920x1080', label: '1920 × 1080 (Full HD)' },
    { value: '2560x1440', label: '2560 × 1440 (2K)' },
    { value: '3840x2160', label: '3840 × 2160 (4K)' },
    { value: '2480x3508', label: '2480 × 3508 (A4, 300 dpi)' },
    { value: '3508x4961', label: '3508 × 4961 (A3, 300 dpi)' },
    { value: 'custom', label: uiLanguage === 'de' ? 'Benutzerdefiniert' : 'Custom' },
  ] as const;

  const handlePresetChange = (val: string | null) => {
    if (!val || val === 'custom') return;
    const [w, h] = val.split('x').map(Number);
    setExportWidth(w);
    setExportHeight(h);
    setLockAspect(false);
  };

  const handleWidthChange = (w: number | string) => {
    const n = Number(w);
    if (!n) return;
    setExportWidth(n);
    if (lockAspect) setExportHeight(Math.round(n / aspectRatio));
  };

  const handleHeightChange = (h: number | string) => {
    const n = Number(h);
    if (!n) return;
    setExportHeight(n);
    if (lockAspect) setExportWidth(Math.round(n * aspectRatio));
  };

  const gTheme = getTheme(displayConfig.theme);

  // Resize observer
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver(() => {
      const { width, height } = el.getBoundingClientRect();
      setDimensions({ width: Math.max(width, 100), height: Math.max(height - 60, 300) });
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Reset view
  const resetView = useCallback(() => {
    if (!svgRef.current || !zoomRef.current) return;
    d3.select(svgRef.current)
      .transition()
      .duration(600)
      .call(zoomRef.current.transform, d3.zoomIdentity);
  }, []);

  // Auto-fit: zoom to fit all nodes
  const centerGraph = useCallback(() => {
    if (!svgRef.current || !zoomRef.current) return;
    const svg = d3.select(svgRef.current);
    const bounds = (svg.select('g.zoom-container').node() as SVGGElement | null)?.getBBox();
    if (!bounds || bounds.width === 0) return;
    const { width, height } = dimensions;
    const scale = 0.85 / Math.max(bounds.width / width, bounds.height / height);
    const tx = width / 2 - scale * (bounds.x + bounds.width / 2);
    const ty = height / 2 - scale * (bounds.y + bounds.height / 2);
    d3.select(svgRef.current)
      .transition()
      .duration(600)
      .call(zoomRef.current.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
  }, [dimensions]);

  // Zoom to a specific node and flash-highlight it
  const focusNode = useCallback((nodeId: string) => {
    const pos = livePositions.current.get(nodeId);
    if (!pos || !svgRef.current || !zoomRef.current) return;
    const { width, height } = dimensions;
    const scale = 3;
    const tx = width / 2 - scale * pos.x;
    const ty = height / 2 - scale * pos.y;
    d3.select(svgRef.current)
      .transition()
      .duration(700)
      .call(zoomRef.current.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
    // Flash highlight
    d3.select(svgRef.current)
      .selectAll<SVGCircleElement, GraphNode>('g.nodes circle')
      .filter((d) => d.id === nodeId)
      .raise()
      .transition().duration(150)
      .attr('stroke', gTheme.highlightColor)
      .attr('stroke-width', 5)
      .transition().duration(1200)
      .attr('stroke', gTheme.nodeStroke)
      .attr('stroke-width', 1.5);
  }, [dimensions, gTheme]);

  // Export SVG
  const exportSVG = useCallback(() => {
    if (!svgRef.current) return;
    const serialized = new XMLSerializer().serializeToString(svgRef.current);
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'wbgraph.svg';
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  // Export PNG at target resolution (independent of viewport size)
  const exportPNG = useCallback((targetWidth: number, targetHeight: number) => {
    if (!svgRef.current) return;
    const { width, height } = dimensions;
    // Clone SVG and set explicit viewBox so it renders at any size
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('width', String(targetWidth));
    clone.setAttribute('height', String(targetHeight));
    clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const serialized = new XMLSerializer().serializeToString(clone);
    const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = gTheme.background;
      ctx.fillRect(0, 0, targetWidth, targetHeight);
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const pngUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = `wbgraph_${targetWidth}x${targetHeight}.png`;
        a.click();
        URL.revokeObjectURL(pngUrl);
      }, 'image/png');
    };
    img.src = url;
    setPngModalOpen(false);
  }, [dimensions, gTheme.background]);

  // Main D3 rendering
  useEffect(() => {
    if (!svgRef.current || data.nodes.length === 0) return;

    const svg = d3.select(svgRef.current);
    const { width, height } = dimensions;
    const { showLabels, showEdgeLabels, layout } = displayConfig;

    svg.selectAll('*').remove();
    if (simulationRef.current) simulationRef.current.stop();

    // Set background
    svg.style('background-color', gTheme.background);

    // Defs: arrow marker per relation type
    const defs = svg.append('defs');
    const relationTypes = ['compound', 'derivative', 'family', 'etymology'] as const;
    for (const rt of relationTypes) {
      defs.append('marker')
        .attr('id', `arrow-${rt}`)
        .attr('viewBox', '-0 -5 10 10')
        .attr('refX', 22)
        .attr('refY', 0)
        .attr('orient', 'auto')
        .attr('markerWidth', 5)
        .attr('markerHeight', 5)
        .append('path')
        .attr('d', 'M 0,-5 L 10,0 L 0,5')
        .attr('fill', gTheme.edgeColors[rt]);
    }

    // Create zoom
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.05, 10])
      .on('zoom', (event) => {
        container.attr('transform', event.transform);
      });
    zoomRef.current = zoom;
    svg.call(zoom);

    const container = svg.append('g').attr('class', 'zoom-container');

    // Deep copy nodes/edges
    const nodes: GraphNode[] = data.nodes.map((d) => ({ ...d }));
    const edges: GraphEdge[] = data.edges.map((d) => ({ ...d }));

    let simulation: d3.Simulation<GraphNode, GraphEdge>;

    if (layout === 'radial') {
      // Radial layout: place nodes in concentric circles by degree
      const maxDeg = Math.max(...nodes.map((n) => n.degree), 1);
      nodes.forEach((n, i) => {
        const angle = (i / nodes.length) * 2 * Math.PI;
        const r = ((maxDeg - n.degree + 1) / (maxDeg + 1)) * Math.min(width, height) * 0.4;
        n.x = width / 2 + r * Math.cos(angle);
        n.y = height / 2 + r * Math.sin(angle);
      });

      simulation = d3.forceSimulation<GraphNode>(nodes)
        .force('link', d3.forceLink<GraphNode, GraphEdge>(edges).id((d) => d.id).distance(120).strength(0.3))
        .force('charge', d3.forceManyBody().strength(-80))
        .force('radial', d3.forceRadial((d) => {
          const node = d as GraphNode;
          return (node.role === 'source' ? 0 : node.role === 'bidirectional' ? 100 : 220);
        }, width / 2, height / 2).strength(0.6))
        .force('collision', d3.forceCollide().radius(18));
    } else {
      // Force layout
      simulation = d3.forceSimulation<GraphNode>(nodes)
        .force('link', d3.forceLink<GraphNode, GraphEdge>(edges)
          .id((d) => d.id)
          .distance(150)
          .strength(0.4)
        )
        .force('charge', d3.forceManyBody().strength(-300).distanceMax(400))
        .force('center', d3.forceCenter(width / 2, height / 2))
        .force('collision', d3.forceCollide().radius(30));
    }

    simulationRef.current = simulation;

    // Draw edges
    const link = container.append('g').attr('class', 'links')
      .selectAll<SVGLineElement, GraphEdge>('line')
      .data(edges)
      .join('line')
      .attr('stroke', (d) => gTheme.edgeColors[d.type])
      .attr('stroke-opacity', 0.7)
      .attr('stroke-width', 1.5)
      .attr('marker-end', (d) => `url(#arrow-${d.type})`);

    // Edge labels
    const linkLabels = container.append('g').attr('class', 'link-labels')
      .selectAll<SVGTextElement, GraphEdge>('text')
      .data(edges)
      .join('text')
      .attr('font-size', '9px')
      .attr('font-family', '"Noto Sans", sans-serif')
      .attr('fill', gTheme.edgeLabelColor)
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'auto')
      .attr('dy', '-3px')
      .attr('display', showEdgeLabels ? 'block' : 'none')
      .text((d) => d.type);

    // Node groups
    const node = container.append('g').attr('class', 'nodes')
      .selectAll<SVGGElement, GraphNode>('g')
      .data(nodes)
      .join('g')
      .attr('cursor', 'pointer');

    // Drag
    const drag = d3.drag<SVGGElement, GraphNode>()
      .on('start', (event, d) => {
        if (!event.active) simulation.alphaTarget(0.3).restart();
        d.fx = d.x;
        d.fy = d.y;
      })
      .on('drag', (event, d) => {
        d.fx = event.x;
        d.fy = event.y;
      })
      .on('end', (event, d) => {
        if (!event.active) simulation.alphaTarget(0);
        d.fx = null;
        d.fy = null;
      });
    node.call(drag);

    // Circles
    node.append('circle')
      .attr('r', (d) => Math.max(6, Math.min(20, 4 + d.degree * 2)))
      .attr('fill', (d) => gTheme.nodeColors[d.role])
      .attr('stroke', gTheme.nodeStroke)
      .attr('stroke-width', 1.5)
      .on('mouseover', function (_event, d) {
        d3.select(this).transition().duration(120)
          .attr('stroke', gTheme.highlightColor)
          .attr('stroke-width', 3);
        // Highlight connected edges
        link
          .attr('stroke-opacity', (e) => {
            const s = typeof e.source === 'object' ? e.source.id : e.source;
            const tg = typeof e.target === 'object' ? e.target.id : e.target;
            return s === d.id || tg === d.id ? 1 : 0.15;
          })
          .attr('stroke-width', (e) => {
            const s = typeof e.source === 'object' ? e.source.id : e.source;
            const tg = typeof e.target === 'object' ? e.target.id : e.target;
            return s === d.id || tg === d.id ? 2.5 : 1.5;
          });
      })
      .on('mouseout', function () {
        d3.select(this).transition().duration(120)
          .attr('stroke', gTheme.nodeStroke)
          .attr('stroke-width', 1.5);
        link
          .attr('stroke-opacity', 0.7)
          .attr('stroke-width', 1.5);
      });

    // Tooltip
    node.append('title').text((d) => `${d.label}\n${d.role} | degree: ${d.degree}`);

    // Labels
    if (showLabels) {
      node.append('text')
        .text((d) => d.label)
        .attr('font-size', (d) => Math.max(9, Math.min(14, 8 + d.degree)))
        .attr('font-family', '"Noto Sans", sans-serif')
        .attr('fill', gTheme.labelColor)
        .attr('text-anchor', 'middle')
        .attr('dy', (d) => -(Math.max(6, Math.min(20, 4 + d.degree * 2)) + 4))
        .attr('pointer-events', 'none');
    }

    // Tick
    simulation.on('tick', () => {
      link
        .attr('x1', (d) => (d.source as GraphNode).x!)
        .attr('y1', (d) => (d.source as GraphNode).y!)
        .attr('x2', (d) => (d.target as GraphNode).x!)
        .attr('y2', (d) => (d.target as GraphNode).y!);

      linkLabels
        .attr('transform', (d) => {
          const sx = (d.source as GraphNode).x!;
          const sy = (d.source as GraphNode).y!;
          const tx = (d.target as GraphNode).x!;
          const ty = (d.target as GraphNode).y!;
          const cx = (sx + tx) / 2;
          const cy = (sy + ty) / 2;
          let angle = Math.atan2(ty - sy, tx - sx) * 180 / Math.PI;
          // Flip to keep text readable (never upside-down)
          if (angle > 90 || angle < -90) angle += 180;
          return `translate(${cx},${cy}) rotate(${angle})`;
        });

      node.attr('transform', (d) => `translate(${d.x},${d.y})`);

      // Update live positions for search/focus
      nodes.forEach((n) => {
        if (n.x !== undefined && n.y !== undefined)
          livePositions.current.set(n.id, { x: n.x, y: n.y });
      });
    });

    return () => {
      simulation.stop();
    };
  }, [data, dimensions, displayConfig, gTheme]);

  // Update edge label visibility separately (avoid full redraw)
  useEffect(() => {
    if (!svgRef.current) return;
    d3.select(svgRef.current)
      .selectAll<SVGTextElement, GraphEdge>('g.link-labels text')
      .attr('display', displayConfig.showEdgeLabels ? 'block' : 'none');
  }, [displayConfig.showEdgeLabels]);

  return (
    <Paper
      shadow="sm"
      radius="md"
      style={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        border: '1px solid #b7c8c1',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <Box
        p="sm"
        style={{
          borderBottom: '1px solid #b7c8c1',
          backgroundColor: '#f8faf9',
          borderRadius: 'var(--mantine-radius-md) var(--mantine-radius-md) 0 0',
          flexShrink: 0,
        }}
      >
        <Group justify="space-between" align="center" mb={data.nodes.length > 0 ? 8 : 0}>
          <Title order={4} style={{ color: '#003835' }}>
            {t.graphTitle}
          </Title>
          <Group gap="xs">
            <Tooltip label={t.graphResetView}>
              <ActionIcon variant="subtle" color="gray" onClick={resetView}>
                <ResetIcon />
              </ActionIcon>
            </Tooltip>
            <Tooltip label={t.graphCenterGraph}>
              <ActionIcon variant="subtle" color="gray" onClick={centerGraph}>
                <CenterIcon />
              </ActionIcon>
            </Tooltip>
            <Menu shadow="md" width={180}>
              <Menu.Target>
                <Tooltip label={t.graphDownload}>
                  <ActionIcon variant="subtle" color="gray">
                    <DownloadIcon />
                  </ActionIcon>
                </Tooltip>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item onClick={exportSVG}>{t.graphExportSVG}</Menu.Item>
                <Menu.Divider />
                <Menu.Item onClick={() => setPngModalOpen(true)}>{t.graphExportPNG}</Menu.Item>
                <Menu.Divider />
                <Menu.Item
                  disabled={data.edges.length === 0}
                  onClick={() => downloadGraphJson(data, 'wbgraph_data.json')}
                >
                  {t.exportDataJSON}
                </Menu.Item>
                <Menu.Item
                  disabled={data.edges.length === 0}
                  onClick={() => downloadGraphCsv(data, 'wbgraph_data.csv')}
                >
                  {t.exportDataCSV}
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>

        {/* Search bar — only shown when graph has data */}
        {data.nodes.length > 0 && (
          <Autocomplete
            placeholder={uiLanguage === 'de' ? 'Knoten suchen…' : 'Search node…'}
            data={data.nodes.map((n) => ({ value: n.id, label: n.label }))}
            onOptionSubmit={(id) => focusNode(id)}
            size="xs"
            leftSection={
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            }
            styles={{ input: { borderColor: '#b7c8c1' } }}
            limit={10}
          />
        )}
      </Box>

      {/* Graph area */}
      <Box ref={containerRef} style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        {data.nodes.length === 0 ? (
          <Box
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              textAlign: 'center',
              padding: '2rem',
              maxWidth: 400,
            }}
          >
            <Text c="dimmed" size="sm">
              {t.graphEmpty}
            </Text>
          </Box>
        ) : (
          <svg
            ref={svgRef}
            width={dimensions.width}
            height={dimensions.height}
            style={{ display: 'block' }}
          />
        )}
      </Box>

      {/* PNG Export Modal */}
      <Modal
        opened={pngModalOpen}
        onClose={() => setPngModalOpen(false)}
        title={uiLanguage === 'de' ? 'PNG exportieren' : 'Export PNG'}
        size="sm"
        centered
      >
        <Stack gap="md">
          <Select
            label={uiLanguage === 'de' ? 'Voreinstellung' : 'Preset'}
            placeholder={uiLanguage === 'de' ? 'Größe wählen…' : 'Choose size…'}
            data={PNG_PRESETS.map((p) => ({ value: p.value, label: p.label }))}
            onChange={handlePresetChange}
            size="sm"
          />

          <Group gap="sm" align="flex-end">
            <NumberInput
              label={uiLanguage === 'de' ? 'Breite (px)' : 'Width (px)'}
              value={exportWidth}
              onChange={handleWidthChange}
              min={100}
              max={20000}
              step={10}
              size="sm"
              style={{ flex: 1 }}
            />
            <Text size="sm" pb={6} c="dimmed">×</Text>
            <NumberInput
              label={uiLanguage === 'de' ? 'Höhe (px)' : 'Height (px)'}
              value={exportHeight}
              onChange={handleHeightChange}
              min={100}
              max={20000}
              step={10}
              size="sm"
              style={{ flex: 1 }}
            />
          </Group>

          <Switch
            label={uiLanguage === 'de' ? 'Seitenverhältnis beibehalten' : 'Lock aspect ratio'}
            checked={lockAspect}
            onChange={() => setLockAspect((v) => !v)}
            size="sm"
            color="evergreen"
          />

          <Text size="xs" c="dimmed">
            {uiLanguage === 'de'
              ? `Ausgabe: ${exportWidth} × ${exportHeight} px`
              : `Output: ${exportWidth} × ${exportHeight} px`}
          </Text>

          <Group justify="flex-end" gap="sm">
            <Button variant="subtle" color="gray" size="sm" onClick={() => setPngModalOpen(false)}>
              {uiLanguage === 'de' ? 'Abbrechen' : 'Cancel'}
            </Button>
            <Button color="evergreen" size="sm" onClick={() => exportPNG(exportWidth, exportHeight)}>
              {uiLanguage === 'de' ? 'Exportieren' : 'Export'}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Paper>
  );
};
