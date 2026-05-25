import React, { useState, useEffect, useRef } from "react";
import { motion } from "motion/react";
import { getSparklinePath } from "../App";

interface ResearchSparklineProps {
  symbol: string;
  price: number;
  changePercent: number;
  range: "1M" | "3M" | "6M" | "1Y";
  isPositive: boolean;
}

export const ResearchSparkline: React.FC<ResearchSparklineProps> = ({
  symbol,
  price,
  changePercent,
  range,
  isPositive,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 500, height: 90 });
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  // Use ResizeObserver to match container dimensions fluidly
  useEffect(() => {
    if (!containerRef.current) return;

    const observer = new ResizeObserver((entries) => {
      if (!entries || entries.length === 0) return;
      const { width, height } = entries[0].contentRect;
      // Safeguard sizes
      setDimensions({
        width: Math.max(100, width),
        height: Math.max(50, height || 90),
      });
    });

    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // Retrieve calculated paths, boundaries and array values
  const sparkData = getSparklinePath(symbol, price, changePercent, dimensions.width, dimensions.height, range);
  
  // Re-generate raw values from the helper to allow interactive cursor hover tooltips
  // Let's emulate the same array generation securely:
  let seed = 0;
  for (let i = 0; i < symbol.length; i++) {
    seed += symbol.charCodeAt(i) * (i + 1);
  }
  const random = () => {
    const x = Math.sin(seed++) * 10000;
    return x - Math.floor(x);
  };
  let pointsCount = 30;
  if (range === "3M") pointsCount = 90;
  else if (range === "6M") pointsCount = 180;
  else if (range === "1Y") pointsCount = 360;

  let currentPriceVal = price;
  const rawValues: number[] = [currentPriceVal];
  const drift = (changePercent / 100) * 0.035;

  for (let i = 1; i < pointsCount; i++) {
    const variance = range === "1Y" ? 0.02 : range === "6M" ? 0.025 : 0.03;
    const changeFactor = (random() - 0.495) * variance + drift;
    currentPriceVal = currentPriceVal / (1 + changeFactor);
    rawValues.push(currentPriceVal);
  }
  rawValues.reverse();

  const minVal = sparkData.minPrice;
  const maxVal = sparkData.maxPrice;
  const valRange = maxVal - minVal || 1;

  // Render SVG points map for cursor collision tracking
  const points = rawValues.map((val, idx) => {
    const x = (idx / (pointsCount - 1)) * dimensions.width;
    const y = 2 + (dimensions.height - 4) - ((val - minVal) / valRange) * (dimensions.height - 4);
    return { x, y, val };
  });

  // Handle pointer coordinate tracking
  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement, MouseEvent>) => {
    if (!containerRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    
    // Find closest index
    let closestIdx = 0;
    let minDiff = Infinity;
    
    points.forEach((pt, idx) => {
      const diff = Math.abs(pt.x - mouseX);
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = idx;
      }
    });

    setHoverIndex(closestIdx);
  };

  const handleMouseLeave = () => {
    setHoverIndex(null);
  };

  const activePoint = hoverIndex !== null ? points[hoverIndex] : null;

  return (
    <div ref={containerRef} className="w-full h-full relative">
      {/* Absolute price display if hover is active */}
      {activePoint && (
        <div className="absolute top-1.5 right-4 px-2 py-0.5 bg-[#0b0c10] border border-emerald-500/30 text-[10px] text-white font-mono rounded pointer-events-none z-10 transition-opacity">
          Price: <span className="text-emerald-400 font-bold">₦{activePoint.val.toFixed(2)}</span>
        </div>
      )}

      <svg
        width="100%"
        height="100%"
        className="overflow-visible cursor-crosshair"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        {/* Hover tracker line (Geometric Style) */}
        {activePoint && (
          <>
            <line
              x1={activePoint.x}
              y1={0}
              x2={activePoint.x}
              y2={dimensions.height}
              stroke="rgba(16, 185, 129, 0.2)"
              strokeWidth="1.5"
              strokeDasharray="2 3"
            />
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r="4"
              fill={isPositive ? "#10b981" : "#f43f5e"}
              className="animate-ping opacity-60"
            />
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r="3"
              fill="#06080c"
              stroke={isPositive ? "#10b981" : "#f43f5e"}
              strokeWidth="2"
            />
          </>
        )}

        {/* Shaded Area flow gradient */}
        <defs>
          <linearGradient id={`spark-grad-${symbol}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={isPositive ? "#10b981" : "#f43f5e"} stopOpacity="0.12" />
            <stop offset="100%" stopColor={isPositive ? "#10b981" : "#f43f5e"} stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* Shaded Area geometry */}
        {points.length > 0 && (
          <motion.path
            key={`fill-${symbol}-${range}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, ease: "easeOut", delay: 0.15 }}
            d={`${sparkData.path} L ${dimensions.width} ${dimensions.height} L 0 ${dimensions.height} Z`}
            fill={`url(#spark-grad-${symbol})`}
          />
        )}

        {/* Clean drawn sparkline line */}
        <motion.path
          key={`line-${symbol}-${range}`}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.85, ease: "easeInOut" }}
          d={sparkData.path}
          fill="none"
          stroke={isPositive ? "#10b981" : "#f43f5e"}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Last data point target glow */}
        {points.length > 0 && !activePoint && (
          <motion.circle
            key={`dot-${symbol}-${range}`}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.75, duration: 0.2 }}
            cx={sparkData.lastPoint.x}
            cy={sparkData.lastPoint.y}
            r="2"
            fill={isPositive ? "#10b981" : "#f43f5e"}
          />
        )}
      </svg>
    </div>
  );
};
