import { Box, chakra, Table, Text } from '@chakra-ui/react';
import { type BarCustomLayerProps, type BarDatum, ResponsiveBar } from '@nivo/bar';
import { ResponsiveLine } from '@nivo/line';
import type { Slice } from '../model/stats';
import { useColorMode } from './color-mode';
import { money, moneyShort, shortDate } from './format';

const LIGHT = { bar: '#f9b1c2', income: '#b5d99c', line: '#e0607f', track: '#fff0f3', ink: '#3b1219', soft: '#7d525c', grid: '#fbe3e9' };
const DARK = { bar: '#e88fa6', income: '#8fbf73', line: '#f4a6b9', track: '#3c2830', ink: '#fdeef1', soft: '#d3b0b9', grid: '#4d343d' };
const useInk = () => (useColorMode().colorMode === 'dark' ? DARK : LIGHT);

const ROW = 46;
const PADDING = 0.78;
/** Where a bar sits inside its row, leaving room for the name above it. */
const BAR_TOP = 26;
const FONT = 'inherit';

/** Shortens the middle, because account names often differ only at the end. */
const fit = (name: string) => (name.length > 28 ? `${name.slice(0, 19)}…${name.slice(-7)}` : name);

interface RankedBarsProps {
  slices: Slice[];
  tone?: 'bar' | 'income';
  label: string;
  onPick?: (label: string) => void;
}

/** Ranked bars with each name and amount above its bar, so long names fit a phone. */
export function RankedBars({ slices, tone = 'bar', label, onPick }: RankedBarsProps) {
  const ink = useInk();
  if (!slices.length) return <Text color="fg.muted" py="3">Nothing to show yet.</Text>;
  const total = slices.reduce((t, s) => t + s.value, 0);

  const Names = ({ bars, innerWidth }: BarCustomLayerProps<BarDatum>) => (
    <g>
      {bars.map((bar) => {
        const value = Number(bar.data.value);
        const part = Math.round((value / total) * 100);
        const share = total > 0 && value >= 0 ? `  ${part < 1 ? '<1' : part}%` : '';
        const y = bar.y - 8;
        return (
          <g key={bar.key} style={{ fontFamily: FONT, fontSize: 14 }} pointerEvents="none">
            <rect x={0} y={bar.y} width={innerWidth} height={bar.height} rx={4} fill={ink.track} />
            <text x={0} y={y} fill={ink.ink}>{fit(String(bar.data.indexValue))}</text>
            <text x={innerWidth} y={y} textAnchor="end" fill={ink.ink} fontWeight={600} style={{ fontVariantNumeric: 'tabular-nums' }}>
              {money(value)}
              <tspan fill={ink.soft} fontWeight={400} xmlSpace="preserve">{share}</tspan>
            </text>
          </g>
        );
      })}
    </g>
  );

  return (
    <Box position="relative" overflow="clip" overflowClipMargin="8px" style={{ height: slices.length * ROW }}>
      {/* Nivo pads both ends of the scale, so the chart is taller than its rows and shifted up. */}
      <div style={{ position: 'absolute', insetInline: 0, top: BAR_TOP - PADDING * ROW, height: (slices.length + PADDING) * ROW }}>
        <ResponsiveBar<BarDatum>
          data={slices.map((s) => ({ label: s.label, value: s.value })).reverse()}
          keys={['value']}
          indexBy="label"
          layout="horizontal"
          margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
          padding={PADDING}
          valueScale={{ type: 'linear', min: 'auto', max: 'auto', nice: false }}
          colors={[ink[tone]]}
          borderRadius={4}
          enableLabel={false}
          enableGridY={false}
          axisLeft={null}
          axisBottom={null}
          animate={false}
          layers={[Names, 'bars']}
          isInteractive={false}
          role="img"
          ariaLabel={`${label}: ${slices.map((s) => `${s.label} ${money(s.value)}`).join(', ')}`}
        />
      </div>
      {onPick && (
        // Whole rows are tappable, since the bars themselves are too thin for a thumb.
        <Box position="absolute" inset="0">
          {slices.map((s) => (
            <chakra.button
              key={s.label}
              type="button"
              display="block"
              w="full"
              h={`${ROW}px`}
              cursor="pointer"
              borderRadius="lg"
              focusRing="inside"
              aria-label={`See ${s.label} entries, ${money(s.value)}`}
              onClick={() => onPick(s.label)}
            />
          ))}
        </Box>
      )}
    </Box>
  );
}

export function RunningTotal({ points }: { points: { x: string; y: number }[] }) {
  const ink = useInk();
  if (points.length < 2) return <Text color="fg.muted" py="3">This fills in once there are entries on two or more days.</Text>;
  const step = Math.max(1, Math.ceil((points.length - 1) / 3));
  const ticks = points.filter((_, i) => i % step === 0).map((p) => p.x);
  return (
    <>
      {/* Dragging along this chart reads its values, so it doesn't change the page. */}
      <div data-swipe="off" style={{ height: 220 }}>
        <ResponsiveLine
          data={[{ id: 'Spent so far', data: points }]}
          margin={{ top: 12, right: 24, bottom: 30, left: 46 }}
          xScale={{ type: 'point' }}
          yScale={{ type: 'linear', min: 0, max: 'auto', nice: 4 }}
          curve="monotoneX"
          colors={[ink.line]}
          lineWidth={2}
          enableArea
          areaOpacity={0.15}
          enablePoints={false}
          enableGridX={false}
          gridYValues={4}
          axisLeft={{ tickSize: 0, tickPadding: 8, tickValues: 4, format: (v) => moneyShort(Number(v)) }}
          axisBottom={{ tickSize: 0, tickPadding: 12, tickValues: ticks, format: (v) => shortDate(String(v)) }}
          theme={{
            text: { fontFamily: FONT, fontSize: 12, fill: ink.soft },
            axis: { ticks: { text: { fontSize: 12, fill: ink.soft } } },
            grid: { line: { stroke: ink.grid, strokeWidth: 1 } },
            crosshair: { line: { stroke: ink.soft, strokeWidth: 1, strokeDasharray: '0' } },
          }}
          enableSlices="x"
          enableTouchCrosshair
          animate={false}
          sliceTooltip={({ slice }) => (
            <Box bg="fg" color="bg" borderRadius="lg" px="3" py="2" fontSize="sm" whiteSpace="nowrap">
              <strong>{money(Number(slice.points[0].data.y))}</strong> by {shortDate(String(slice.points[0].data.x))}
            </Box>
          )}
        />
      </div>
      <chakra.details color="fg.muted" mt="1">
        <chakra.summary cursor="pointer" py="2.5">Show as a table</chakra.summary>
        <Table.Root size="sm">
          <Table.Header>
            <Table.Row>
              <Table.ColumnHeader>Date</Table.ColumnHeader>
              <Table.ColumnHeader textAlign="end">Spent so far</Table.ColumnHeader>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {points.map((p) => (
              <Table.Row key={p.x}>
                <Table.Cell>{shortDate(p.x)}</Table.Cell>
                <Table.Cell textAlign="end" fontVariantNumeric="tabular-nums">{money(p.y)}</Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Root>
      </chakra.details>
    </>
  );
}
