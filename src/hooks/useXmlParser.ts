// TEI-LEX-0 XML Parser - TypeScript port of parse_bdo_xml.py
// Parses TEI-LEX-0 XML files in the browser using DOMParser

import { useState, useCallback } from 'react';
import {
  GraphData,
  GraphNode,
  GraphEdge,
  RelationConfig,
  NodeRole,
  ParsedFileInfo,
  ImportResult,
} from '../types/graph';

const TEI_NS = 'http://www.tei-c.org/ns/1.0';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';

// Extract node label from ID like "bwb__Datschi" -> "Datschi"
function labelFromId(id: string): string {
  const parts = id.split('__');
  return parts.length > 1 ? parts[parts.length - 1] : id;
}

// Parse a single XML document and return raw edges
function parseXmlDoc(
  doc: Document,
  filename: string,
  config: RelationConfig
): { edges: Array<{ source: string; target: string; type: string }>; nodeIds: Set<string>; error?: string } {
  const edges: Array<{ source: string; target: string; type: string }> = [];
  const nodeIds = new Set<string>();

  try {
    // Find entry element
    const entryEl = doc.getElementsByTagNameNS(TEI_NS, 'entry')[0];
    if (!entryEl) {
      return { edges, nodeIds, error: `No <entry> element found in ${filename}` };
    }

    const sourceId = entryEl.getAttributeNS(XML_NS, 'id');
    if (!sourceId) {
      return { edges, nodeIds, error: `No xml:id on <entry> in ${filename}` };
    }

    nodeIds.add(sourceId);

    // Helper: find xr[@subtype=X] and collect ref[@target]
    const extractXr = (subtype: string, type: string) => {
      const xrElements = entryEl.getElementsByTagNameNS(TEI_NS, 'xr');
      for (let i = 0; i < xrElements.length; i++) {
        const xr = xrElements[i];
        if (xr.getAttribute('subtype') === subtype) {
          const refs = xr.getElementsByTagNameNS(TEI_NS, 'ref');
          for (let j = 0; j < refs.length; j++) {
            const target = refs[j].getAttribute('target');
            if (target) {
              edges.push({ source: sourceId, target, type });
              nodeIds.add(target);
            }
          }
        }
      }
    };

    if (config.compound) extractXr('compound', 'compound');
    if (config.derivative) extractXr('derivative', 'derivative');
    if (config.family) extractXr('family', 'family');

    // Etymology: <etym><ref target="..."/>
    if (config.etymology) {
      const etymElements = entryEl.getElementsByTagNameNS(TEI_NS, 'etym');
      for (let i = 0; i < etymElements.length; i++) {
        const refs = etymElements[i].getElementsByTagNameNS(TEI_NS, 'ref');
        for (let j = 0; j < refs.length; j++) {
          const target = refs[j].getAttribute('target');
          if (target) {
            edges.push({ source: sourceId, target, type: 'etymology' });
            nodeIds.add(target);
          }
        }
      }
    }
  } catch (err) {
    return { edges, nodeIds, error: String(err) };
  }

  return { edges, nodeIds };
}

// Parse a File object (XML or will be called per file from ZIP)
async function parseXmlFile(
  file: File,
  config: RelationConfig
): Promise<{ edges: Array<{ source: string; target: string; type: string }>; nodeIds: Set<string>; info: ParsedFileInfo }> {
  const text = await file.text();
  const parser = new DOMParser();
  const doc = parser.parseFromString(text, 'application/xml');

  // Check for parse error
  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    return {
      edges: [],
      nodeIds: new Set(),
      info: { filename: file.name, edgeCount: 0, nodeCount: 0, error: 'XML parse error' },
    };
  }

  const result = parseXmlDoc(doc, file.name, config);
  return {
    edges: result.edges,
    nodeIds: result.nodeIds,
    info: {
      filename: file.name,
      edgeCount: result.edges.length,
      nodeCount: result.nodeIds.size,
      error: result.error,
    },
  };
}

// Flatten raw edges + nodeIds into a proper GraphData with roles
function buildGraphData(
  allEdges: Array<{ source: string; target: string; type: string }>,
  allNodeIds: Set<string>
): GraphData {
  // Determine node roles
  const hasOutgoing = new Set<string>();
  const hasIncoming = new Set<string>();

  for (const edge of allEdges) {
    hasOutgoing.add(edge.source);
    hasIncoming.add(edge.target);
  }

  const nodeRole = (id: string): NodeRole => {
    const out = hasOutgoing.has(id);
    const inc = hasIncoming.has(id);
    if (out && inc) return 'bidirectional';
    if (out) return 'source';
    return 'target';
  };

  // Count degree (total connections)
  const degreeMap = new Map<string, number>();
  for (const edge of allEdges) {
    degreeMap.set(edge.source, (degreeMap.get(edge.source) ?? 0) + 1);
    degreeMap.set(edge.target, (degreeMap.get(edge.target) ?? 0) + 1);
  }

  const nodes: GraphNode[] = Array.from(allNodeIds).map((id) => ({
    id,
    label: labelFromId(id),
    role: nodeRole(id),
    degree: degreeMap.get(id) ?? 0,
  }));

  const edges: GraphEdge[] = allEdges.map((e) => ({
    source: e.source,
    target: e.target,
    type: e.type as GraphEdge['type'],
  }));

  return { nodes, edges };
}

// Hook
export function useXmlParser() {
  const [isProcessing, setIsProcessing] = useState(false);

  const parseFiles = useCallback(
    async (files: File[], config: RelationConfig): Promise<ImportResult> => {
      setIsProcessing(true);

      try {
        const allEdges: Array<{ source: string; target: string; type: string }> = [];
        const allNodeIds = new Set<string>();
        const fileInfos: ParsedFileInfo[] = [];

        for (const file of files) {
          if (file.name.endsWith('.xml')) {
            const result = await parseXmlFile(file, config);
            result.edges.forEach((e) => allEdges.push(e));
            result.nodeIds.forEach((id) => allNodeIds.add(id));
            fileInfos.push(result.info);
          } else if (file.name.endsWith('.zip')) {
            // ZIP support requires JSZip — show info message
            fileInfos.push({
              filename: file.name,
              edgeCount: 0,
              nodeCount: 0,
              error: 'ZIP not supported in browser. Please extract and upload XML files directly.',
            });
          }
        }

        const data = buildGraphData(allEdges, allNodeIds);

        return {
          data,
          fileInfos,
          totalNodes: data.nodes.length,
          totalEdges: data.edges.length,
        };
      } finally {
        setIsProcessing(false);
      }
    },
    []
  );

  return { parseFiles, isProcessing };
}
