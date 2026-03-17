// UI Language Configuration

export type UILanguage = 'de' | 'en';

export interface Translations {
  // Header
  appTitle: string;
  languageSelect: string;
  menu: string;

  // Sidebar pages
  pageImport: string;
  pagePrecomputed: string;
  pageGraph: string;
  resetAll: string;

  // Data Import Panel
  importTitle: string;
  importUploadLabel: string;
  importUploadDesc: string;
  importDropHint: string;
  importNoFiles: string;
  importProcessBtn: string;
  importProcessing: string;
  importRelationsLabel: string;
  importRelationCompound: string;
  importRelationDerivative: string;
  importRelationFamily: string;
  importRelationEtymology: string;
  importResults: string;
  importFilename: string;
  importEdges: string;
  importNodes: string;
  importError: string;
  importShowGraph: string;
  importNoRelationsSelected: string;
  importFilesSelected: string;
  importErrFileTooLarge: string;
  importWarnFileTooLarge: string;
  importErrGraphTooLarge: string;
  importWarnGraphTooLarge: string;
  importProceedAnyway: string;
  importDiscard: string;

  // Precomputed Panel
  precomputedTitle: string;
  precomputedDesc: string;
  precomputedLoadJSON: string;
  precomputedLoadCSV: string;
  precomputedLoaded: string;
  precomputedNodes: string;
  precomputedEdges: string;
  precomputedShowGraph: string;
  precomputedOwnDataLabel: string;
  precomputedExamplesLabel: string;
  precomputedExamplesPlaceholder: string;
  precomputedExamplesLoad: string;
  precomputedResultLabel: string;
  exportDataJSON: string;
  exportDataCSV: string;

  // Graph Panel
  graphTitle: string;
  graphEmpty: string;
  graphResetView: string;
  graphCenterGraph: string;
  graphExportPNG: string;
  graphExportSVG: string;
  graphDownload: string;

  // Graph Controls
  controlsTitle: string;
  controlsTheme: string;
  controlsLayout: string;
  controlsLayoutForce: string;
  controlsLayoutRadial: string;
  controlsShowLabels: string;
  controlsShowEdgeLabels: string;
  controlsMinDegree: string;
  controlsActiveRelations: string;
  controlsStats: string;
  controlsStatsNodes: string;
  controlsStatsEdges: string;
  controlsLegendNodes: string;
  controlsLegendEdges: string;
  controlsNodeSource: string;
  controlsNodeTarget: string;
  controlsNodeBidirectional: string;

  // Common
  noData: string;
  loading: string;
}

