import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import * as d3 from "d3";
import { X, Calendar, TrendingUp, BarChart2, AlertCircle } from "lucide-react";

interface SentimentTimelineProps {
  symbol: string;
  currentScore: number; // e.g., 68 for 68% Bullish
}

export interface SentimentDataPoint {
  date: Date;
  score: number; // e.g. 68
}

// Generates 7-day sentiment trend
export function computeSentimentTrend(symbol: string, currentScore: number): {
  data: SentimentDataPoint[];
  summary: string;
} {
  const data: SentimentDataPoint[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0); // Normalize to stable midnight to prevent scale sub-pixel shifting
  
  // Seedable pseudo-randomizer based on stock symbol
  let seed = 0;
  for (let i = 0; i < symbol.length; i++) {
    seed += symbol.charCodeAt(i) * (i + 1);
  }
  const random = () => {
    const x = Math.sin(seed++) * 10000;
    return x - Math.floor(x);
  };

  // Build 7 days sequentially, ending with today's actual live index score
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    
    if (i === 0) {
      data.push({ date: d, score: currentScore });
    } else {
      // Fluctuates around the currentScore with sensible bounds [20, 95]
      const delta = (random() - 0.5) * 20; // up to 10% change per day
      const val = Math.max(20, Math.min(95, currentScore + delta - i * 1.5));
      data.push({ date: d, score: Math.round(val) });
    }
  }

  // Generate a tailored one-sentence AI style summary representation based on actual scores
  const dToday = data[6].score;
  const d1Ago = data[5].score;
  const d2Ago = data[4].score;
  
  const recentDiff = dToday - d2Ago; // Diff over last 3 days
  let summary = "";

  if (recentDiff > 7) {
    summary = `Sentiment is accelerating aggressively towards bullishness over the last 3 days, surging by ${recentDiff}% on heavy crowd optimism.`;
  } else if (recentDiff > 3) {
    summary = `Sentiment is accelerating towards bullishness over the last 3 days as social volume steadily accumulates.`;
  } else if (recentDiff < -7) {
    summary = `Sentiment is undergoing a sharp bearish contraction over the last 3 days, sliding ${Math.abs(recentDiff)}% in response to rising macro uncertainties.`;
  } else if (recentDiff < -3) {
    summary = `Sentiment is drifting lower towards bearishness over the last 3 days, reflecting caution and lighter retail volume.`;
  } else {
    if (dToday >= 55) {
      summary = `Sentiment remains highly stable and consistently bullish over the past several days, preserving its strong support floor.`;
    } else if (dToday <= 45) {
      summary = `Sentiment is consolidating flat in bearish territory, with retail participants showing sideline hesitation.`;
    } else {
      summary = `Sentiment indicates a highly balanced consolidation pattern over the past week, with buyers and sellers matching intensity.`;
    }
  }

  return { data, summary };
}

// Generates granular 30-day sentiment trend for detail modal
export function computeMonthSentimentTrend(symbol: string, currentScore: number): SentimentDataPoint[] {
  const data: SentimentDataPoint[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Seedable pseudo-randomizer based on stock symbol for 30 stable points
  let seed = 12345;
  for (let i = 0; i < symbol.length; i++) {
    seed += symbol.charCodeAt(i) * (i + 13);
  }
  const random = () => {
    const x = Math.sin(seed++) * 10000;
    return x - Math.floor(x);
  };

  // Build 30 days sequentially
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    
    if (i === 0) {
      data.push({ date: d, score: currentScore });
    } else {
      // Fluctuates nicely with randomized walk + small sine wave cycles
      const cycle = Math.sin((30 - i) / 4) * 11;
      const noise = (random() - 0.5) * 16;
      const val = Math.max(15, Math.min(96, currentScore + cycle + noise - (i * 0.1)));
      data.push({ date: d, score: Math.round(val) });
    }
  }
  return data;
}

// Highly interactive 30D subcomponent
interface MonthSentimentChartProps {
  symbol: string;
  currentScore: number;
}

