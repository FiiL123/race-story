import { useEffect, useRef } from 'react';
import { init, use, type EChartsCoreOption } from 'echarts/core';
import { LineChart } from 'echarts/charts';
import { AriaComponent, GridComponent, MarkLineComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { raceTime, seconds } from './format';

use([LineChart, AriaComponent, GridComponent, MarkLineComponent, TooltipComponent, CanvasRenderer]);

interface PlotPoint {
  value: [number, number | null];
  note?: string;
  itemStyle?: { color: string };
  symbol?: string;
  symbolSize?: number;
}

export interface PlotSeries {
  name: string;
  color: string;
  points: PlotPoint[];
}

interface Props {
  title: string;
  kind: 'gap' | 'pace';
  series: PlotSeries[];
  lastLap: number;
  focusLap?: number;
}

function gapTick(value: number) {
  return value >= 60_000 ? (value / 60_000).toLocaleString('en-GB', { maximumFractionDigits: 1 }) + 'm' : seconds(value, 0);
}

export function RaceLapPlot({ title, kind, series, lastLap, focusLap }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const chart = useRef<ReturnType<typeof init>>(null);

  useEffect(() => {
    if (!host.current) return;
    const instance = init(host.current, undefined, { renderer: 'canvas' });
    chart.current = instance;
    const resize = new ResizeObserver(() => instance.resize());
    resize.observe(host.current);
    return () => {
      resize.disconnect();
      instance.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    if (!chart.current) return;
    const option: EChartsCoreOption = {
      animation: false,
      aria: { enabled: true, label: { description: title } },
      grid: { left: 58, right: 19, top: 16, bottom: 36 },
      tooltip: {
        trigger: 'item',
        renderMode: 'richText',
        confine: true,
        backgroundColor: '#182126',
        borderColor: '#425158',
        textStyle: { color: '#f0f3f2', fontSize: 12 },
        formatter: ({ data, seriesName }: { data: PlotPoint; seriesName: string }) => {
          const [lap, time] = data.value;
          const value = time === null ? 'Unavailable' : kind === 'gap' ? (time === 0 ? 'Leader' : '+' + seconds(time)) : raceTime(time);
          return [seriesName + ' · Lap ' + lap, value, data.note].filter(Boolean).join('\n');
        },
      },
      xAxis: {
        type: 'value',
        min: lastLap === 1 ? .5 : 1,
        max: lastLap === 1 ? 1.5 : lastLap,
        minInterval: 1,
        splitNumber: 8,
        axisLabel: { color: '#a7b3b5', hideOverlap: true, formatter: (lap: number) => Number.isInteger(lap) ? String(lap) : '' },
        axisLine: { lineStyle: { color: '#424e53' }, onZero: false },
        splitLine: { show: false },
        name: 'LAP',
        nameLocation: 'center',
        nameGap: 25,
        nameTextStyle: { color: '#a7b3b5', fontSize: 10, fontFamily: 'monospace' },
      },
      yAxis: {
        type: 'value',
        min: kind === 'gap' ? 0 : undefined,
        scale: kind === 'pace',
        axisLabel: {
          color: '#a7b3b5', fontSize: 10,
          formatter: kind === 'gap' ? gapTick : (value: number) => raceTime(value).replace(/\.\d{3}$/, ''),
        },
        splitLine: { lineStyle: { color: '#2a3539' } },
      },
      series: series.map((line, index) => ({
        type: 'line',
        name: line.name,
        data: line.points,
        connectNulls: false,
        itemStyle: { color: line.color },
        lineStyle: { width: 2, color: line.color },
        symbolSize: kind === 'gap' ? 4 : 5,
        markLine: index === 0 && focusLap ? {
          data: [{ xAxis: focusLap }],
          label: { show: false },
          silent: true,
          symbol: 'none',
          lineStyle: { color: '#b5c5c6', opacity: .8 },
        } : undefined,
      })),
    };
    chart.current.setOption(option, { notMerge: true });
  }, [title, kind, series, lastLap, focusLap]);

  return <div ref={host} className={'race-lap-plot race-lap-plot-' + kind} />;
}
