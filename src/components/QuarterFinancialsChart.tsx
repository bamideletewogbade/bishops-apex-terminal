import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import * as d3 from "d3";
import { Building2, Landmark, TrendingUp, DollarSign } from "lucide-react";

interface QuarterRecord {
  quarter: string;
  revenue: number; // in Billions Naira
  netIncome: number; // in Billions Naira
}

// Complete realistic historical quarterly financial series for all supported NGX tickers (8-quarter depth)
const STOCKS_QUARTERLY_DATA: Record<string, QuarterRecord[]> = {
  "GTCO": [
    { quarter: "Q2 2024", revenue: 135, netIncome: 62 },
    { quarter: "Q3 2024", revenue: 140, netIncome: 66 },
    { quarter: "Q4 2024", revenue: 153, netIncome: 74 },
    { quarter: "Q1 2025", revenue: 142, netIncome: 60 },
    { quarter: "Q2 2025", revenue: 155, netIncome: 75 },
    { quarter: "Q3 2025", revenue: 162, netIncome: 79 },
    { quarter: "Q4 2025", revenue: 178, netIncome: 88 },
    { quarter: "Q1 2026", revenue: 159, netIncome: 70 },
  ],
  "MTNN": [
    { quarter: "Q2 2024", revenue: 500, netIncome: 75 },
    { quarter: "Q3 2024", revenue: 520, netIncome: 78 },
    { quarter: "Q4 2024", revenue: 580, netIncome: 90 },
    { quarter: "Q1 2025", revenue: 530, netIncome: 68 },
    { quarter: "Q2 2025", revenue: 580, netIncome: 85 },
    { quarter: "Q3 2025", revenue: 610, netIncome: 92 },
    { quarter: "Q4 2025", revenue: 670, netIncome: 105 },
    { quarter: "Q1 2026", revenue: 600, netIncome: 76 },
  ],
  "DANGCEM": [
    { quarter: "Q2 2024", revenue: 390, netIncome: 95 },
    { quarter: "Q3 2024", revenue: 410, netIncome: 100 },
    { quarter: "Q4 2024", revenue: 440, netIncome: 112 },
    { quarter: "Q1 2025", revenue: 405, netIncome: 90 },
    { quarter: "Q2 2025", revenue: 450, netIncome: 110 },
    { quarter: "Q3 2025", revenue: 465, netIncome: 115 },
    { quarter: "Q4 2025", revenue: 510, netIncome: 130 },
    { quarter: "Q1 2026", revenue: 455, netIncome: 100 },
  ],
  "ZENITH": [
    { quarter: "Q2 2024", revenue: 148, netIncome: 58 },
    { quarter: "Q3 2024", revenue: 152, netIncome: 61 },
    { quarter: "Q4 2024", revenue: 168, netIncome: 70 },
    { quarter: "Q1 2025", revenue: 150, netIncome: 58 },
    { quarter: "Q2 2025", revenue: 170, netIncome: 68 },
    { quarter: "Q3 2025", revenue: 175, netIncome: 72 },
    { quarter: "Q4 2025", revenue: 192, netIncome: 82 },
    { quarter: "Q1 2026", revenue: 174, netIncome: 68 },
  ],
  "SEPLAT": [
    { quarter: "Q2 2024", revenue: 220, netIncome: 36 },
    { quarter: "Q3 2024", revenue: 240, netIncome: 40 },
    { quarter: "Q4 2024", revenue: 265, netIncome: 46 },
    { quarter: "Q1 2025", revenue: 235, netIncome: 34 },
    { quarter: "Q2 2025", revenue: 260, netIncome: 44 },
    { quarter: "Q3 2025", revenue: 280, netIncome: 48 },
    { quarter: "Q4 2025", revenue: 310, netIncome: 55 },
    { quarter: "Q1 2026", revenue: 270, netIncome: 42 },
  ],
  "OANDO": [
    { quarter: "Q2 2024", revenue: 80, netIncome: 11 },
    { quarter: "Q3 2024", revenue: 90, netIncome: 13 },
    { quarter: "Q4 2024", revenue: 102, netIncome: 15 },
    { quarter: "Q1 2025", revenue: 86, netIncome: 10 },
    { quarter: "Q2 2025", revenue: 95, netIncome: 14 },
    { quarter: "Q3 2025", revenue: 105, netIncome: 16 },
    { quarter: "Q4 2025", revenue: 120, netIncome: 19 },
    { quarter: "Q1 2026", revenue: 100, netIncome: 13 },
  ],
  "NESTLE": [
    { quarter: "Q2 2024", revenue: 115, netIncome: 4.4 },
    { quarter: "Q3 2024", revenue: 121, netIncome: 4.9 },
    { quarter: "Q4 2024", revenue: 130, netIncome: 5.6 },
    { quarter: "Q1 2025", revenue: 114, netIncome: 3.8 },
    { quarter: "Q2 2025", revenue: 130, netIncome: 5.2 },
    { quarter: "Q3 2025", revenue: 138, netIncome: 5.9 },
    { quarter: "Q4 2025", revenue: 149, netIncome: 6.8 },
    { quarter: "Q1 2026", revenue: 130, netIncome: 4.6 },
  ],
  "FBNH": [
    { quarter: "Q2 2024", revenue: 102, netIncome: 25 },
    { quarter: "Q3 2024", revenue: 108, netIncome: 28 },
    { quarter: "Q4 2023", revenue: 120, netIncome: 34 },
    { quarter: "Q1 2025", revenue: 104, netIncome: 26 },
    { quarter: "Q2 2025", revenue: 120, netIncome: 32 },
    { quarter: "Q3 2025", revenue: 125, netIncome: 35 },
    { quarter: "Q4 2025", revenue: 140, netIncome: 42 },
    { quarter: "Q1 2026", revenue: 120, netIncome: 33 },
  ],
};