export const translations: Record<UILanguage, Translations> = {
  de: {
    appTitle: 'Wörterbuch-Graph',
    languageSelect: 'Sprache',
    menu: 'Menü',

    pageImport: 'Daten importieren',
    pagePrecomputed: 'Vorberechnete Daten',
    pageGraph: 'Graph',
    resetAll: 'Zurücksetzen',

    importTitle: 'XML-Daten importieren',
    importUploadLabel: 'XML-Dateien hochladen',
    importUploadDesc: 'TEI-LEX-0 XML-Dateien auswählen (.xml)',
    importDropHint: 'Dateien hier hinziehen oder klicken',
    importNoFiles: 'Keine Dateien ausgewählt',
    importProcessBtn: 'Verarbeiten',
    importProcessing: 'Verarbeite Dateien…',
    importRelationsLabel: 'Beziehungstypen',
    importRelationCompound: 'Komposita (compound)',
    importRelationDerivative: 'Ableitungen (derivative)',
    importRelationFamily: 'Wortfamilie (family)',
    importRelationEtymology: 'Etymologie (etymology)',
    importResults: 'Ergebnisse',
    importFilename: 'Dateiname',
    importEdges: 'Kanten',
    importNodes: 'Knoten',
    importError: 'Fehler',
    importShowGraph: 'Graph anzeigen',
    importNoRelationsSelected: 'Bitte mindestens einen Beziehungstyp auswählen.',
    importFilesSelected: 'Dateien ausgewählt',
    importErrFileTooLarge: '{count} Datei(en) überschreiten das Größenlimit von {limit} MB.',
    importWarnFileTooLarge: 'Achtung: {count} große Datei(en) erkannt – Verarbeitung kann dauern.',
    importErrGraphTooLarge: 'Graph zu groß für diese Instanz ({edges} Kanten, max. {limit}).',
    importWarnGraphTooLarge: 'Großer Graph erkannt ({edges} Kanten, max. empfohlen: {limit}).',
    importProceedAnyway: 'Trotzdem laden',
    importDiscard: 'Verwerfen',

    precomputedTitle: 'Vorberechnete Daten laden',
    precomputedDesc: 'Lädt eine vorberechnete JSON- oder CSV-Datei im Graphen-Format.',
    precomputedLoadJSON: 'JSON laden',
    precomputedLoadCSV: 'CSV laden',
    precomputedLoaded: 'Datei geladen',
    precomputedNodes: 'Knoten',
    precomputedEdges: 'Kanten',
    precomputedShowGraph: 'Graph anzeigen',
    precomputedOwnDataLabel: 'Eigene Daten',
    precomputedExamplesLabel: 'Beispieldaten',
    precomputedExamplesPlaceholder: 'Beispiel auswählen…',
    precomputedExamplesLoad: 'Laden',
    precomputedResultLabel: 'Ergebnis',
    exportDataJSON: 'Daten als JSON',
    exportDataCSV: 'Daten als CSV',

    graphTitle: 'Wissensgraph',
    graphEmpty: 'Noch keine Daten geladen. Bitte Daten importieren oder vorberechnete Datei laden.',
    graphResetView: 'Ansicht zurücksetzen',
    graphCenterGraph: 'Graph zentrieren',
    graphExportPNG: 'Als PNG exportieren',
    graphExportSVG: 'Als SVG exportieren',
    graphDownload: 'Exportieren',

    controlsTitle: 'Graph-Einstellungen',
    controlsTheme: 'Farbthema',
    controlsLayout: 'Layout',
    controlsLayoutForce: 'Kraft-gerichtet',
    controlsLayoutRadial: 'Radial',
    controlsShowLabels: 'Beschriftungen',
    controlsShowEdgeLabels: 'Kanten-Labels',
    controlsMinDegree: 'Mindest-Grad',
    controlsActiveRelations: 'Sichtbare Beziehungen',
    controlsStats: 'Statistiken',
    controlsStatsNodes: 'Knoten',
    controlsStatsEdges: 'Kanten',
    controlsLegendNodes: 'Knoten-Typen',
    controlsLegendEdges: 'Kanten-Typen',
    controlsNodeSource: 'Quelle',
    controlsNodeTarget: 'Ziel',
    controlsNodeBidirectional: 'Bidirektional',

    noData: 'Keine Daten',
    loading: 'Laden…',
  },

  en: {
    appTitle: 'Dictionary Graph',
    languageSelect: 'Language',
    menu: 'Menu',

    pageImport: 'Import Data',
    pagePrecomputed: 'Precomputed Data',
    pageGraph: 'Graph',
    resetAll: 'Reset All',

    importTitle: 'Import XML Data',
    importUploadLabel: 'Upload XML Files',
    importUploadDesc: 'Select TEI-LEX-0 XML files (.xml)',
    importDropHint: 'Drop files here or click',
    importNoFiles: 'No files selected',
    importProcessBtn: 'Process',
    importProcessing: 'Processing files…',
    importRelationsLabel: 'Relation Types',
    importRelationCompound: 'Compounds (compound)',
    importRelationDerivative: 'Derivatives (derivative)',
    importRelationFamily: 'Word Family (family)',
    importRelationEtymology: 'Etymology (etymology)',
    importResults: 'Results',
    importFilename: 'Filename',
    importEdges: 'Edges',
    importNodes: 'Nodes',
    importError: 'Error',
    importShowGraph: 'Show Graph',
    importNoRelationsSelected: 'Please select at least one relation type.',
    importFilesSelected: 'files selected',
    importErrFileTooLarge: '{count} file(s) exceed the size limit of {limit} MB.',
    importWarnFileTooLarge: 'Warning: {count} large file(s) detected – processing may be slow.',
    importErrGraphTooLarge: 'Graph too large for this instance ({edges} edges, max. {limit}).',
    importWarnGraphTooLarge: 'Large graph detected ({edges} edges, recommended max: {limit}).',
    importProceedAnyway: 'Load anyway',
    importDiscard: 'Discard',

    precomputedTitle: 'Load Precomputed Data',
    precomputedDesc: 'Load a precomputed JSON or CSV file in graph format.',
    precomputedLoadJSON: 'Load JSON',
    precomputedLoadCSV: 'Load CSV',
    precomputedLoaded: 'File loaded',
    precomputedNodes: 'Nodes',
    precomputedEdges: 'Edges',
    precomputedShowGraph: 'Show Graph',
    precomputedOwnDataLabel: 'Own Data',
    precomputedExamplesLabel: 'Example Data',
    precomputedExamplesPlaceholder: 'Select an example…',
    precomputedExamplesLoad: 'Load',
    precomputedResultLabel: 'Result',
    exportDataJSON: 'Data as JSON',
    exportDataCSV: 'Data as CSV',

    graphTitle: 'Knowledge Graph',
    graphEmpty: 'No data loaded. Please import data or load a precomputed file.',
    graphResetView: 'Reset View',
    graphCenterGraph: 'Center Graph',
    graphExportPNG: 'Export as PNG',
    graphExportSVG: 'Export as SVG',
    graphDownload: 'Export',

    controlsTitle: 'Graph Settings',
    controlsTheme: 'Color Theme',
    controlsLayout: 'Layout',
    controlsLayoutForce: 'Force-directed',
    controlsLayoutRadial: 'Radial',
    controlsShowLabels: 'Labels',
    controlsShowEdgeLabels: 'Edge Labels',
    controlsMinDegree: 'Min. Degree',
    controlsActiveRelations: 'Visible Relations',
    controlsStats: 'Statistics',
    controlsStatsNodes: 'Nodes',
    controlsStatsEdges: 'Edges',
    controlsLegendNodes: 'Node Types',
    controlsLegendEdges: 'Edge Types',
    controlsNodeSource: 'Source',
    controlsNodeTarget: 'Target',
    controlsNodeBidirectional: 'Bidirectional',

    noData: 'No data',
    loading: 'Loading…',
  },
};

export const getTranslation = (lang: UILanguage): Translations =>
  translations[lang] ?? translations.en;
