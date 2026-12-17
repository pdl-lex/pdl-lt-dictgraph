// Zweisprachige Oberfläche (Deutsch/Englisch).
//
// Anders als die Schwester-Werkzeuge (dictconsistency, sgpredict) ist dieses
// hier zweisprachig; die aus ihnen übernommenen Bausteine bringen deutsche
// Festtexte mit, die beim Einbau durch `t.*` ersetzt wurden.
//
// Meldungen des Servers werden NICHT übersetzt: Sie sind dort für Menschen
// formuliert („Auswahl verkleinern", „Mindestgrad erhöhen") und kennen den
// konkreten Fall, den das Frontend nicht kennt. Eine zweite, notwendig
// ärmere Fassung hier wäre schlechter als das Original.

export type UILanguage = 'de' | 'en';

export interface Translations {
  // Rahmen
  appTitle: string;
  toolSuite: string;
  language: string;
  theme: string;
  themeLight: string;
  themeDark: string;
  layout: string;
  layoutLeft: string;
  layoutRight: string;
  layoutTop: string;
  pinNavigation: string;
  pinParameters: string;
  parameters: string;
  navigation: string;
  commands: string;
  commandPlaceholder: string;
  close: string;
  menu: string;

  // Navigation
  navStart: string;
  navIntro: string;
  navData: string;
  navGraph: string;
  navDisplay: string;
  navReport: string;
  navCatalogue: string;

  // Datenquellen
  dataTitle: string;
  sourceUpload: string;
  sourceDatabase: string;
  sourceImport: string;
  sourceCatalogue: string;
  uploadHint: string;
  chooseFiles: string;
  chooseFolder: string;
  uploading: string;
  filesLoaded: string;
  importHint: string;
  chooseGraphFile: string;
  catalogueHint: string;
  catalogueEmpty: string;
  load: string;
  loading: string;
  continue_: string;

  // Datenbank
  dbNotConfigured: string;
  dbUnreachable: string;
  dbQueryFailed: string;
  dbNoTl0Found: string;
  dbReached: string;
  dbNotBuilt: string;
  dbNoResources: string;
  dbNoTl0: string;
  dbNoRelations: string;
  dbSearchPlaceholder: string;
  dbArticles: string;
  dbWithTl0: string;
  dbWithRelations: string;
  dbSelected: string;
  dbNoRelationsWarning: string;

  // Graph bauen
  buildTitle: string;
  buildAction: string;
  building: string;
  buildEmpty: string;
  noDataYet: string;
  chooseDataFirst: string;

  // Anzeige
  displayTitle: string;
  relations: string;
  relationCompound: string;
  relationDerivative: string;
  relationFamily: string;
  relationEtymology: string;
  relationEmptyHint: string;
  minDegree: string;
  minDegreeHint: string;
  showLabels: string;
  showEdgeLabels: string;
  graphTheme: string;
  graphLayout: string;
  layoutForce: string;
  layoutRadial: string;
  resetView: string;
  centerGraph: string;
  searchNode: string;

  // Kennzahlen
  stats: string;
  nodes: string;
  edges: string;
  articles: string;
  files: string;
  resolved: string;
  unresolved: string;
  unresolvedHint: string;
  duplicateIds: string;
  duplicateIdsHint: string;
  duration: string;
  shown: string;
  ofTotal: string;

  // Export und Katalog
  export: string;
  exportJSON: string;
  exportCSV: string;
  exportSVG: string;
  exportPNG: string;
  resolution: string;
  save: string;
  saveToCatalogue: string;
  saveTitle: string;
  saveTitleEn: string;
  adminToken: string;
  adminTokenHint: string;
  saved: string;

  // Bericht
  reportTitle: string;
  reportEmpty: string;
  reportFile: string;
  reportProblem: string;
  notes: string;

  // Sonstiges
  source: string;
  sourceKindUpload: string;
  sourceKindDatabase: string;
  sourceKindImported: string;
  sourceKindSeed: string;
  dataStatus: string;
  none: string;
  cancel: string;
  reset: string;
  help: string;
}

