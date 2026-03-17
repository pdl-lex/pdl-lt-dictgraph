// Graph Control Panel - Theme, Layout, Filters, Legend, Stats

import { Paper, Box, Title, Stack, Text, Group, SegmentedControl, Switch, Slider, Badge, Divider, Checkbox } from '@mantine/core';
import { GraphDisplayConfig, GraphThemeName, LayoutType, RelationType } from '../types/graph';
import { graphThemes } from '../config/graphThemes';
import { UILanguage, getTranslation } from '../config/i18n';

interface GraphControlPanelProps {
  displayConfig: GraphDisplayConfig;
  stats: {
    totalNodes: number;
    totalEdges: number;
    filteredNodes: number;
    filteredEdges: number;
  };
  uiLanguage: UILanguage;
  onThemeChange: (theme: GraphThemeName) => void;
  onLayoutChange: (layout: LayoutType) => void;
  onToggleLabels: () => void;
  onToggleEdgeLabels: () => void;
  onMinDegreeChange: (val: number) => void;
  onToggleRelation: (type: RelationType) => void;
}


const relationColors: Record<RelationType, string> = {
  compound: '#3ba55d',
  derivative: '#ed4245',
  family: '#faa61a',
  etymology: '#5865f2',
};

const relationLabelsDe: Record<RelationType, string> = {
  compound: 'Komposita',
  derivative: 'Ableitungen',
  family: 'Wortfamilie',
  etymology: 'Etymologie',
};
const relationLabelsEn: Record<RelationType, string> = {
  compound: 'Compounds',
  derivative: 'Derivatives',
  family: 'Word Family',
  etymology: 'Etymology',
};

