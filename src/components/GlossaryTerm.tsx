import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { HelpCircle } from "lucide-react";

export interface TermDefinition {
  title: string;
  definition: string;
  example?: string;
}

export const GLOSSARY: Record<string, TermDefinition> = {
  "P/E Ratio": {
    title: "Price-to-Earnings (P/E) Ratio",
    definition: "A key valuation metric comparing a company's current share price to its trailing per-share earnings (EPS). It measures how much investors pay for ₦1 of Net Income profit.",
    example: "Example: A P/E of 12x implies you are paying ₦12 for every ₦1 of current company profit."
  },
  "Trailing P/E": {
    title: "Trailing P/E",
    definition: "Dividing current stock price by actual earnings per share (EPS) generated over the previous 12 months, indicating visual relative market premium.",
    example: "Example: Calculated quarterly over the most recent trailing 4-quarter periods on NGX."
  },
  "CSCS": {
    title: "Central Securities Clearing System (CSCS)",
    definition: "The licensed computerized central clearing treasury of the Nigerian capital market. It records share trades electronically, replacing vintage paper stock certificates with instant digital possession records.",
    example: "Note: Required to purchase and settle any listed shares with trusted brokers legally in Nigeria."
  },
  "Market Cap": {
    title: "Market Capitalization",
    definition: "The aggregate public market valuation of a listed corporate enterprise, calculated as: Share Price × Total Outstanding Registered Shares.",
    example: "Classes: Helps divide equities into large-cap giants (e.g. Dangote, BUA) versus mid-cap or small-cap tiers."
  },
  "Dividend Yield": {
    title: "Dividend Yield",
    definition: "A financial metric representing the annual percentage cash return paid back to shareholders on their active stock holdings relative to the price.",
    example: "Formula: (Annual Cash Dividends Per Share ÷ Current Stock Unit Price) × 100."
  },
  "Debt to Equity": {
    title: "Debt-to-Equity (D/E)",
    definition: "A fundamental capital-leverage index measuring the weight of debt/long-term liabilities against net physical shareholder equity.",
    example: "Formula: Total Liabilities ÷ Shareholders' Equity. Lower values represent higher financial structural safety."
  }
};

interface GlossaryTermProps {
  term: keyof typeof GLOSSARY | string;
  children?: React.ReactNode;
  align?: "left" | "right" | "center";
}

export const GlossaryTerm: React.FC<GlossaryTermProps> = ({ term, children, align = "center" }) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const definition = GLOSSARY[term as keyof typeof GLOSSARY] || {
    title: term,
    definition: "Financial indicator used for benchmarking fundamental market performance and investment yields.",
  };

  // Close when clicking outside to handle mobile tapping securely
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const alignmentClasses = {
    left: "right-0 md:right-auto md:left-0",
    right: "left-0 md:left-auto md:right-0",
    center: "left-1/2 -translate-x-1/2",
  };

  return (
    <div 
      ref={containerRef}
      className="relative inline-block cursor-help select-none"
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
      onFocus={() => setIsOpen(true)}
      onBlur={() => setIsOpen(false)}
    >
      <span className="border-b border-dashed border-emerald-500/60 hover:border-emerald-400 hover:text-emerald-400 transition-colors font-medium">
        {children || term}
      </span>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 20 }}
            className={`absolute bottom-full mb-2.5 z-50 w-72 p-4 rounded bg-[#0b0c10] border border-emerald-500/35 shadow-[0_4px_25px_rgba(0,0,0,0.85)] geom-corner-cuts ${alignmentClasses[align]}`}
          >
            {/* Elegant tiny triangle indicator under the geometric card */}
            <div className={`absolute top-full w-2.5 h-2.5 border-t border-r border-emerald-500/35 bg-[#0b0c10] rotate-45 -translate-y-[5px] ${
              align === "left" ? "left-4" : align === "right" ? "right-4" : "left-1/2 -translate-x-1/2"
            }`} />
            
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs text-emerald-400 font-bold uppercase tracking-wider font-mono">
                <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                {definition.title}
              </div>
              
              <p className="text-[11px] text-slate-300 leading-relaxed font-sans normal-case font-normal text-left">
                {definition.definition}
              </p>

              {definition.example && (
                <div className="pt-2 border-t border-slate-800 text-[10px] text-emerald-500/75 font-mono leading-normal text-left">
                  {definition.example}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
