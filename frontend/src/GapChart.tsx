import { useEffect, useRef, useState } from 'react';
import { init, use, type EChartsCoreOption } from 'echarts/core';
import { LineChart } from 'echarts/charts';
import {
  AriaComponent, GridComponent, MarkAreaComponent, MarkLineComponent, TooltipComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { type Fight, type GapPoint } from './api';
import { activityColors, activityLabel, CarActivity, type ActivityCar, type ActivityEvent } from './CarActivity';
import { gapLabel } from './format';

use([
  LineChart, AriaComponent, GridComponent, MarkAreaComponent,
  MarkLineComponent, TooltipComponent, CanvasRenderer,
]);

const plot = { left: 58, right: 15 };

interface Props {
  points: GapPoint[];
  from: number;
  to: number;
  cars: [ActivityCar, ActivityCar];
  events: ActivityEvent[];
  fight?: Fight;
  replayLap?: number;
}

export function GapChart({ points, from, to, cars, events, fight, replayLap }: Props) {
  const element = useRef<HTMLDivElement>(null);
  const chart = useRef<ReturnType<typeof init>>(null);
  const [activeLabel, setActiveLabel] = useState<string>();
  const [fullScale, setFullScale] = useState(false);
  const [selected, rival] = cars;
  const throughLap = replayLap ?? to;
  const active = events.find((event) => activityLabel(event) === activeLabel && event.lap >= from && event.lap <= throughLap);
  const axisMin = from === to ? from - 0.5 : from;
  const axisMax = from === to ? to + 0.5 : to;
  const magnitudes = points.flatMap(({ lap, gap_ms }) =>
    lap >= from && lap <= to && gap_ms !== null ? [Math.abs(gap_ms)] : [],
  ).sort((a, b) => a - b);
  const maxGap = Math.max(1000, magnitudes.at(-1) ?? 0);
  const typicalGap = magnitudes[Math.ceil(magnitudes.length * .95) - 1] ?? maxGap;
  const focusRange = Math.max(30_000, typicalGap * 1.2);
  const canFocus = magnitudes.length >= 20 && maxGap >= focusRange * 8;
  const range = canFocus && !fullScale ? focusRange : maxGap;
  const candidate = range / 2500;
  const magnitude = 10 ** Math.floor(Math.log10(candidate));
  const multiple = [1, 2, 5, 10].find((value) => value * magnitude >= candidate) ?? 10;
  const step = Math.max(1, multiple * magnitude);
  const yLimit = Math.ceil(range / 1000 / step) * step;
  const offScaleCount = magnitudes.filter((gap) => gap > yLimit * 1000).length;

  useEffect(() => {
    if (!element.current) return;
    const instance = init(element.current, undefined, { renderer: 'canvas' });
    chart.current = instance;
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(element.current);
    return () => {
      observer.disconnect();
      instance.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    if (!chart.current) return;
    const rangePoints = points.filter(({ lap }) => lap >= from && lap <= to);
    const visible = rangePoints.filter(({ lap }) => lap <= throughLap);
    const windows = cars.flatMap((car, index) => car.markers.filter((lap) => lap <= throughLap).flatMap((lap) => {
      const start = Math.max(axisMin, lap - 0.5);
      const end = Math.min(axisMax, lap + 1.5, throughLap + 0.5);
      return start < end ? [[{ xAxis: start, itemStyle: { color: activityColors[index] + '14' } }, { xAxis: end }]] : [];
    }));
    const fightWindow = fight && [
      { xAxis: Math.max(axisMin, fight.start_lap - 0.5), itemStyle: { color: '#b8a4ff15', borderColor: '#b8a4ff73', borderWidth: 1 } },
      { xAxis: Math.min(axisMax, fight.end_lap + 0.5) },
    ];
    const plotGap = (gap: number) => Math.max(-yLimit, Math.min(gap / 1000, yLimit));
    const gaps = visible.map((point) => plotGap(point.gap_ms ?? 0));
    const highest = Math.max(0, ...gaps);
    const lowest = Math.min(0, ...gaps);
    const zero = highest / (highest - lowest);
    const color = lowest === 0 ? '#62e4b7' : highest === 0 ? '#ff806b' : {
      type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
      colorStops: [
        { offset: 0, color: '#62e4b7' }, { offset: zero, color: '#62e4b7' },
        { offset: zero, color: '#ff806b' }, { offset: 1, color: '#ff806b' },
      ],
    };
    const referenceLines: object[] = [{ yAxis: 0 }];
    if (replayLap !== undefined && replayLap !== active?.lap) {
      referenceLines.push({ xAxis: replayLap, lineStyle: { color: '#b5c5c6', opacity: .8 } });
    }
    if (active) {
      referenceLines.push({ xAxis: active.lap, lineStyle: { color: activityColors[active.car === selected.number ? 0 : 1], width: 2 } });
    }

    const option: EChartsCoreOption = {
      animation: false,
      aria: {
        enabled: true,
        label: { description: 'Cumulative lap gap for #' + selected.number + ' versus #' + rival.number + '. Exact values are in the lap table.' },
      },
      grid: { top: 16, bottom: 34, ...plot },
      tooltip: {
        trigger: 'axis',
        renderMode: 'richText',
        confine: true,
        backgroundColor: '#182126',
        borderColor: '#425158',
        textStyle: { color: '#f0f3f2', fontSize: 12 },
        axisPointer: { type: 'line', lineStyle: { color: '#9da9ad', type: 'dashed' } },
        formatter: (items: { value?: [number, number | null] }[]) => {
          const index = items[0]?.value?.[0];
          const point = visible.find(({ lap }) => lap === index);
          if (!point) return '';
          const lines = [
            'Lap ' + point.lap,
            '#' + selected.number + ' · ' + gapLabel(point.gap_ms),
            '#' + selected.number + ' ' + (point.selected_driver ?? 'Driver unavailable'),
            '#' + rival.number + ' ' + (point.rival_driver ?? 'Driver unavailable'),
          ];
          for (const car of cars) {
            if (car.markers.includes(point.lap)) lines.push('#' + car.number + ' pit-in');
            else if (car.markers.includes(point.lap - 1)) lines.push('#' + car.number + ' lap after pit-in');
          }
          for (const event of events) {
            if (event.lap === point.lap && event.kind === 'Driver change') lines.push('#' + event.car + ' driver change');
          }
          return lines.join('\n');
        },
      },
      xAxis: {
        type: 'value',
        min: axisMin,
        max: axisMax,
        minInterval: 1,
        splitNumber: 8,
        axisLabel: {
          color: '#a3aeb3',
          fontFamily: 'monospace',
          formatter: (value: number) => Number.isInteger(value) ? String(value) : '',
          hideOverlap: true,
        },
        axisLine: { lineStyle: { color: '#3b484d' }, onZero: false },
        axisTick: { show: false },
        splitLine: { show: false },
        name: 'LAP',
        nameLocation: 'center',
        nameGap: 25,
        nameTextStyle: { color: '#a3aeb3', fontSize: 10, fontFamily: 'monospace' },
      },
      yAxis: {
        type: 'value',
        min: -yLimit,
        max: yLimit,
        interval: step,
        axisLabel: {
          color: '#a3aeb3',
          fontFamily: 'monospace',
          fontSize: 10,
          formatter: (value: number) => (value > 0 ? '+' : '') + value + 's',
        },
        splitLine: { lineStyle: { color: '#283238' } },
      },
      series: [
        {
          type: 'line',
          name: 'Gap',
          data: visible.map((point) => {
            const gap = point.gap_ms ?? 0;
            const offScale = Math.abs(gap) > yLimit * 1000;
            return {
              value: [point.lap, point.gap_ms === null ? null : plotGap(gap)],
              itemStyle: { color: gap >= 0 ? '#62e4b7' : '#ff806b' },
              symbol: offScale ? 'triangle' : 'circle',
              symbolRotate: offScale && gap < 0 ? 180 : 0,
              symbolSize: point.lap === replayLap || offScale ? 10 : from === to ? 9 : 5,
            };
          }),
          showSymbol: true,
          lineStyle: { width: 3, color },
          areaStyle: { opacity: 0.12, color },
          connectNulls: false,
          markArea: {
            silent: true,
            data: fightWindow ? [fightWindow, ...windows] : windows,
          },
          markLine: {
            silent: true,
            label: { show: false },
            symbol: 'none',
            lineStyle: { color: '#718185', type: 'dashed', width: 1 },
            data: referenceLines,
          },
        },
      ],
    };
    chart.current.setOption(option, { notMerge: true });
  }, [points, from, to, selected, rival, cars, events, fight, active, axisMin, axisMax, throughLap, replayLap, yLimit, step]);

  return (
    <>
      <div ref={element} className="gap-chart" />
      {canFocus && (
        <div className="gap-scale">
          <span>{fullScale ? 'Showing all gap values.' : `Triangles mark ${offScaleCount} gaps outside ±${yLimit}s.`}</span>
          <button type="button" className="text-button" onClick={() => setFullScale(!fullScale)}>
            {fullScale ? 'Focus on the battle' : 'Show full scale'}
          </button>
        </div>
      )}
      <CarActivity cars={cars} events={events} active={active} from={from} to={to} throughLap={throughLap}
        axisMin={axisMin} axisMax={axisMax} {...plot}
        onSelect={(event) => setActiveLabel(event && activityLabel(event))} />
    </>
  );
}
