import React, { useState, useEffect, useRef } from "react";
import { motion } from "motion/react";
import * as d3 from "d3";
import { computeMonthSentimentTrend, SentimentDataPoint } from "./SentimentTimeline";
import { Activity, TrendingUp, TrendingDown, Clock, ShieldCheck } from "lucide-react";

interface ReportSentimentTrendProps {
  symbol: string;
  currentScore: number;
}

export const ReportSentimentTrend: React.FC<ReportSentimentTrendProps> = ({
  symbol,
  currentScore,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 600, height: 160 });
  const [hoveredPoint, setHoveredPoint] = useState<{
    x: number;
    y: number;
    date: Date;
    raw: number;
    ma: number;
  } | null>(null);

  // 1. Fetch 30-day standard sentiment values
  const monthData = computeMonthSentimentTrend(symbol, currentScore);

  // 2. Calculate sliding 5-day moving average using D3
  const windowSize = 5;
  const trendData = monthData.map((d, index) => {
    const start = Math.max(0, index - windowSize + 1);
    const subset = monthData.slice(start, index + 1);
    const ma = d3.mean(subset, (s) => s.score) || 0;
    return {
      date: d.date,
      rawScore: d.score,
      maScore: Math.round(ma * 10) / 10, // single decimal precision
    };
  });

  const overallAvg = Math.round((d3.mean(monthData, (d) => d.score) || 0) * 10) / 10;
  const latestMA = trendData[trendData.length - 1]?.maScore || 0;
  const priorMA = trendData[Math.max(0, trendData.length - 8)]?.maScore || 0;
  const momentum = Math.round((latestMA - priorMA) * 10) / 10;

  // Responsive layout tracking
  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      if (!entries || entries.length === 0) return;
      const { width } = entries[0].contentRect;
      setDimensions({
        width: Math.max(280, width),
        height: 140,
      });
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // 3. D3 SVG Scales setup
  const margin = { top: 15, right: 15, bottom: 20, left: 30 };
  const chartWidth = dimensions.width - margin.left - margin.right;
  const chartHeight = dimensions.height - margin.top - margin.bottom;

  const xScale = d3
    .scaleTime()
    .domain(d3.extent(trendData, (d) => d.date) as [Date, Date])
    .range([0, chartWidth]);

  const yScale = d3
    .scaleLinear()
    .domain([0, 100])
    .range([chartHeight, 0]);

  // Generates d3 line for raw scores
  const rawLineGenerator = d3
    .line<(typeof trendData)[0]>()
    .x((d) => xScale(d.date))
    .y((d) => yScale(d.rawScore))
    .curve(d3.curveMonotoneX);

  // Generates d3 line for the sliding 5D moving average
  const maLineGenerator = d3
    .line<(typeof trendData)[0]>()
    .x((d) => xScale(d.date))
    .y((d) => yScale(d.maScore))
    .curve(d3.curveMonotoneX);

  const rawPath = rawLineGenerator(trendData) || "";
  const maPath = maLineGenerator(trendData) || "";

  // Pointer event tracking for high-fidelity hovering tooltip
  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mouseX = e.clientX - rect.left - margin.left;

    let closestIndex = 0;
    let minDiff = Infinity;

    trendData.forEach((pt, idx) => {
      const ptX = xScale(pt.date);
      const diff = Math.abs(ptX - mouseX);
      if (diff < minDiff) {
        minDiff = diff;
        closestIndex = idx;
      }
    });

    const activePt = trendData[closestIndex];
    if (activePt) {
      setHoveredPoint({
        x: xScale(activePt.date) + margin.left,
        y: yScale(activePt.maScore) + margin.top,
        date: activePt.date,
        raw: activePt.rawScore,
        ma: activePt.maScore,
      });
    }
  };

  const handlePointerLeave = () => {
    setHoveredPoint(null);
  };

  const dateFormatter = d3.timeFormat("%b %d");

  return (
    <div className="border border-slate-800/80 bg-slate-950/40 rounded-lg p-4 font-mono space-y-4">
      {/* Header Info Block */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-900/80 pb-3">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-400 shrink-0" />
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">
              Sentiment Trend & Moving Average
            </h4>
            <p className="text-[9px] text-slate-500">
              Calculates noise-filtered 5-day sliding sentiment curves over a 30-day context
            </p>
          </div>
        </div>

        {/* Mini stats dashboard */}
        <div className="flex items-center gap-4 text-[10px]">
          <div className="flex flex-col">
            <span className="text-[8px] text-slate-500 uppercase">30D Avg Score</span>
            <span className="text-white font-bold">{overallAvg}%</span>
          </div>
          <div className="flex flex-col border-l border-slate-800/80 pl-4">
            <span className="text-[8px] text-slate-500 uppercase">5D MA Current</span>
            <span className={`font-bold ${latestMA >= 50 ? "text-emerald-400" : "text-rose-400"}`}>
              {latestMA}%
            </span>
          </div>
          <div className="flex flex-col border-l border-slate-800/80 pl-4">
            <span className="text-[8px] text-slate-500 uppercase">Momentum</span>
            <span
              className={`font-bold flex items-center gap-0.5 ${
                momentum > 0 ? "text-emerald-500" : momentum < 0 ? "text-rose-500" : "text-slate-400"
              }`}
            >
              {momentum > 0 ? (
                <TrendingUp className="w-2.5 h-2.5" />
              ) : momentum < 0 ? (
                <TrendingDown className="w-2.5 h-2.5" />
              ) : null}
              {momentum > 0 ? "+" : ""}
              {momentum}%
            </span>
          </div>
        </div>
      </div>

      {/* SVG Canvas Container */}
      <div ref={containerRef} className="w-full relative h-[140px] select-none text-slate-400">
        {/* Dynamic Tooltip */}
        {hoveredPoint && (
          <div
            className="absolute pb-1.5 px-2.5 py-1 bg-slate-950/95 border border-emerald-500/40 text-[10px] text-white rounded shadow-xl pointer-events-none z-30 flex flex-col gap-0.5"
            style={{
              left: `${Math.min(dimensions.width - 120, Math.max(4, hoveredPoint.x - 60))}px`,
              top: `${Math.max(2, hoveredPoint.y - 52)}px`,
            }}
          >
            <span className="text-slate-500 text-[8px] uppercase font-bold">
              {dateFormatter(hoveredPoint.date)}
            </span>
            <span className="flex items-center justify-between gap-3 text-slate-300">
              Daily Vibe: <strong className="text-white">{hoveredPoint.raw}%</strong>
            </span>
            <span className="flex items-center justify-between gap-3 text-emerald-400">
              5D Mov Avg: <strong>{hoveredPoint.ma}%</strong>
            </span>
          </div>
        )}

        <svg
          width="100%"
          height="100%"
          className="overflow-visible cursor-crosshair"
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
        >
          <g transform={`translate(${margin.left}, ${margin.top})`}>
            {/* Guide Levels */}
            {[25, 50, 75].map((level) => {
              const y = yScale(level);
              const isNeutral = level === 50;
              return (
                <g key={level} className="opacity-60">
                  <line
                    x1={0}
                    y1={y}
                    x2={chartWidth}
                    y2={y}
                    stroke={isNeutral ? "rgba(59,130,246,0.3)" : "rgba(255,255,255,0.03)"}
                    strokeDasharray={isNeutral ? "0" : "3 3"}
                  />
                  <text
                    x={-6}
                    y={y + 2.5}
                    textAnchor="end"
                    fontSize="7px"
                    className={isNeutral ? "fill-blue-500/80 font-bold" : "fill-slate-600"}
                  >
                    {level}%
                  </text>
                </g>
              );
            })}

            {/* 30-Day moving average horizontal mean guide line */}
            <line
              x1={0}
              y1={yScale(overallAvg)}
              x2={chartWidth}
              y2={yScale(overallAvg)}
              stroke="rgba(16, 185, 129, 0.15)"
              strokeWidth="1"
              strokeDasharray="4 2"
            />
            <text
              x={chartWidth - 5}
              y={yScale(overallAvg) - 4}
              textAnchor="end"
              fontSize="7px"
              className="fill-emerald-500/60 font-bold uppercase tracking-wider"
            >
              30D MA Base: {overallAvg}%
            </text>

            {/* Raw Volatile Sentiment Line (Muted Dashed Background) */}
            <path
              d={rawPath}
              fill="none"
              stroke="rgba(255, 255, 255, 0.08)"
              strokeWidth="1.25"
              strokeLinecap="round"
              strokeDasharray="2 2"
            />

            {/* Glowing 5-Day Moving Average Line (Primary Trend) */}
            <path
              d={maPath}
              fill="none"
              stroke="url(#trend-ma-grad)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />

            {/* Linear Gradient for styling the Moving Average path */}
            <defs>
              <linearGradient id="trend-ma-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" />
                <stop offset="50%" stopColor="#3b82f6" />
                <stop offset="100%" stopColor="#ef4444" />
              </linearGradient>
            </defs>

            {/* Discrete timeline markers for the Moving Average */}
            {trendData.map((d, index) => {
              const cx = xScale(d.date);
              const cy = yScale(d.maScore);
              const shouldDrawNode = index === 0 || index === trendData.length - 1 || index % 5 === 0;
              if (!shouldDrawNode) return null;

              return (
                <circle
                  key={index}
                  cx={cx}
                  cy={cy}
                  r="2.5"
                  fill="#02040a"
                  stroke={d.maScore >= 50 ? "#10b981" : "#f43f5e"}
                  strokeWidth="1.5"
                />
              );
            })}

            {/* Timeline X-Axis Time indicators */}
            <g transform={`translate(0, ${chartHeight + 12})`}>
              {trendData.map((d, index) => {
                const x = xScale(d.date);
                const isMajorLabel = index === 0 || index === 10 || index === 20 || index === trendData.length - 1;
                if (!isMajorLabel) return null;

                return (
                  <text
                    key={index}
                    x={x}
                    y={0}
                    textAnchor="middle"
                    fontSize="7px"
                    className="fill-slate-600 font-bold"
                  >
                    {dateFormatter(d.date)}
                  </text>
                );
              })}
            </g>

            {/* Vertical hover line tracker */}
            {hoveredPoint && (
              <line
                x1={hoveredPoint.x - margin.left}
                y1={0}
                x2={hoveredPoint.x - margin.left}
                y2={chartHeight}
                stroke="rgba(16, 185, 129, 0.15)"
                strokeWidth="1.5"
                strokeDasharray="2 1"
                className="pointer-events-none"
              />
            )}
          </g>
        </svg>
      </div>

      {/* Footer Disclaimer/Context */}
      <p className="text-[8px] text-slate-600 flex items-center gap-1.5 pt-1.5 border-t border-slate-900/80">
        <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
        Moving Average is computed continuously via deterministic crowd sentiment walks grounded on NGX news-feed vectors.
      </p>
    </div>
  );
};
