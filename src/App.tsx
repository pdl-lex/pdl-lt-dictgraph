// Main Application

import { useState } from 'react';
import {
  MantineProvider,
  AppShell,
  Box,
  Group,
  Paper,
  Drawer,
} from '@mantine/core';
import { useDisclosure, useMediaQuery } from '@mantine/hooks';
import '@mantine/core/styles.css';
import { theme } from './config/theme';
import { UILanguage } from './config/i18n';
import { useGraphState } from './hooks/useGraphState';
import { GraphData } from './types/graph';
import { Header } from './components/Header';
import { Sidebar, PageType } from './components/Sidebar';
import { DataImportPanel } from './components/DataImportPanel';
import { PrecomputedDataPanel } from './components/PrecomputedDataPanel';
import { GraphPanel } from './components/GraphPanel';
import { GraphControlPanel } from './components/GraphControlPanel';

const PADDING = 20;

function App() {
  const [uiLanguage, setUILanguage] = useState<UILanguage>('de');
  const [activePage, setActivePage] = useState<PageType>('import');
  const [mobileNavOpened, { toggle: toggleMobileNav, close: closeMobileNav }] = useDisclosure(false);
  const isMobile = useMediaQuery('(max-width: 768px)') ?? false;

  const {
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
  } = useGraphState();

  const handleDataLoaded = (data: GraphData) => {
    setGraphData(data);
  };

  const handleShowGraph = () => {
    setActivePage('graph');
    closeMobileNav();
  };

  const handlePageChange = (page: PageType) => {
    setActivePage(page);
    closeMobileNav();
  };

  const handleReset = () => {
    resetGraph();
    setActivePage('import');
    closeMobileNav();
  };

  const sidebarContent = (
    <Sidebar
      activePage={activePage}
      onPageChange={handlePageChange}
      onReset={handleReset}
      uiLanguage={uiLanguage}
    />
  );

  return (
    <MantineProvider theme={theme} defaultColorScheme="light">
      <AppShell padding={PADDING}>
        <AppShell.Main style={{ backgroundColor: '#f5f7f6' }}>
          <Box
            style={{
              height: isMobile ? undefined : `calc(100vh - ${PADDING * 2}px)`,
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--mantine-spacing-md)',
              overflow: isMobile ? undefined : 'hidden',
            }}
          >
            {/* Header bar */}
            <Paper
              shadow="sm"
              radius="md"
              style={{ backgroundColor: '#003835', flexShrink: 0, overflow: 'hidden' }}
            >
              <Header
                uiLanguage={uiLanguage}
                setUILanguage={setUILanguage}
                mobileNavOpened={mobileNavOpened}
                toggleMobileNav={toggleMobileNav}
              />
            </Paper>

            {/* Mobile nav drawer */}
            <Drawer
              opened={mobileNavOpened}
              onClose={closeMobileNav}
              size={240}
              padding="md"
              title="Navigation"
            >
              {sidebarContent}
            </Drawer>

            {/* Content row */}
            <Box style={{ flex: 1, minHeight: 0, overflow: isMobile ? undefined : 'hidden' }}>
              <Group align="flex-start" gap="md" wrap="nowrap" style={{ height: '100%', minHeight: 0 }}>
                {/* Sidebar */}
                <Box visibleFrom="sm" style={{ width: 220, flexShrink: 0, height: '100%' }}>
                  <Paper
                    shadow="sm"
                    radius="md"
                    style={{
                      height: '100%',
                      border: '1px solid #b7c8c1',
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                  >
                    {sidebarContent}
                  </Paper>
                </Box>

                {/* Main content */}
                <Box style={{ flex: 1, minWidth: 0, height: '100%' }}>
                  {activePage === 'import' && (
                    <DataImportPanel
                      uiLanguage={uiLanguage}
                      graphData={graphData}
                      onDataLoaded={handleDataLoaded}
                      onShowGraph={handleShowGraph}
                    />
                  )}

                  {activePage === 'precomputed' && (
                    <PrecomputedDataPanel
                      uiLanguage={uiLanguage}
                      onDataLoaded={handleDataLoaded}
                      onShowGraph={handleShowGraph}
                    />
                  )}

                  {activePage === 'graph' && (
                    <Box
                      style={isMobile ? {
                        overflowY: 'auto',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 'var(--mantine-spacing-md)',
                        paddingBottom: 'var(--mantine-spacing-md)',
                      } : {
                        height: '100%',
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 'var(--mantine-spacing-md)',
                      }}
                    >
                      {/* Graph: stretches to full available height */}
                      <Box style={{ flex: '7 1 0', minWidth: 0, alignSelf: 'stretch', height: isMobile ? 500 : undefined }}>
                        <GraphPanel
                          data={filteredData}
                          displayConfig={displayConfig}
                          uiLanguage={uiLanguage}
                        />
                      </Box>
                      {/* Settings: natural height, scrollable if needed (desktop only) */}
                      <Box style={{ flex: '4 1 0', minWidth: 0, ...(isMobile ? {} : { maxHeight: '100%', overflowY: 'auto' }) }}>
                        <GraphControlPanel
                          displayConfig={displayConfig}
                          stats={stats}
                          uiLanguage={uiLanguage}
                          onThemeChange={updateTheme}
                          onLayoutChange={updateLayout}
                          onToggleLabels={toggleLabels}
                          onToggleEdgeLabels={toggleEdgeLabels}
                          onMinDegreeChange={updateMinDegree}
                          onToggleRelation={toggleRelation}
                        />
                      </Box>
                    </Box>
                  )}

                  {/* Show graph hint when data is loaded but on other page */}
                  {activePage !== 'graph' && graphData.nodes.length > 0 && (
                    <Box style={{ position: 'fixed', bottom: 24, right: 24, zIndex: 100 }}>
                      {/* The "Show Graph" button in panels handles navigation */}
                    </Box>
                  )}
                </Box>
              </Group>
            </Box>
          </Box>
        </AppShell.Main>
      </AppShell>
    </MantineProvider>
  );
}

export default App;