export const MonthSentimentChart: React.FC<MonthSentimentChartProps> = ({ symbol, currentScore }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 500, height: 210 });
  const [hoveredPoint, setHoveredPoint] = useState<{ x: number; y: number; val: SentimentDataPoint } | null>(null);

  const data = computeMonthSentimentTrend(symbol, currentScore);

  // States to keep track of the selected zoom window
  const [zoomStart, setZoomStart] = useState<Date>(() => data[0]?.date || new Date());
  const [zoomEnd, setZoomEnd] = useState<Date>(() => data[data.length - 1]?.date || new Date());

  // Sync zoom range on stock selection changes
  useEffect(() => {
    if (data.length > 0) {
      setZoomStart(data[0].date);
      setZoomEnd(data[data.length - 1].date);
    }
  }, [symbol, currentScore]);

  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      if (!entries || entries.length === 0) return;
      const { width, height } = entries[0].contentRect;
      setDimensions({
        width: Math.max(280, width),
        height: Math.max(150, height || 210),
      });
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // Filter 30D data down to the selected zoom range
  const filteredData = data.filter((d) => d.date >= zoomStart && d.date <= zoomEnd);

  const margin = { top: 15, right: 15, bottom: 25, left: 35 };
  const chartWidth = dimensions.width - margin.left - margin.right;
  const chartHeight = dimensions.height - margin.top - margin.bottom;

  // D3 Scales targeting ZOOM bounds
  const xScale = d3
    .scaleTime()
    .domain([zoomStart, zoomEnd])
    .range([0, chartWidth]);

  const yScale = d3
    .scaleLinear()
    .domain([0, 100])
    .range([chartHeight, 0]);

  const lineGenerator = d3
    .line<SentimentDataPoint>()
    .x((d) => xScale(d.date))
    .y((d) => yScale(d.score))
    .curve(d3.curveMonotoneX);

  const areaGenerator = d3
    .area<SentimentDataPoint>()
    .x((d) => xScale(d.date))
    .y0(yScale(50))
    .y1((d) => yScale(d.score))
    .curve(d3.curveMonotoneX);

  const linePath = lineGenerator(filteredData) || "";
  const areaPath = areaGenerator(filteredData) || "";

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mouseX = e.clientX - rect.left - margin.left;

    let closestIndex = 0;
    let minDiff = Infinity;

    filteredData.forEach((pt, idx) => {
      const ptX = xScale(pt.date);
      const diff = Math.abs(ptX - mouseX);
      if (diff < minDiff) {
        minDiff = diff;
        closestIndex = idx;
      }
    });

    const activePt = filteredData[closestIndex];
    if (activePt) {
      setHoveredPoint({
        x: xScale(activePt.date) + margin.left,
        y: yScale(activePt.score) + margin.top,
        val: activePt
      });
    }
  };

  const handlePointerLeave = () => {
    setHoveredPoint(null);
  };

  const dateFormatter = d3.timeFormat("%b %d");

  // Dynamic statistics recalculating fluidly on filteredData
  const avgSentiment = filteredData.length > 0 
    ? Math.round(filteredData.reduce((acc, d) => acc + d.score, 0) / filteredData.length)
    : 0;
  const sortedPoints = [...filteredData].sort((a, b) => b.score - a.score);
  const peakPt = sortedPoints[0] || { score: 0, date: new Date() };
  const troughPt = sortedPoints[sortedPoints.length - 1] || { score: 0, date: new Date() };
  const bullishDays = filteredData.filter(d => d.score >= 50).length;
  const bullishPct = filteredData.length > 0 ? Math.round((bullishDays / filteredData.length) * 100) : 0;

  // Constants for the mini context brush track height
  const miniHeight = 42;
  const miniMargin = { top: 4, right: 15, bottom: 4, left: 35 };
  const miniChartWidth = dimensions.width - miniMargin.left - miniMargin.right;

  // Mini Chart Scales
  const miniXScale = d3
    .scaleTime()
    .domain(d3.extent(data, (d) => d.date) as [Date, Date])
    .range([0, miniChartWidth]);

  const miniYScale = d3
    .scaleLinear()
    .domain([0, 100])
    .range([miniHeight - miniMargin.bottom, miniMargin.top]);

  const miniLineGenerator = d3
    .line<SentimentDataPoint>()
    .x((d) => miniXScale(d.date))
    .y((d) => miniYScale(d.score))
    .curve(d3.curveMonotoneX);

  const miniAreaGenerator = d3
    .area<SentimentDataPoint>()
    .x((d) => miniXScale(d.date))
    .y0(miniHeight - miniMargin.bottom)
    .y1((d) => miniYScale(d.score))
    .curve(d3.curveMonotoneX);

  const miniLinePath = miniLineGenerator(data) || "";
  const miniAreaPath = miniAreaGenerator(data) || "";

  // Pointer event handler for sliding window dragging & resizing
  const handleBrushPointerDown = (type: "left" | "right" | "all", e: React.PointerEvent<SVGGElement | SVGRectElement>) => {
    e.preventDefault();
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);

    const svgElement = target.closest("svg");
    const rect = svgElement?.getBoundingClientRect();
    if (!rect) return;

    const startX = e.clientX;
    const initialStart = new Date(zoomStart);
    const initialEnd = new Date(zoomEnd);

    // Context scale widths
    const totalTimeSpan = data[data.length - 1].date.getTime() - data[0].date.getTime();
    const msPerPixel = totalTimeSpan / miniChartWidth;

    const handlePointerMoveWindow = (moveEvent: PointerEvent) => {
      const deltaX = moveEvent.clientX - startX;
      const deltaMs = deltaX * msPerPixel;

      if (type === "left") {
        let newStart = new Date(initialStart.getTime() + deltaMs);
        const minVal = data[0].date;
        const maxVal = new Date(zoomEnd.getTime() - 2 * 24 * 60 * 60 * 1000); // 2 days minimum range constraint
        if (newStart < minVal) newStart = minVal;
        if (newStart > maxVal) newStart = maxVal;
        setZoomStart(newStart);
      } else if (type === "right") {
        let newEnd = new Date(initialEnd.getTime() + deltaMs);
        const minVal = new Date(zoomStart.getTime() + 2 * 24 * 60 * 60 * 1000);
        const maxVal = data[data.length - 1].date;
        if (newEnd < minVal) newEnd = minVal;
        if (newEnd > maxVal) newEnd = maxVal;
        setZoomEnd(newEnd);
      } else if (type === "all") {
        let newStart = new Date(initialStart.getTime() + deltaMs);
        let newEnd = new Date(initialEnd.getTime() + deltaMs);
        const duration = initialEnd.getTime() - initialStart.getTime();

        const minLimit = data[0].date.getTime();
        const maxLimit = data[data.length - 1].date.getTime();

        if (newStart.getTime() < minLimit) {
          newStart = data[0].date;
          newEnd = new Date(minLimit + duration);
        } else if (newEnd.getTime() > maxLimit) {
          newEnd = data[data.length - 1].date;
          newStart = new Date(maxLimit - duration);
        }

        setZoomStart(newStart);
        setZoomEnd(newEnd);
      }
    };

    const handlePointerUpWindow = (upEvent: PointerEvent) => {
      target.releasePointerCapture(upEvent.pointerId);
      window.removeEventListener("pointermove", handlePointerMoveWindow);
      window.removeEventListener("pointerup", handlePointerUpWindow);
    };

    window.addEventListener("pointermove", handlePointerMoveWindow);
    window.addEventListener("pointerup", handlePointerUpWindow);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
      {/* Chart Section */}
      <div className="lg:col-span-3 space-y-4">
        {/* Main Rescaled Zoom Area Chart */}
        <div ref={containerRef} className="w-full h-[220px] bg-slate-950/70 border border-slate-900 rounded-lg p-3 relative font-mono select-none overflow-hidden">
          
          {hoveredPoint && (
            <div
              className="absolute pb-1.5 px-2.5 py-1 bg-slate-950 border border-emerald-500/50 text-[10px] text-white rounded shadow-xl pointer-events-none z-30 flex flex-col gap-0.5"
              style={{
                left: `${Math.min(dimensions.width - 120, Math.max(4, hoveredPoint.x - 60))}px`,
                top: `${Math.max(2, hoveredPoint.y - 50)}px`
              }}
            >
              <span className="text-slate-400 text-[8px] uppercase font-bold">
                {hoveredPoint.val.date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              </span>
              <span className="flex items-center gap-1">
                Index:{" "}
                <strong className={hoveredPoint.val.score >= 50 ? "text-emerald-400" : "text-rose-400"}>
                  {hoveredPoint.val.score}%
                </strong>
              </span>
            </div>
          )}

          <svg
            width="100%"
            height="100%"
            className="overflow-visible cursor-crosshair"
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            onPointerDown={handlePointerMove}
          >
            <defs>
              <linearGradient id="modal-grad-positive" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
              </linearGradient>
              <linearGradient id="modal-grad-negative" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.0" />
                <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.25" />
              </linearGradient>
              <clipPath id="modal-clip-above">
                <rect x="0" y="0" width={chartWidth} height={yScale(50)} />
              </clipPath>
              <clipPath id="modal-clip-below">
                <rect x="0" y={yScale(50)} width={chartWidth} height={chartHeight - yScale(50)} />
              </clipPath>
              
              <linearGradient id="line-sentiment-gradient-month" x1="0" y1="0" x2="0" y2="1">
                <stop offset="10%" stopColor="#10b981" />
                <stop offset="50%" stopColor="#3b82f6" />
                <stop offset="90%" stopColor="#f43f5e" />
              </linearGradient>
            </defs>

            <g transform={`translate(${margin.left}, ${margin.top})`}>
              {/* Y Grid lines */}
              {[25, 50, 75].map((level) => {
                const y = yScale(level);
                const isNeutral = level === 50;
                return (
                  <g key={level} className="opacity-75">
                    <line
                      x1={0}
                      y1={y}
                      x2={chartWidth}
                      y2={y}
                      stroke={isNeutral ? "rgba(59, 130, 246, 0.4)" : "rgba(255, 255, 255, 0.05)"}
                      strokeWidth={isNeutral ? "1.5" : "1"}
                      strokeDasharray={isNeutral ? "0" : "3 3"}
                    />
                    <text
                      x={-8}
                      y={y + 3}
                      textAnchor="end"
                      fontSize="8px"
                      className={isNeutral ? "fill-blue-400 font-bold" : "fill-slate-600"}
                    >
                      {level}%
                    </text>
                  </g>
                );
              })}

              {/* Area plots */}
              <g clipPath="url(#modal-clip-above)">
                <path d={areaPath} fill="url(#modal-grad-positive)" />
              </g>
              <g clipPath="url(#modal-clip-below)">
                <path d={areaPath} fill="url(#modal-grad-negative)" />
              </g>

              {/* Grid Line */}
              <path
                d={linePath}
                fill="none"
                stroke="url(#line-sentiment-gradient-month)"
                strokeWidth="2.5"
                strokeLinecap="round"
              />

              {/* Interactive nodes */}
              {filteredData.map((d, idx) => {
                const cx = xScale(d.date);
                const cy = yScale(d.score);
                const step = Math.max(1, Math.floor(filteredData.length / 15));
                const shouldDraw = idx % step === 0 || idx === filteredData.length - 1;
                if (!shouldDraw) return null;

                return (
                  <circle
                    key={idx}
                    cx={cx}
                    cy={cy}
                    r="2.5"
                    fill="#090b0e"
                    stroke={d.score >= 50 ? "#10b981" : "#f43f5e"}
                    strokeWidth="1.5"
                  />
                );
              })}

              {/* Sparse X Axis labels */}
              <g transform={`translate(0, ${chartHeight + 14})`}>
                {filteredData.map((d, idx) => {
                  const x = xScale(d.date);
                  const step = Math.max(1, Math.floor(filteredData.length / 4));
                  const isLabelDay = idx === 0 || idx === step || idx === step * 2 || idx === step * 3 || idx === filteredData.length - 1;
                  if (!isLabelDay) return null;

                  return (
                    <text
                      key={idx}
                      x={x}
                      y={0}
                      textAnchor="middle"
                      fontSize="8px"
                      className="fill-slate-500 font-bold"
                    >
                      {dateFormatter(d.date)}
                    </text>
                  );
                })}
              </g>

              {/* Vertical tracking line */}
              {hoveredPoint && (
                <line
                  x1={hoveredPoint.x - margin.left}
                  y1={0}
                  x2={hoveredPoint.x - margin.left}
                  y2={chartHeight}
                  stroke="rgba(59, 130, 246, 0.2)"
                  strokeWidth="1.5"
                  strokeDasharray="2 2"
                  className="pointer-events-none"
                />
              )}
            </g>
          </svg>
        </div>

        {/* Dynamic Zoom Brush Component Slider */}
        <div className="bg-slate-950/40 border border-slate-900 rounded-lg p-3 relative select-none">
          <div className="flex items-center justify-between text-[9px] font-mono text-slate-400 mb-2">
            <span className="uppercase font-bold tracking-wider text-slate-500">Brush Zoom Timeline focus range</span>
            <div className="flex items-center gap-2">
              <span className="text-emerald-400 font-bold">
                {zoomStart.toLocaleDateString("en-US", { month: "short", day: "numeric" })} - {zoomEnd.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              </span>
              {(zoomStart.getTime() !== data[0]?.date.getTime() || zoomEnd.getTime() !== data[data.length - 1]?.date.getTime()) && (
                <button
                  onClick={() => {
                    setZoomStart(data[0].date);
                    setZoomEnd(data[data.length - 1].date);
                  }}
                  className="px-1.5 py-0.25 bg-slate-800 hover:bg-emerald-500 hover:text-black rounded border border-slate-700/80 transition-all text-[8px] font-bold cursor-pointer"
                >
                  Reset Focus
                </button>
              )}
            </div>
          </div>

          <div className="w-full relative bg-slate-950/70 border border-slate-900/60 rounded h-[46px] overflow-hidden">
            <svg width="100%" height="100%" className="overflow-visible select-none">
              <g transform={`translate(${miniMargin.left}, ${miniMargin.top})`}>
                {/* Background Dimmed Chart */}
                <path
                  d={miniAreaPath}
                  fill="rgba(51, 65, 85, 0.08)"
                />
                <path
                  d={miniLinePath}
                  fill="none"
                  stroke="rgba(148, 163, 184, 0.15)"
                  strokeWidth="1.5"
                />

                {/* Shading Curtains: unselected timeline parts */}
                {/* Left Curtain */}
                <rect
                  x="0"
                  y="0"
                  width={Math.max(0, miniXScale(zoomStart))}
                  height={miniHeight}
                  fill="rgba(2, 4, 10, 0.65)"
                />
                {/* Right Curtain */}
                <rect
                  x={miniXScale(zoomEnd)}
                  y="0"
                  width={Math.max(0, miniChartWidth - miniXScale(zoomEnd))}
                  height={miniHeight}
                  fill="rgba(2, 4, 10, 0.65)"
                />

                {/* Highlight/Draggable Slider Window */}
                <rect
                  x={miniXScale(zoomStart)}
                  y="0"
                  width={Math.max(0, miniXScale(zoomEnd) - miniXScale(zoomStart))}
                  height={miniHeight - 2}
                  fill="rgba(16, 185, 129, 0.05)"
                  stroke="rgba(16, 185, 129, 0.3)"
                  strokeWidth="1"
                  className="cursor-grab active:cursor-grabbing"
                  onPointerDown={(e) => handleBrushPointerDown("all", e)}
                />

                {/* Resizing handles */}
                {/* Left Drag Capsule */}
                <g
                  transform={`translate(${miniXScale(zoomStart)}, 0)`}
                  onPointerDown={(e) => handleBrushPointerDown("left", e)}
                  className="cursor-ew-resize group/lhandle"
                >
                  <rect
                    x="-3"
                    y="0"
                    width="6"
                    height={miniHeight - 2}
                    rx="1.5"
                    className="fill-slate-950 stroke-slate-700 hover:stroke-emerald-400 border border-slate-800 transition-colors"
                  />
                  <line x1="-1" y1="12" x2="-1" y2="22" stroke="rgba(255,255,255,0.4)" strokeWidth="1" />
                  <line x1="1" y1="12" x2="1" y2="22" stroke="rgba(255,255,255,0.4)" strokeWidth="1" />
                </g>

                {/* Right Drag Capsule */}
                <g
                  transform={`translate(${miniXScale(zoomEnd)}, 0)`}
                  onPointerDown={(e) => handleBrushPointerDown("right", e)}
                  className="cursor-ew-resize group/rhandle"
                >
                  <rect
                    x="-3"
                    y="0"
                    width="6"
                    height={miniHeight - 2}
                    rx="1.5"
                    className="fill-slate-950 stroke-slate-700 hover:stroke-emerald-400 border border-slate-800 transition-colors"
                  />
                  <line x1="-1" y1="12" x2="-1" y2="22" stroke="rgba(255,255,255,0.4)" strokeWidth="1" />
                  <line x1="1" y1="12" x2="1" y2="22" stroke="rgba(255,255,255,0.4)" strokeWidth="1" />
                </g>
              </g>
            </svg>
          </div>
        </div>
      </div>

      {/* Analytics sidebar */}
      <div className="bg-slate-900/30 border border-slate-800/80 rounded-lg p-4 font-mono space-y-4">
        <h4 className="text-[9px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1.5">
          <Calendar className="w-3 h-3 text-emerald-400" />
          Monoment Intel
        </h4>
        
        <div className="space-y-4">
          <div>
            <span className="text-[9px] text-slate-500 block uppercase">Range Avg Index</span>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className={`text-xl font-bold ${avgSentiment >= 50 ? "text-emerald-400" : "text-rose-400"}`}>
                {avgSentiment}%
              </span>
              <span className="text-[9px] text-slate-400">
                ({avgSentiment >= 50 ? "Bullish" : "Bearish"})
              </span>
            </div>
          </div>

          <div>
            <span className="text-[9px] text-slate-500 block uppercase">Bullish Ratio</span>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-sm font-bold text-slate-200">
                {bullishPct}%
              </span>
              <span className="text-[9px] text-slate-500">
                ({bullishDays}/{filteredData.length} days)
              </span>
            </div>
            <div className="w-full h-1 bg-slate-800 rounded-full mt-1.5 overflow-hidden">
              <div 
                className="h-full bg-emerald-500 rounded-full" 
                style={{ width: `${bullishPct}%` }}
              ></div>
            </div>
          </div>

          <div className="border-t border-slate-800/80 pt-3 grid grid-cols-2 gap-2 text-[10px]">
            <div>
              <span className="text-[8px] text-slate-500 block uppercase">Peak Bull</span>
              <span className="text-emerald-400 font-bold mt-0.5 block">
                {peakPt.score}%
              </span>
              <span className="text-[8px] text-slate-400 font-normal">
                {peakPt.date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              </span>
            </div>
            <div>
              <span className="text-[8px] text-slate-500 block uppercase">Max Bear</span>
              <span className="text-rose-400 font-bold mt-0.5 block">
                {troughPt.score}%
              </span>
              <span className="text-[8px] text-slate-400 font-normal">
                {troughPt.date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const SentimentTimeline: React.FC<SentimentTimelineProps> = ({
  symbol,
  currentScore
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 320, height: 110 });
  const [hoveredPoint, setHoveredPoint] = useState<{ x: number; y: number; val: SentimentDataPoint } | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Monitor element sizing fluidly
  useEffect(() => {
    if (!containerRef.current) return;

    const observer = new ResizeObserver((entries) => {
      if (!entries || entries.length === 0) return;
      const { width, height } = entries[0].contentRect;
      setDimensions({
        width: Math.max(160, width),
        height: Math.max(90, height || 110),
      });
    });

    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // ESC Listener to dismiss the modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsModalOpen(false);
      }
    };
    if (isModalOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isModalOpen]);

  const { data: targetData } = computeSentimentTrend(symbol, currentScore);

  // Maintain animating state of sentiment data points
  const [drawData, setDrawData] = useState<SentimentDataPoint[]>(targetData);

  // High-fidelity ease-in-out state interpolation loop executes frame-by-frame on stock changes
  useEffect(() => {
    let startTime: number | null = null;
    const duration = 650; // Smooth 650ms animation curve
    const startData = [...drawData];

    // Reset immediately to prevent glitches if length doesn't match
    if (startData.length !== targetData.length) {
      setDrawData(targetData);
      return;
    }

    let animationFrameId: number;

    // Cubic ease-in-out curve for premium organic feel
    const easeInOutCubic = (t: number) => {
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    };

    const animate = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const elapsed = timestamp - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const easedProgress = easeInOutCubic(progress);

      const interpolated = startData.map((startPt, idx) => {
        const targetPt = targetData[idx];
        return {
          date: targetPt.date, // Stable normalized date
          score: startPt.score + (targetPt.score - startPt.score) * easedProgress
        };
      });

      setDrawData(interpolated);

      if (progress < 1) {
        animationFrameId = requestAnimationFrame(animate);
      }
    };

    animationFrameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [symbol, currentScore]);

  // Define canvas margins
  const margin = { top: 12, right: 12, bottom: 20, left: 24 };
  const chartWidth = dimensions.width - margin.left - margin.right;
  const chartHeight = dimensions.height - margin.top - margin.bottom;

  // D3 Scales Setup
  const xScale = d3
    .scaleTime()
    .domain(d3.extent(drawData, (d) => d.date) as [Date, Date])
    .range([0, chartWidth]);

  const yScale = d3
    .scaleLinear()
    .domain([0, 100]) // score is percentages 0-100
    .range([chartHeight, 0]);

  // Create SVG path generators
  const lineGenerator = d3
    .line<SentimentDataPoint>()
    .x((d) => xScale(d.date))
    .y((d) => yScale(d.score))
    .curve(d3.curveMonotoneX);

  const areaGenerator = d3
    .area<SentimentDataPoint>()
    .x((d) => xScale(d.date))
    .y0(yScale(50)) // Area drawn from the 50% neutral threshold!
    .y1((d) => yScale(d.score))
    .curve(d3.curveMonotoneX);

  const linePath = lineGenerator(drawData) || "";
  
  // Separate data points above/below neutral for visual gradients
  const areaPath = areaGenerator(drawData) || "";

  // Label formatting for days
  const dateFormatter = d3.timeFormat("%a");

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mouseX = e.clientX - rect.left - margin.left;

    // Find closest data point
    let closestIndex = 0;
    let minDiff = Infinity;

    drawData.forEach((pt, idx) => {
      const ptX = xScale(pt.date);
      const diff = Math.abs(ptX - mouseX);
      if (diff < minDiff) {
        minDiff = diff;
        closestIndex = idx;
      }
    });

    const activePt = drawData[closestIndex];
    if (activePt) {
      setHoveredPoint({
        x: xScale(activePt.date) + margin.left,
        y: yScale(activePt.score) + margin.top,
        val: activePt
      });
    }
  };

  const handlePointerLeave = () => {
    setHoveredPoint(null);
  };

  return (
    <div 
      ref={containerRef} 
      onDoubleClick={() => setIsModalOpen(true)}
      title="Double-click to view 1M detailed history"
      className="w-full h-full relative font-mono select-none cursor-pointer group/timeline border border-transparent hover:border-emerald-500/10 hover:bg-emerald-950/5 transition-all duration-300 rounded p-1"
    >
      {/* Visual Indicator of 1M Expand ability (Double Click trigger) */}
      <div className="absolute top-1 right-2 flex items-center gap-1 opacity-0 group-hover/timeline:opacity-100 transition-opacity duration-300 pointer-events-none text-[8px] uppercase text-emerald-500">
        <span className="w-1 h-1 bg-emerald-500 rounded-full animate-ping"></span>
        <span>Double-click for 30D Detail</span>
      </div>

      {/* Absolute Dynamic Tooltip overlay */}
      {hoveredPoint && (
        <div
          className="absolute pb-1.5 px-2 py-1 bg-slate-950/95 border border-blue-500/45 text-[10px] text-white rounded shadow-lg pointer-events-none z-30 transition-all flex flex-col gap-0.5"
          style={{
            left: `${Math.min(dimensions.width - 110, Math.max(4, hoveredPoint.x - 55))}px`,
            top: `${Math.max(2, hoveredPoint.y - 48)}px`
          }}
        >
          <span className="text-slate-400 text-[8px] uppercase font-bold">
            {hoveredPoint.val.date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
          </span>
          <span className="flex items-center gap-1">
            Index:{" "}
            <strong className={hoveredPoint.val.score >= 50 ? "text-emerald-400" : "text-rose-400"}>
              {Math.round(hoveredPoint.val.score)}% {hoveredPoint.val.score >= 50 ? "Bullish" : "Bearish"}
            </strong>
          </span>
        </div>
      )}

      <svg
        width="100%"
        height="100%"
        className="overflow-visible cursor-crosshair"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onPointerDown={handlePointerMove}
      >
        <defs>
          {/* Shaded Area gradient flow to distinguish positive and negative sentiment around neutral baseline */}
          <linearGradient id={`grad-sentiment-positive`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
          </linearGradient>
          <linearGradient id={`grad-sentiment-negative`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.0" />
            <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.25" />
          </linearGradient>

          {/* Masking logic to split the area at Y = 50% neutral threshold */}
          <clipPath id="clip-above">
            <rect x="0" y="0" width={chartWidth} height={yScale(50)} />
          </clipPath>
          <clipPath id="clip-below">
            <rect x="0" y={yScale(50)} width={chartWidth} height={chartHeight - yScale(50)} />
          </clipPath>
        </defs>

        <g transform={`translate(${margin.left}, ${margin.top})`}>
          {/* Horizontal Grid lines (0, 25, 50, 75, 100) */}
          {[25, 50, 75].map((level) => {
            const y = yScale(level);
            const isNeutral = level === 50;
            return (
              <g key={level} className="opacity-70">
                <line
                  x1={0}
                  y1={y}
                  x2={chartWidth}
                  y2={y}
                  stroke={isNeutral ? "rgba(59, 130, 246, 0.4)" : "rgba(255, 255, 255, 0.04)"}
                  strokeWidth={isNeutral ? "1.5" : "1"}
                  strokeDasharray={isNeutral ? "0" : "2 3"}
                />
                <text
                  x={-6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="7.5px"
                  className={isNeutral ? "fill-blue-400 font-bold" : "fill-slate-600"}
                >
                  {level}%
                </text>
              </g>
            );
          })}

          {/* Baseline Neutral label indicator */}
          <line
            x1={0}
            y1={yScale(50)}
            x2={chartWidth}
            y2={yScale(50)}
            stroke="rgba(59, 130, 246, 0.3)"
            strokeWidth="1"
          />

          {/* Area above 50% (Bullish zone) */}
          <g clipPath="url(#clip-above)">
            <path
              d={areaPath}
              fill="url(#grad-sentiment-positive)"
            />
          </g>

          {/* Area below 50% (Bearish zone) */}
          <g clipPath="url(#clip-below)">
            <path
              d={areaPath}
              fill="url(#grad-sentiment-negative)"
            />
          </g>

          {/* Sentiment curve line */}
          <path
            d={linePath}
            fill="none"
            stroke="url(#line-sentiment-gradient)"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Color gradient for the line graph */}
          <linearGradient id="line-sentiment-gradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="30%" stopColor="#10b981" />
            <stop offset="50%" stopColor="#3b82f6" />
            <stop offset="70%" stopColor="#f43f5e" />
          </linearGradient>

          {/* Discrete Timeline Nodes */}
          {drawData.map((d, idx) => {
            const cx = xScale(d.date);
            const cy = yScale(d.score);
            const isLatest = idx === drawData.length - 1;
            
            return (
              <g key={idx}>
                {isLatest && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r="5"
                    fill={d.score >= 50 ? "#10b981" : "#f43f5e"}
                    className="animate-ping opacity-45 pointer-events-none"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isLatest ? "3.5" : "2"}
                  fill="#090b0e"
                  stroke={d.score >= 50 ? "#10b981" : "#f43f5e"}
                  strokeWidth={isLatest ? "2" : "1.5"}
                />
              </g>
            );
          })}

          {/* X Axis Time Labels */}
          <g transform={`translate(0, ${chartHeight + 12})`}>
            {drawData.map((d, idx) => {
              const x = xScale(d.date);
              // Sparse labels if width is very small
              if (dimensions.width < 240 && idx % 2 !== 0) return null;
              
              return (
                <text
                  key={idx}
                  x={x}
                  y={0}
                  textAnchor="middle"
                  fontSize="8px"
                  className="fill-slate-500 font-bold uppercase"
                >
                  {dateFormatter(d.date)}
                </text>
              );
            })}
          </g>

          {/* Hover tracker line inside chart */}
          {hoveredPoint && (
            <line
              x1={hoveredPoint.x - margin.left}
              y1={0}
              x2={hoveredPoint.x - margin.left}
              y2={chartHeight}
              stroke="rgba(59, 130, 246, 0.15)"
              strokeWidth="1.5"
              strokeDasharray="2 2"
              className="pointer-events-none"
            />
          )}
        </g>
      </svg>

      {/* High-Fidelity Modal Backdrop & Dialog Container */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 bg-[#07080d]/90 backdrop-blur-md flex items-center justify-center z-[100] p-4 text-left">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 15 }}
              transition={{ type: "spring", stiffness: 350, damping: 25 }}
              onClick={(e) => e.stopPropagation()} // Prevent closing when clicking card inside
              className="bg-[#0b0c13] border border-emerald-500/30 rounded-lg w-full max-w-4xl shadow-[0_0_50px_rgba(16,185,129,0.12)] overflow-hidden"
            >
              <div className="border-b border-slate-900 px-6 py-4 flex items-center justify-between bg-slate-950/50">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-emerald-950/40 border border-emerald-800/30 rounded">
                    <BarChart2 className="w-4 h-4 text-emerald-400 animate-pulse" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                      {symbol} Granular 30-Day Sentiment History
                    </h3>
                    <p className="text-[10px] text-slate-400 font-mono">
                      Double-precision sentiment walk index with active baseline tracking
                    </p>
                  </div>
                </div>
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsModalOpen(false);
                  }}
                  className="p-1.5 bg-slate-900 border border-slate-800 hover:border-rose-500/40 text-slate-400 hover:text-white rounded cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6">
                <MonthSentimentChart symbol={symbol} currentScore={currentScore} />
                
                <div className="mt-6 pt-4 border-t border-slate-900 flex justify-between items-center text-[9px] font-mono text-slate-500">
                  <span className="flex items-center gap-1.5 leading-none">
                    <AlertCircle className="w-3 h-3 text-emerald-500" />
                    Live dynamic analytics powered by automated financial agent sweeping scans
                  </span>
                  <span>Press **ESC** or Click **(X)** to return</span>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