const de: Translations = {
  appTitle: 'Wörterbuch-Graph',
  toolSuite: 'LexoTerm Tools',
  language: 'Sprache',
  theme: 'Darstellung',
  themeLight: 'Hell',
  themeDark: 'Dunkel',
  layout: 'Anordnung',
  layoutLeft: 'Konfiguration links',
  layoutRight: 'Konfiguration rechts',
  layoutTop: 'Konfiguration oben',
  pinNavigation: 'Navigation anheften',
  pinParameters: 'Parameter anheften',
  parameters: 'Parameter',
  navigation: 'Navigation',
  commands: 'Befehle',
  commandPlaceholder: 'Befehl, Modul, Datenquelle …',
  close: 'Schließen',
  menu: 'Menü',

  navStart: 'Start',
  navIntro: 'Einführung',
  navData: 'Daten',
  navGraph: 'Graph',
  navDisplay: 'Darstellung',
  navReport: 'Import-Bericht',
  navCatalogue: 'Katalog',

  dataTitle: 'Daten wählen',
  sourceUpload: 'Upload',
  sourceDatabase: 'Datenbank',
  sourceImport: 'Graph laden',
  sourceCatalogue: 'Katalog',
  uploadHint: 'TEI-Lex-0-Dateien: einzelne XML-Dateien, ein ZIP-Archiv (wird entpackt) '
    + 'oder ein ganzer Ordner (Unterordner bleiben erhalten).',
  chooseFiles: 'Dateien auswählen',
  chooseFolder: 'Ordner auswählen',
  uploading: 'Lädt …',
  filesLoaded: 'Dateien geladen',
  importHint: 'Einen fertigen Graphen laden — JSON mit nodes und links, oder CSV mit '
    + 'source_node, target_node, type.',
  chooseGraphFile: 'Graph-Datei auswählen',
  catalogueHint: 'Hinterlegte, vorberechnete Graphen.',
  catalogueEmpty: 'Der Katalog ist leer.',
  load: 'Laden',
  loading: 'Lädt …',
  continue_: 'Weiter',

  dbNotConfigured: 'Kein Datenbankzugang eingerichtet (.env: WBDB_READER_USER / WBDB_READER_PASSWORD).',
  dbUnreachable: 'Keine Verbindung zur Datenbank.',
  dbQueryFailed: 'Datenbank erreicht, aber die Abfrage ist gescheitert.',
  dbNoTl0Found: 'Datenbank erreicht. Es wurden keine Daten im TEI Lex-0-Format gefunden.',
  dbReached: 'Datenbank erreicht',
  dbNotBuilt: 'Noch kein Artikelindex aufgebaut. Im Repository: tools/reindex.py.',
  dbNoResources: 'Keine Wörterbücher freigegeben.',
  dbNoTl0: 'Für diesen Bestand gibt es noch keine TEI-Lex-0-Ableitungen — daraus lässt '
    + 'sich kein Graph zeichnen. Im Repository pdl-lt-wbdb erzeugt ingest/erzeuge_tl0.py sie.',
  dbNoRelations: 'ohne Relationen',
  dbSearchPlaceholder: 'Lemma oder Artikel-ID suchen …',
  dbArticles: 'Artikel',
  dbWithTl0: 'mit TL0',
  dbWithRelations: 'mit Relationen',
  dbSelected: 'ausgewählt',
  dbNoRelationsWarning: 'In diesem Wörterbuch trägt kein Artikel Relationen — die Auswahl '
    + 'ergäbe einen leeren Graphen.',

  buildTitle: 'Graph erzeugen',
  buildAction: 'Graph erzeugen',
  building: 'Wird erzeugt …',
  buildEmpty: 'Die Daten enthalten keine Verweise — es gibt nichts zu zeichnen.',
  noDataYet: 'Noch keine Daten gewählt.',
  chooseDataFirst: 'Zuerst Daten wählen.',

  displayTitle: 'Darstellung',
  relations: 'Relationen',
  relationCompound: 'Komposita',
  relationDerivative: 'Ableitungen',
  relationFamily: 'Wortfamilie',
  relationEtymology: 'Etymologie',
  relationEmptyHint: 'Dieser Typ kommt in den geladenen Daten nicht vor.',
  minDegree: 'Mindestgrad',
  minDegreeHint: 'Blendet Knoten mit weniger Verbindungen aus. Wirkt serverseitig — '
    + 'ein höherer Wert lädt auch weniger.',
  showLabels: 'Knotenbeschriftung',
  showEdgeLabels: 'Kantenbeschriftung',
  graphTheme: 'Farbschema',
  graphLayout: 'Anordnung',
  layoutForce: 'Kräftebasiert',
  layoutRadial: 'Radial',
  resetView: 'Ansicht zurücksetzen',
  centerGraph: 'Zentrieren',
  searchNode: 'Knoten suchen …',

  stats: 'Kennzahlen',
  nodes: 'Knoten',
  edges: 'Kanten',
  articles: 'Artikel',
  files: 'Dateien',
  resolved: 'aufgelöst',
  unresolved: 'nur Verweisziel',
  unresolvedHint: 'Knoten ohne eigenen Artikel im geladenen Bestand. Bei einem einzelnen '
    + 'Buchstaben ist das der Normalfall — Verweise zeigen über die Buchstabengrenze hinaus.',
  duplicateIds: 'doppelte IDs',
  duplicateIdsHint: 'Zwei Artikel mit derselben xml:id werden zu einem Knoten mit '
    + 'zusammengelegten Kanten.',
  duration: 'Dauer',
  shown: 'angezeigt',
  ofTotal: 'von',

  export: 'Export',
  exportJSON: 'JSON',
  exportCSV: 'CSV',
  exportSVG: 'SVG',
  exportPNG: 'PNG',
  resolution: 'Auflösung',
  save: 'Speichern',
  saveToCatalogue: 'In den Katalog übernehmen',
  saveTitle: 'Titel',
  saveTitleEn: 'Titel (englisch)',
  adminToken: 'Zugriffstoken',
  adminTokenHint: 'Der Katalog ist schreibgeschützt; das Token steht in der .env des Servers.',
  saved: 'In den Katalog übernommen.',

  reportTitle: 'Import-Bericht',
  reportEmpty: 'Alle Dateien wurden fehlerfrei gelesen.',
  reportFile: 'Datei',
  reportProblem: 'Befund',
  notes: 'Hinweise',

  source: 'Quelle',
  sourceKindUpload: 'Upload',
  sourceKindDatabase: 'Datenbank',
  sourceKindImported: 'geladen',
  sourceKindSeed: 'mitgeliefert',
  dataStatus: 'Daten',
  none: 'keine',
  cancel: 'Abbrechen',
  reset: 'Zurücksetzen',
  help: 'Hilfe',
};