export const GraphControlPanel = ({
  displayConfig,
  stats,
  uiLanguage,
  onThemeChange,
  onLayoutChange,
  onToggleLabels,
  onToggleEdgeLabels,
  onMinDegreeChange,
  onToggleRelation,
}: GraphControlPanelProps) => {
  const t = getTranslation(uiLanguage);
  const relationLabels = uiLanguage === 'de' ? relationLabelsDe : relationLabelsEn;

  const themeOptions = Object.values(graphThemes).map((th) => ({
    value: th.name,
    label: uiLanguage === 'de' ? th.labelDe : th.labelEn,
  }));

  const layoutOptions = [
    { value: 'force', label: t.controlsLayoutForce },
    { value: 'radial', label: t.controlsLayoutRadial },
  ];

  return (
    <Paper
      shadow="sm"
      radius="md"
      style={{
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
        <Title order={4} style={{ color: '#003835' }}>
          {t.controlsTitle}
        </Title>
      </Box>

      <Box p="md" style={{ flex: 1, overflowY: 'auto' }}>
        <Stack gap="md">
          {/* Theme */}
          <Stack gap="xs">
            <Text size="sm" fw={500}>
              {t.controlsTheme}
            </Text>
            <SegmentedControl
              value={displayConfig.theme}
              onChange={(v) => onThemeChange(v as GraphThemeName)}
              data={themeOptions}
              size="xs"
              fullWidth
              styles={{ label: { fontSize: '11px' } }}
            />
          </Stack>

          <Divider />

          {/* Layout */}
          <Stack gap="xs">
            <Text size="sm" fw={500}>
              {t.controlsLayout}
            </Text>
            <SegmentedControl
              value={displayConfig.layout}
              onChange={(v) => onLayoutChange(v as LayoutType)}
              data={layoutOptions}
              size="xs"
              fullWidth
            />
          </Stack>

          <Divider />

          {/* Display options */}
          <Stack gap="xs">
            <Switch
              label={t.controlsShowLabels}
              size="sm"
              checked={displayConfig.showLabels}
              onChange={onToggleLabels}
              color="evergreen"
            />
            <Switch
              label={t.controlsShowEdgeLabels}
              size="sm"
              checked={displayConfig.showEdgeLabels}
              onChange={onToggleEdgeLabels}
              color="evergreen"
            />
          </Stack>

          <Divider />

          {/* Min Degree */}
          <Stack gap="xs">
            <Group justify="space-between">
              <Text size="sm" fw={500}>
                {t.controlsMinDegree}
              </Text>
              <Badge size="sm" variant="light">
                {displayConfig.minDegree}
              </Badge>
            </Group>
            <Slider
              min={1}
              max={20}
              step={1}
              value={displayConfig.minDegree}
              onChange={onMinDegreeChange}
              size="sm"
              color="evergreen"
              marks={[
                { value: 1, label: '1' },
                { value: 10, label: '10' },
                { value: 20, label: '20' },
              ]}
            />
          </Stack>

          <Divider />

          {/* Active relations */}
          <Stack gap="xs">
            <Text size="sm" fw={500}>
              {t.controlsActiveRelations}
            </Text>
            {(['compound', 'derivative', 'family', 'etymology'] as RelationType[]).map((rt) => (
              <Group key={rt} gap="xs" align="center">
                <Checkbox
                  size="sm"
                  checked={displayConfig.activeRelations.has(rt)}
                  onChange={() => onToggleRelation(rt)}
                  color="evergreen"
                />
                <Box
                  style={{
                    width: 12,
                    height: 3,
                    backgroundColor: relationColors[rt],
                    borderRadius: 2,
                    flexShrink: 0,
                  }}
                />
                <Text size="sm">{relationLabels[rt]}</Text>
              </Group>
            ))}
          </Stack>

          <Divider />

          {/* Stats */}
          <Stack gap="xs">
            <Text size="sm" fw={500}>
              {t.controlsStats}
            </Text>
            <Group gap="xs">
              <Stack gap={2} align="center">
                <Text size="xs" c="dimmed">
                  {t.controlsStatsNodes}
                </Text>
                <Badge color="evergreen" variant="filled" size="sm">
                  {stats.filteredNodes}
                  {stats.filteredNodes !== stats.totalNodes && (
                    <Text span c="dimmed" size="xs">
                      {' '}/ {stats.totalNodes}
                    </Text>
                  )}
                </Badge>
              </Stack>
              <Stack gap={2} align="center">
                <Text size="xs" c="dimmed">
                  {t.controlsStatsEdges}
                </Text>
                <Badge color="blue" variant="filled" size="sm">
                  {stats.filteredEdges}
                  {stats.filteredEdges !== stats.totalEdges && (
                    <Text span c="dimmed" size="xs">
                      {' '}/ {stats.totalEdges}
                    </Text>
                  )}
                </Badge>
              </Stack>
            </Group>
          </Stack>

          <Divider />

          {/* Legend - Nodes */}
          <Stack gap="xs">
            <Text size="xs" fw={500} c="dimmed">
              {t.controlsLegendNodes}
            </Text>
            {(
              [
                { role: 'source', label: t.controlsNodeSource, color: '#006844' },
                { role: 'target', label: t.controlsNodeTarget, color: '#307767' },
                { role: 'bidirectional', label: t.controlsNodeBidirectional, color: '#b7c8c1' },
              ] as const
            ).map((item) => (
              <Group key={item.role} gap="xs" align="center">
                <Box
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    backgroundColor: item.color,
                    flexShrink: 0,
                  }}
                />
                <Text size="xs">{item.label}</Text>
              </Group>
            ))}
          </Stack>

          {/* Legend - Edges */}
          <Stack gap="xs">
            <Text size="xs" fw={500} c="dimmed">
              {t.controlsLegendEdges}
            </Text>
            {(['compound', 'derivative', 'family', 'etymology'] as RelationType[]).map((rt) => (
              <Group key={rt} gap="xs" align="center">
                <Box
                  style={{
                    width: 16,
                    height: 3,
                    backgroundColor: relationColors[rt],
                    borderRadius: 2,
                    flexShrink: 0,
                  }}
                />
                <Text size="xs">{relationLabels[rt]}</Text>
              </Group>
            ))}
          </Stack>
        </Stack>
      </Box>
    </Paper>
  );
};
