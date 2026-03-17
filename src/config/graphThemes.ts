// Graph Color Themes

import { GraphThemeName } from '../types/graph';

export interface GraphTheme {
  name: GraphThemeName;
  labelDe: string;
  labelEn: string;
  background: string;
  // Edge colors per relation type
  edgeColors: {
    compound: string;
    derivative: string;
    family: string;
    etymology: string;
  };
  // Node colors per role
  nodeColors: {
    source: string;
    target: string;
    bidirectional: string;
  };
  nodeStroke: string;
  labelColor: string;
  edgeLabelColor: string;
  highlightColor: string;
}

export const graphThemes: Record<GraphThemeName, GraphTheme> = {
  green: {
    name: 'green',
    labelDe: 'Grün',
    labelEn: 'Green',
    background: '#ffffff',
    edgeColors: {
      compound: '#3ba55d',
      derivative: '#ed4245',
      family: '#faa61a',
      etymology: '#5865f2',
    },
    nodeColors: {
      source: '#006844',
      target: '#307767',
      bidirectional: '#5d9285',
    },
    nodeStroke: '#ffffff',
    labelColor: '#1a1a1a',
    edgeLabelColor: '#555555',
    highlightColor: '#ffd700',
  },

  cosmic: {
    name: 'cosmic',
    labelDe: 'Kosmisch',
    labelEn: 'Cosmic',
    background: '#05051a',
    edgeColors: {
      compound: '#7b4fd4',   // violet
      derivative: '#c03060', // red-magenta
      family: '#e06030',     // orange
      etymology: '#3a7bd5',  // blue
    },
    nodeColors: {
      source: '#3a7bd5',     // blue
      target: '#9b59b6',     // purple
      bidirectional: '#e67e22', // orange
    },
    nodeStroke: '#ffffff',
    labelColor: '#e8e8ff',
    edgeLabelColor: '#9b9bcc',
    highlightColor: '#ff6b6b',
  },

  monochrome: {
    name: 'monochrome',
    labelDe: 'Monochrom',
    labelEn: 'Monochrome',
    background: '#ffffff',
    edgeColors: {
      compound: '#555555',
      derivative: '#222222',
      family: '#888888',
      etymology: '#aaaaaa',
    },
    nodeColors: {
      source: '#111111',
      target: '#666666',
      bidirectional: '#999999',
    },
    nodeStroke: '#ffffff',
    labelColor: '#1a1a1a',
    edgeLabelColor: '#555555',
    highlightColor: '#000000',
  },
};

export const getTheme = (name: GraphThemeName): GraphTheme => graphThemes[name];