const en: Translations = {
  appTitle: 'Dictionary Graph',
  toolSuite: 'LexoTerm Tools',
  language: 'Language',
  theme: 'Appearance',
  themeLight: 'Light',
  themeDark: 'Dark',
  layout: 'Layout',
  layoutLeft: 'Configuration left',
  layoutRight: 'Configuration right',
  layoutTop: 'Configuration on top',
  pinNavigation: 'Pin navigation',
  pinParameters: 'Pin parameters',
  parameters: 'Parameters',
  navigation: 'Navigation',
  commands: 'Commands',
  commandPlaceholder: 'Command, module, data source …',
  close: 'Close',
  menu: 'Menu',

  navStart: 'Start',
  navIntro: 'Introduction',
  navData: 'Data',
  navGraph: 'Graph',
  navDisplay: 'Display',
  navReport: 'Import report',
  navCatalogue: 'Catalogue',

  dataTitle: 'Choose data',
  sourceUpload: 'Upload',
  sourceDatabase: 'Database',
  sourceImport: 'Load graph',
  sourceCatalogue: 'Catalogue',
  uploadHint: 'TEI Lex-0 files: individual XML files, a ZIP archive (it will be extracted), '
    + 'or an entire folder (subfolders are preserved).',
  chooseFiles: 'Choose files',
  chooseFolder: 'Choose folder',
  uploading: 'Uploading …',
  filesLoaded: 'files loaded',
  importHint: 'Load a finished graph — JSON with nodes and links, or CSV with '
    + 'source_node, target_node, type.',
  chooseGraphFile: 'Choose graph file',
  catalogueHint: 'Stored, precomputed graphs.',
  catalogueEmpty: 'The catalogue is empty.',
  load: 'Load',
  loading: 'Loading …',
  continue_: 'Continue',

  dbNotConfigured: 'No database access configured (.env: WBDB_READER_USER / WBDB_READER_PASSWORD).',
  dbUnreachable: 'No connection to the database.',
  dbQueryFailed: 'Database reached, but the query failed.',
  dbNoTl0Found: 'Database reached. No data in TEI Lex-0 format was found.',
  dbReached: 'Database reached',
  dbNotBuilt: 'No article index built yet. In the repository: tools/reindex.py.',
  dbNoResources: 'No dictionaries released.',
  dbNoTl0: 'This holding has no TEI Lex-0 derivatives yet — no graph can be drawn from it. '
    + 'In the pdl-lt-wbdb repository, ingest/erzeuge_tl0.py creates them.',
  dbNoRelations: 'without relations',
  dbSearchPlaceholder: 'Search lemma or article ID …',
  dbArticles: 'articles',
  dbWithTl0: 'with TL0',
  dbWithRelations: 'with relations',
  dbSelected: 'selected',
  dbNoRelationsWarning: 'No article in this dictionary carries relations — the selection '
    + 'would yield an empty graph.',

  buildTitle: 'Build graph',
  buildAction: 'Build graph',
  building: 'Building …',
  buildEmpty: 'The data contains no references — there is nothing to draw.',
  noDataYet: 'No data chosen yet.',
  chooseDataFirst: 'Choose data first.',

  displayTitle: 'Display',
  relations: 'Relations',
  relationCompound: 'Compounds',
  relationDerivative: 'Derivatives',
  relationFamily: 'Word family',
  relationEtymology: 'Etymology',
  relationEmptyHint: 'This type does not occur in the loaded data.',
  minDegree: 'Minimum degree',
  minDegreeHint: 'Hides nodes with fewer connections. Applied on the server — a higher '
    + 'value also downloads less.',
  showLabels: 'Node labels',
  showEdgeLabels: 'Edge labels',
  graphTheme: 'Colour scheme',
  graphLayout: 'Arrangement',
  layoutForce: 'Force-directed',
  layoutRadial: 'Radial',
  resetView: 'Reset view',
  centerGraph: 'Centre',
  searchNode: 'Find node …',

  stats: 'Figures',
  nodes: 'nodes',
  edges: 'edges',
  articles: 'articles',
  files: 'files',
  resolved: 'resolved',
  unresolved: 'reference only',
  unresolvedHint: 'Nodes without an article of their own in the loaded holding. For a '
    + 'single letter this is the norm — references point beyond the letter boundary.',
  duplicateIds: 'duplicate IDs',
  duplicateIdsHint: 'Two articles sharing an xml:id become one node with merged edges.',
  duration: 'Duration',
  shown: 'shown',
  ofTotal: 'of',

  export: 'Export',
  exportJSON: 'JSON',
  exportCSV: 'CSV',
  exportSVG: 'SVG',
  exportPNG: 'PNG',
  resolution: 'Resolution',
  save: 'Save',
  saveToCatalogue: 'Add to catalogue',
  saveTitle: 'Title',
  saveTitleEn: 'Title (English)',
  adminToken: 'Access token',
  adminTokenHint: 'The catalogue is write-protected; the token is in the server’s .env.',
  saved: 'Added to the catalogue.',

  reportTitle: 'Import report',
  reportEmpty: 'All files were read without errors.',
  reportFile: 'File',
  reportProblem: 'Finding',
  notes: 'Notes',

  source: 'Source',
  sourceKindUpload: 'Upload',
  sourceKindDatabase: 'Database',
  sourceKindImported: 'loaded',
  sourceKindSeed: 'bundled',
  dataStatus: 'Data',
  none: 'none',
  cancel: 'Cancel',
  reset: 'Reset',
  help: 'Help',
};

export const translations: Record<UILanguage, Translations> = { de, en };

export function getTranslation(language: UILanguage): Translations {
  return translations[language] ?? translations.de;
}

/** Zahlen in der jeweiligen Sprache — 30.513 gegen 30,513. */
export function formatNumber(value: number, language: UILanguage): string {
  return value.toLocaleString(language === 'de' ? 'de-DE' : 'en-GB');
}