interface QuarterFinancialsChartProps {
  symbol: string;
}

export const QuarterFinancialsChart: React.FC<QuarterFinancialsChartProps> = ({ symbol }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 500, height: 260 });
  const [activeTooltip, setActiveTooltip] = useState<{
    quarter: string;
    revenue: number;
    netIncome: number;
    x: number;
    y: number;
  } | null>(null);

  const hoveredQuarter = activeTooltip?.quarter || null;

  // Fallback to GTCO if symbol doesn't match
  const fullData = STOCKS_QUARTERLY_DATA[symbol] || STOCKS_QUARTERLY_DATA["GTCO"];
  
  // Pivot to show only the last 4 quarters for visual rendering
  const data = fullData.slice(-4);

  // Analyze overall growth trend based on revenue data displayed
  const getGrowthTrend = () => {
    if (data.length < 2) return { label: "Stable", color: "text-blue-400 bg-blue-500/10 border-blue-500/20" };
    
    const revenues = data.map((d) => d.revenue);
    const first = revenues[0];
    const last = revenues[revenues.length - 1];
    const totalGrowthPercent = ((last - first) / first) * 100;
    
    let drops = 0;
    let gains = 0;
    for (let i = 1; i < revenues.length; i++) {
      if (revenues[i] < revenues[i - 1]) drops++;
      if (revenues[i] > revenues[i - 1]) gains++;
    }
    
    const isVolatile = drops > 0 && gains > 0 && (Math.max(...revenues) - Math.min(...revenues)) / Math.min(...revenues) > 0.15;

    if (totalGrowthPercent >= 5 && !isVolatile) {
      return { label: "Strong Growth", color: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20" };
    } else if (totalGrowthPercent <= -5 && !isVolatile) {
      return { label: "Declining", color: "text-rose-400 bg-rose-500/10 border-rose-500/20" };
    } else if (isVolatile) {
      return { label: "Volatile", color: "text-amber-400 bg-amber-500/10 border-amber-500/20" };
    } else {
      return { label: "Stable", color: "text-blue-400 bg-blue-500/10 border-blue-500/20" };
    }
  };

  // Compute Year-over-Year (YoY) percentage growth compared to the same quarter of the previous year
  const getYoYGrowth = (quarter: string, type: "revenue" | "netIncome"): number | null => {
    const parts = quarter.split(" ");
    if (parts.length !== 2) return null;
    const qLabel = parts[0]; // e.g. "Q2"
    const year = parseInt(parts[1], 10); // e.g. 2025
    const prevYearQuarter = `${qLabel} ${year - 1}`; // e.g. "Q2 2024"

    const prevRecord = fullData.find((d) => d.quarter === prevYearQuarter);
    if (!prevRecord) return null;

    const currentVal = (data.find((d) => d.quarter === quarter) as any)?.[type];
    const prevVal = (prevRecord as any)?.[type];

    if (prevVal === undefined || currentVal === undefined || prevVal === 0) return null;
    return ((currentVal - prevVal) / prevVal) * 100;
  };

  // Dynamically calculate responsive width/height
  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      if (!entries || entries.length === 0) return;
      const { width } = entries[0].contentRect;
      setDimensions({
        width: Math.max(280, width),
        height: width < 485 ? 180 : 250,
      });
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [symbol]);

  // Dimensions & Margins
  const margin = { top: 30, right: 20, bottom: 35, left: 45 };
  const chartWidth = dimensions.width - margin.left - margin.right;
  const chartHeight = dimensions.height - margin.top - margin.bottom;

  // X Scales
  const quarters = data.map((d) => d.quarter);
  const keys = ["revenue", "netIncome"] as const;

  const xScale0 = d3
    .scaleBand()
    .domain(quarters)
    .rangeRound([0, chartWidth])
    .paddingInner(0.28);

  const xScale1 = d3
    .scaleBand()
    .domain(keys)
    .rangeRound([0, xScale0.bandwidth()])
    .padding(0.06);

  // Y Scale based on absolute max value in dataset nice rounded
  const maxVal = d3.max(data, (d) => Math.max(d.revenue, d.netIncome)) || 100;
  const yScale = d3
    .scaleLinear()
    .domain([0, maxVal * 1.05])
    .nice()
    .rangeRound([chartHeight, 0]);

  // Helpers to fetch colors
  const getColor = (key: "revenue" | "netIncome") => {
    return key === "revenue" ? "url(#revenue-grad)" : "url(#net-income-grad)";
  };

  const getStrokeColor = (key: "revenue" | "netIncome") => {
    return key === "revenue" ? "#60a5fa" : "#10b981";
  };

  const getLabel = (key: "revenue" | "netIncome") => {
    return key === "revenue" ? "Revenue" : "Net Income";
  };

  const yTicks = yScale.ticks(5);

  return (
    <div className="geom-panel geom-corner-cuts p-5 sm:p-6 bg-slate-950/40 border border-slate-900 space-y-4 text-left">
      {/* Header Panel metadata */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-900 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded border border-emerald-500/20">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-widest text-white font-mono">
              Quarterly Financial History (4Q Trailing)
            </h3>
            <p className="text-[10px] text-slate-500 font-mono mt-0.5">
              Historical trends in Revenue and GAAP Net Income denominated in Billion Naira (₦B)
            </p>
          </div>
        </div>

        {/* Legend & Growth Trend Label */}
        <div className="flex flex-wrap items-center gap-3 shrink-0 sm:self-auto self-start">
          {(() => {
            const trend = getGrowthTrend();
            return (
              <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[9px] font-mono uppercase font-bold tracking-wider ${trend.color}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${trend.label === 'Strong Growth' ? 'bg-emerald-500 animate-ping' : trend.label === 'Volatile' ? 'bg-amber-500 animate-pulse' : trend.label === 'Declining' ? 'bg-rose-500' : 'bg-blue-400'} shrink-0`} />
                <span className="text-slate-400">Trend: </span>
                <span>{trend.label}</span>
              </div>
            );
          })()}

          <div className="flex items-center gap-3 text-[10px] font-mono bg-slate-900/30 px-3 py-1.5 rounded-md border border-slate-900">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-blue-500/80 border border-blue-400" />
              <span className="text-slate-300">Revenue (₦B)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-emerald-500/80 border border-emerald-400" />
              <span className="text-slate-300">Net Income (₦B)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main D3 Responsive Visualizer Stage */}
      <div ref={containerRef} className="w-full relative h-[180px] sm:h-[250px] select-none text-slate-400">
        <svg
          width="100%"
          height="100%"
          className="overflow-visible"
        >
          {/* Gradients declaration */}
          <defs>
            <linearGradient id="revenue-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.25" />
            </linearGradient>
            <linearGradient id="net-income-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#065f46" stopOpacity="0.25" />
            </linearGradient>
          </defs>

          <g transform={`translate(${margin.left}, ${margin.top})`}>
            {/* Background Grid Horizontal Guidelines */}
            {yTicks.map((tick) => {
              const y = yScale(tick);
              return (
                <g key={tick} className="opacity-60">
                  <line
                    x1={0}
                    y1={y}
                    x2={chartWidth}
                    y2={y}
                    stroke="rgba(255, 255, 255, 0.03)"
                    strokeWidth="1"
                    strokeDasharray="2 3"
                  />
                  <text
                    x={-8}
                    y={y + 3}
                    textAnchor="end"
                    fontSize="8px"
                    className="fill-slate-500 font-mono"
                  >
                    ₦{tick}B
                  </text>
                </g>
              );
            })}

            {/* Rendered Grouped Bars */}
            {data.map((d) => {
              const quarterX = xScale0(d.quarter);
              if (quarterX === undefined) return null;

              const isThisQuarterHovered = hoveredQuarter === d.quarter;
              const isAnyQuarterHovered = hoveredQuarter !== null;

              return (
                <g key={`${symbol}-${d.quarter}`} transform={`translate(${quarterX}, 0)`}>
                  
                  {/* Absolute backing column rect to catch pointer events over any area of the quarter stream */}
                  <rect
                    x={-4}
                    y={-10}
                    width={xScale0.bandwidth() + 8}
                    height={chartHeight + 15}
                    fill={isThisQuarterHovered ? "rgba(255, 255, 255, 0.04)" : "rgba(255, 255, 255, 0)"}
                    rx="3"
                    className="transition-colors duration-150 cursor-pointer"
                    onPointerOver={(e) => {
                      const leftPosition = quarterX + margin.left + xScale0.bandwidth() / 2;
                      const maxHeightY = yScale(Math.max(d.revenue, d.netIncome));
                      setActiveTooltip({
                        quarter: d.quarter,
                        revenue: d.revenue,
                        netIncome: d.netIncome,
                        x: leftPosition,
                        y: maxHeightY + margin.top - 8,
                      });
                    }}
                    onPointerMove={(e) => {
                      const leftPosition = quarterX + margin.left + xScale0.bandwidth() / 2;
                      const maxHeightY = yScale(Math.max(d.revenue, d.netIncome));
                      setActiveTooltip({
                        quarter: d.quarter,
                        revenue: d.revenue,
                        netIncome: d.netIncome,
                        x: leftPosition,
                        y: maxHeightY + margin.top - 8,
                      });
                    }}
                    onPointerLeave={() => {
                      setActiveTooltip(null);
                    }}
                  />

                  {keys.map((key) => {
                    const value = d[key];
                    const barX = xScale1(key);
                    const barY = yScale(value);

                    if (barX === undefined) return null;

                    const width = xScale1.bandwidth();
                    const height = Math.max(2, chartHeight - barY);

                    // Dynamic opacity calculation according to specifications
                    const opacity = isAnyQuarterHovered
                      ? (isThisQuarterHovered ? 1.0 : 0.18)
                      : 0.85;

                    const strokeWidth = isThisQuarterHovered ? 1.25 : 0.75;

                    return (
                      <motion.rect
                        key={`${symbol}-${key}`}
                        x={barX}
                        y={barY}
                        width={width}
                        height={height}
                        fill={getColor(key)}
                        stroke={getStrokeColor(key)}
                        rx="1.5"
                        initial={{ scaleY: 0, y: chartHeight }}
                        animate={{ 
                          scaleY: 1, 
                          y: barY,
                          fillOpacity: opacity,
                          strokeOpacity: opacity,
                          strokeWidth: strokeWidth
                        }}
                        transition={{
                          scaleY: {
                            type: "spring",
                            stiffness: 140,
                            damping: 15,
                            delay: xScale0.domain().indexOf(d.quarter) * 0.08
                          },
                          fillOpacity: { duration: 0.15 },
                          strokeOpacity: { duration: 0.15 },
                          strokeWidth: { duration: 0.15 }
                        }}
                        className="pointer-events-none origin-bottom"
                      />
                    );
                  })}
                </g>
              );
            })}

            {/* Baseline X-Axis bar */}
            <line
              x1={0}
              y1={chartHeight}
              x2={chartWidth}
              y2={chartHeight}
              stroke="rgba(255, 255, 255, 0.15)"
              strokeWidth="1.25"
            />

            {/* X-Axis labels */}
            {data.map((d) => {
              const cx = xScale0(d.quarter);
              if (cx === undefined) return null;
              const quarterCenter = cx + xScale0.bandwidth() / 2;

              return (
                <text
                  key={d.quarter}
                  x={quarterCenter}
                  y={chartHeight + 16}
                  textAnchor="middle"
                  fontSize="9px"
                  className="fill-slate-400 font-mono font-bold"
                >
                  {d.quarter}
                </text>
              );
            })}
          </g>
        </svg>

        {/* High quality custom HTML Tooltip with YoY Percentage Variance Indicator */}
        <AnimatePresence mode="popLayout">
          {activeTooltip && (() => {
            const revYoY = getYoYGrowth(activeTooltip.quarter, "revenue");
            const incomeYoY = getYoYGrowth(activeTooltip.quarter, "netIncome");
            return (
              <motion.div
                key={activeTooltip.quarter}
                initial={{ opacity: 0, y: 15, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="absolute bg-slate-950/95 border border-slate-800 rounded px-3 py-2 text-[9px] text-white shadow-2xl z-40 flex flex-col gap-2 backdrop-blur-md pointer-events-none font-mono min-w-[185px]"
                style={{
                  left: `${activeTooltip.x}px`,
                  top: `${activeTooltip.y - 72}px`,
                  transform: "translateX(-50%)",
                }}
              >
                <div className="border-b border-slate-800 pb-1 text-[8px] uppercase font-bold text-slate-400 flex justify-between items-center">
                  <span>{activeTooltip.quarter} financials</span>
                  <span className="text-[7px] text-slate-500 font-normal">Unified Metrics</span>
                </div>

                {/* Revenue Row */}
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                      <span>Revenue:</span>
                    </div>
                    <strong className="text-blue-400">
                      ₦{activeTooltip.revenue.toFixed(1)}B
                    </strong>
                  </div>
                  {revYoY !== null && (
                    <div className="flex justify-between text-[7.5px] text-slate-500 pl-3">
                      <span>YoY growth:</span>
                      <span className={revYoY >= 0 ? "text-emerald-400/90 font-semibold" : "text-rose-400/90 font-semibold"}>
                        {revYoY >= 0 ? "▲" : "▼"} {revYoY >= 0 ? "+" : ""}{revYoY.toFixed(1)}%
                      </span>
                    </div>
                  )}
                </div>

                {/* Net Income Row */}
                <div className="flex flex-col gap-0.5 border-t border-slate-900/60 pt-1.5">
                  <div className="flex items-center justify-between gap-4 text-left">
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      <span>Net Income:</span>
                    </div>
                    <strong className="text-emerald-400">
                      ₦{activeTooltip.netIncome.toFixed(1)}B
                    </strong>
                  </div>
                  {incomeYoY !== null && (
                    <div className="flex justify-between text-[7.5px] text-slate-500 pl-3">
                      <span>YoY growth:</span>
                      <span className={incomeYoY >= 0 ? "text-emerald-400/90 font-semibold" : "text-rose-400/90 font-semibold"}>
                        {incomeYoY >= 0 ? "▲" : "▼"} {incomeYoY >= 0 ? "+" : ""}{incomeYoY.toFixed(1)}%
                      </span>
                    </div>
                  )}
                </div>

              </motion.div>
            );
          })()}
        </AnimatePresence>
      </div>

      {/* Insight Statement dynamically calculated */}
      {(() => {
        const latest = data[data.length - 1];
        const oldest = data[0];
        const revGrowth = Math.round(((latest.revenue - oldest.revenue) / oldest.revenue) * 100);
        const profitGrowth = Math.round(((latest.netIncome - oldest.netIncome) / oldest.netIncome) * 100);

        return (
          <div className="p-3 bg-slate-900/40 border border-slate-900/60 rounded flex items-center justify-between text-[10px] font-mono text-slate-400 flex-wrap gap-2">
            <span className="flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
              <span>4Q Revenue Velocity: <strong className="text-white">{revGrowth >= 0 ? "+" : ""}{revGrowth}%</strong></span>
            </span>
            <span className="h-3 w-px bg-slate-800 hidden sm:block" />
            <span>GAAP Income delta: <strong className="text-white">{profitGrowth >= 0 ? "+" : ""}{profitGrowth}%</strong></span>
            <span className="h-3 w-px bg-slate-800 hidden sm:block" />
            <span>Latest Quarter net profit: <strong className="text-emerald-400">₦{latest.netIncome.toFixed(1)}B</strong></span>
          </div>
        );
      })()}
    </div>
  );
};
