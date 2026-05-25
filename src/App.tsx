import { useState, useEffect, useRef } from "react";
import { 
  Building2, 
  Search, 
  Sparkles, 
  TrendingUp, 
  MessageSquare, 
  TrendingDown, 
  Compass, 
  Newspaper, 
  ChevronRight, 
  HelpCircle, 
  Layers, 
  Bell, 
  Clock, 
  Send, 
  ArrowUpRight, 
  ArrowDownRight, 
  RefreshCw, 
  BookOpen, 
  User, 
  Activity,
  CheckCircle2,
  AlertTriangle,
  Info,
  FileText,
  Download,
  Cpu
} from "lucide-react";
import Markdown from "react-markdown";
import { motion, AnimatePresence } from "motion/react";
import { Stock, Ipo, ChatMessage, AgentStep } from "./types";
import { GlossaryTerm } from "./components/GlossaryTerm";
import { ResearchSparkline } from "./components/ResearchSparkline";
import { IpoCountdown } from "./components/IpoCountdown";
import { IpoProspectusModal } from "./components/IpoProspectusModal";
import { SentimentTimeline, computeSentimentTrend } from "./components/SentimentTimeline";
import { ReportSentimentTrend } from "./components/ReportSentimentTrend";
import { QuarterFinancialsChart } from "./components/QuarterFinancialsChart";
import * as d3 from "d3";

// Generate a deterministic historical sparkline path based on ticker symbol and price movement
export function getSparklinePath(
  symbol: string, 
  currentPrice: number, 
  changePercent: number, 
  width: number = 74, 
  height: number = 18,
  rangeType: "1M" | "3M" | "6M" | "1Y" = "1M"
): { path: string; lastPoint: { x: number; y: number }; minPrice: number; maxPrice: number } {
  let seed = 0;
  for (let i = 0; i < symbol.length; i++) {
    seed += symbol.charCodeAt(i) * (i + 1);
  }
  
  const random = () => {
    const x = Math.sin(seed++) * 10000;
    return x - Math.floor(x);
  };

  let pointsCount = 30;
  if (rangeType === "3M") pointsCount = 90;
  else if (rangeType === "6M") pointsCount = 180;
  else if (rangeType === "1Y") pointsCount = 360;

  let price = currentPrice;
  const values: number[] = [price];
  
  // Back-propagate prices with dynamic trend based on today's changePercent
  const drift = (changePercent / 100) * 0.035; 

  for (let i = 1; i < pointsCount; i++) {
    // scale variance slightly depending on range so long targets don't explode or cave in
    const variance = rangeType === "1Y" ? 0.02 : rangeType === "6M" ? 0.025 : 0.03;
    const changeFactor = (random() - 0.495) * variance + drift;
    price = price / (1 + changeFactor);
    values.push(price);
  }
  
  values.reverse(); // index 0 is oldest, last is today

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const pts = values.map((val, idx) => {
    const x = (idx / (pointsCount - 1)) * width;
    // Keep it slightly padded so the path doesn't get clipped at the edges
    const y = 2 + (height - 4) - ((val - min) / range) * (height - 4);
    return { x, y };
  });

  const path = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const lastPoint = pts[pts.length - 1] || { x: width, y: height / 2 };

  return { path, lastPoint, minPrice: min, maxPrice: max };
}

export default function App() {
  // Navigation & View Tabs
  const [activeTab, setActiveTab] = useState<"research" | "chat" | "brief" | "ipos">("research");

  // Data Stores
  const [stocks, setStocks] = useState<Stock[]>([]);
  const [ipos, setIpos] = useState<Ipo[]>([]);
  const [selectedSymbol, setSelectedSymbol] = useState<string>("GTCO");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isSearchFocused, setIsSearchFocused] = useState<boolean>(false);
  const [selectedSector, setSelectedSector] = useState<string>("All");

  // Loading & Error States
  const [loadingStocks, setLoadingStocks] = useState<boolean>(true);
  const [loadingIpos, setLoadingIpos] = useState<boolean>(true);
  
  // API Key Notification Warn Flag
  const [apiKeyWarn, setApiKeyWarn] = useState<boolean>(false);

  // Diagnostic State variables
  const [diagnosticData, setDiagnosticData] = useState<{
    status: string;
    keyStatus: string;
    modelUsed: string;
    latency: number;
    quotaStatus: string;
    error: string | null;
  } | null>(null);
  const [runningDiagnostic, setRunningDiagnostic] = useState<boolean>(false);
  const [showDiagnosticSection, setShowDiagnosticSection] = useState<boolean>(true);

  // Easily Configurable Model Selection State (llama free is the default)
  const [selectedLlmId, setSelectedLlmId] = useState<"llama" | "gemini" | "lite">(() => {
    return (localStorage.getItem("apex_selected_llm_id") as "llama" | "gemini" | "lite") || "llama";
  });

  useEffect(() => {
    localStorage.setItem("apex_selected_llm_id", selectedLlmId);
  }, [selectedLlmId]);

  // Watchlists & Alerts (Persisted in Client LocalStorage)
  const [watchlist, setWatchlist] = useState<string[]>(() => {
    const saved = localStorage.getItem("apex_watchlist");
    return saved ? JSON.parse(saved) : ["GTCO", "MTNN", "SEPLAT"];
  });
  const [alerts, setAlerts] = useState<string[]>(() => {
    const saved = localStorage.getItem("apex_alerts");
    return saved ? JSON.parse(saved) : ["dangote-ref"];
  });

  // Multi-Agent Synthesis State
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(-1);
  const [compiledReport, setCompiledReport] = useState<string>("");
  const [agentSteps, setAgentSteps] = useState<AgentStep[]>([]);
  const [researchRange, setResearchRange] = useState<"1M" | "3M" | "6M" | "1Y">("1M");
  const [researchSubTab, setResearchSubTab] = useState<"analysis" | "financials">("analysis");
  const [selectedProspectus, setSelectedProspectus] = useState<{ id: string; name: string } | null>(null);

  // Reset research sub-tab back to general analysis on ticker changes
  useEffect(() => {
    setResearchSubTab("analysis");
  }, [selectedSymbol]);

  // Mobile UI Sidebar Collapsible states
  const [isMobileLeftSidebarOpen, setIsMobileLeftSidebarOpen] = useState<boolean>(false);
  const [isMobileRightSidebarOpen, setIsMobileRightSidebarOpen] = useState<boolean>(false);

  // Mobile check state for responsive layout animation & custom rendering
  const [isMobile, setIsMobile] = useState<boolean>(false);
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 1024); // lg is 1024px
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  // Daily News Brief State
  const [dailyBrief, setDailyBrief] = useState<string>("");
  const [loadingBrief, setLoadingBrief] = useState<boolean>(false);

  // Chat Interface State
  const [chatMessage, setChatMessage] = useState<string>("");
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>(() => {
    return [
      {
        id: "intro",
        role: "model",
        text: "Apex Executive Intelligence Copilot activated. \n\nAsk me anything about investing in the Nigerian stock market (NGX), including: \n1. **What is a P/E Ratio?** \n2. **How do I get my CSCS profile set up?** \n3. **Tell me about high dividend yield stocks on the NGX.**\n\nI can break down complex regulatory jargon into high steeze, clean english. No cap. Ready for action! 🚀",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        simulated: true
      }
    ];
  });
  const [chatLoading, setChatLoading] = useState<boolean>(false);

  // HTML References for Auto Scroll
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // Fetch Stocks & IPO data on mount
  useEffect(() => {
    const fetchCoreData = async () => {
      try {
        setLoadingStocks(true);
        const resStocks = await fetch("/api/market/stocks");
        if (resStocks.ok) {
          const dataStocks = await resStocks.json();
          setStocks(dataStocks);
        }
      } catch (err) {
        console.error("Error loading stocks:", err);
      } finally {
        setLoadingStocks(false);
      }

      try {
        setLoadingIpos(true);
        const resIpos = await fetch("/api/market/ipos");
        if (resIpos.ok) {
          const dataIpos = await resIpos.json();
          setIpos(dataIpos);
        }
      } catch (err) {
        console.error("Error loading IPOs:", err);
      } finally {
        setLoadingIpos(false);
      }
    };

    fetchCoreData();
    fetchDailyBrief();
    runLlmDiagnostic();
  }, []);

  // Fetch Daily Brief
  const fetchDailyBrief = async () => {
    setLoadingBrief(true);
    try {
      const res = await fetch("/api/market/brief");
      if (res.ok) {
        const data = await res.json();
        setDailyBrief(data.brief || "");
        if (data.simulated) {
          setApiKeyWarn(true);
        }
      }
    } catch (err) {
      console.error("Error compile brief:", err);
    } finally {
      setLoadingBrief(false);
    }
  };

  // Active Connection check and status monitor
  const runLlmDiagnostic = async () => {
    setRunningDiagnostic(true);
    try {
      const res = await fetch("/api/agent/diagnostic");
      if (res.ok) {
        const data = await res.json();
        setDiagnosticData(data);
        if (data.status === "Connected") {
          setApiKeyWarn(false);
        } else {
          setApiKeyWarn(true);
        }
      } else {
        setApiKeyWarn(true);
        setDiagnosticData({
          status: "Error",
          keyStatus: "Unknown",
          modelUsed: "Dynamic Grounded Simulator",
          latency: 0,
          quotaStatus: "Request failed",
          error: `HTTP ${res.status}`
        });
      }
    } catch (err: any) {
      setApiKeyWarn(true);
      setDiagnosticData({
        status: "Error",
        keyStatus: "Unknown",
        modelUsed: "Dynamic Grounded Simulator",
        latency: 0,
        quotaStatus: "Connection issue",
        error: err.message || String(err)
      });
    } finally {
      setRunningDiagnostic(false);
    }
  };

  // Watchlist Persistence
  useEffect(() => {
    localStorage.setItem("apex_watchlist", JSON.stringify(watchlist));
  }, [watchlist]);

  // Alerts Persistence
  useEffect(() => {
    localStorage.setItem("apex_alerts", JSON.stringify(alerts));
  }, [alerts]);

  // Scroll Chat View Bottom
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory]);

  const toggleWatchlist = (symbol: string) => {
    if (watchlist.includes(symbol)) {
      setWatchlist(watchlist.filter(s => s !== symbol));
    } else {
      setWatchlist([...watchlist, symbol]);
    }
  };

  const toggleAlert = (id: string) => {
    if (alerts.includes(id)) {
      setAlerts(alerts.filter(a => a !== id));
    } else {
      setAlerts([...alerts, id]);
    }
  };

  // Multi-Agent Synthesis Process Trigger
  const runMultiAgentResearch = async (symbol: string) => {
    if (isAnalyzing) return;
    setIsAnalyzing(true);
    setActiveStepIndex(0);
    setCompiledReport("");

    // Step mock sequence to animate the research live
    const stepsData = [
      { title: "Market Research Agent", status: "gath_fund", detail: "Scanning quarterly balance sheet filings, calculating historical margins, checking P/E metrics and debt structure." },
      { title: "News Intelligence Agent", status: "gather_news", detail: "Searching NGX regulatory portals, Central Bank circulars on interest rates, and national financial news updates." },
      { title: "Sentiment Analysis Agent", status: "sentiment_scan", detail: "Tracing discussion volumes on Nairaland, Twitter/X investing community, and financial blogs." },
      { title: "Opportunity Scanner Agent", status: "calc_opportunities", detail: "Estimating dividend security, volume triggers, and comparing value yields against treasury bills." },
      { title: "Synthesizer & Explainer Agent", status: "summarize", detail: "Structuring a clear, actionable report using plain terms, and outlining essential risk guardrails." }
    ];
    setAgentSteps(stepsData);

    const stepInterval = setInterval(() => {
      setActiveStepIndex(prev => {
        if (prev < stepsData.length - 1) {
          return prev + 1;
        } else {
          clearInterval(stepInterval);
          return prev;
        }
      });
    }, 900);

    try {
      const res = await fetch("/api/agent/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol })
      });

      if (res.ok) {
        const data = await res.json();
        // Wait a small buffer to make the agent process feel authentic and premium!
        setTimeout(() => {
          setCompiledReport(data.report);
          setIsAnalyzing(false);
          setActiveStepIndex(-1);
          if (data.simulated) {
            setApiKeyWarn(true);
          }
          if (data.updatedStock) {
            setStocks(prev => prev.map(s => s.symbol === symbol ? data.updatedStock : s));
          }
        }, 1200);
      } else {
        throw new Error("Failed analysis response");
      }
    } catch (err) {
      console.error(err);
      setIsAnalyzing(false);
      setActiveStepIndex(-1);
      setCompiledReport("⚠️ Error orchestrating financial agents. Please check server logs.");
    }
  };

  // Chat Submission Trigger
  const handleSendChat = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!chatMessage.trim() || chatLoading) return;

    const userMsgText = chatMessage;
    const userMsg: ChatMessage = {
      id: Math.random().toString(),
      role: "user",
      text: userMsgText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setChatHistory(prev => [...prev, userMsg]);
    setChatMessage("");
    setChatLoading(true);

    try {
      const payloadHistory = chatHistory.slice(-6).map(m => ({
        role: m.role,
        text: m.text
      }));

      const res = await fetch("/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMsgText,
          history: payloadHistory,
          model: selectedLlmId
        })
      });

      if (res.ok) {
        const data = await res.json();
        const modelMsg: ChatMessage = {
          id: Math.random().toString(),
          role: "model",
          text: data.text,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          simulated: data.simulated,
          modelUsed: data.modelUsed
        };
        setChatHistory(prev => [...prev, modelMsg]);
        if (data.simulated) {
          setApiKeyWarn(true);
        }
      }
    } catch (err) {
      console.error(err);
      setChatHistory(prev => [...prev, {
        id: Math.random().toString(),
        role: "model",
        text: "⚡ Network latency or service unavailable. Please check backend connection.",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }]);
    } finally {
      setChatLoading(false);
    }
  };

  const selectedStock = stocks.find(s => s.symbol === selectedSymbol) || stocks[0];

  const handleDownloadSentimentCsv = () => {
    if (!selectedStock) return;
    try {
      const { data } = computeSentimentTrend(selectedStock.symbol, selectedStock.sentiment.score);
      
      const csvHeaders = "Date,Symbol,BullishScorePct,SentimentStatus\n";
      const csvRows = data.map(point => {
        const dateStr = point.date.toISOString().split('T')[0];
        const rating = point.score >= 50 ? "Bullish" : "Bearish";
        return `${dateStr},${selectedStock.symbol},${point.score},${rating}`;
      }).join("\n");

      const fullCsv = csvHeaders + csvRows;
      
      const blob = new Blob([fullCsv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `${selectedStock.symbol}_sentiment_history.csv`);
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Failed to generate and download sentiment CSV", err);
    }
  };

  // Quick Action Chat Suggestions
  const sendFastMessage = (txt: string) => {
    setActiveTab("chat");
    setChatMessage(txt);
  };

  // Sector Filters
  const sectorList = ["All", "Banking / Financial Services", "Telecommunications", "Industrial Goods", "Oil & Gas / Energy", "Consumer Goods"];
  const filteredStocks = stocks.filter(s => {
    const matchSearch = s.symbol.toLowerCase().includes(searchQuery.toLowerCase()) || 
                        s.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchSector = selectedSector === "All" || s.sector.includes(selectedSector);
    return matchSearch && matchSector;
  });

  return (
    <div className="min-h-screen bg-[#0A0B0E] bg-geom-mesh text-slate-200 font-sans flex flex-col antialiased">
      
      {/* Top Banner Warning (if Gemini key isn't provided) */}
      {apiKeyWarn && (
        <div className="bg-[#12141C] border-b border-emerald-950 px-4 py-2 flex items-center justify-center gap-2 text-xs text-emerald-400">
          <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping"></div>
          <span><strong>Sandbox Active:</strong> Using pre-grounded agent memory. Hook up your own <strong>GEMINI_API_KEY</strong> in the AI Studio Secrets panel above for live web searches.</span>
        </div>
      )}

      {/* Top Global Navigation Bar */}
      <nav className="h-16 border-b border-slate-800 flex items-center justify-between px-4 sm:px-8 bg-[#0D0F14] sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-sm bg-emerald-500 flex items-center justify-center font-bold text-black font-display text-sm shadow-[0_0_15px_rgba(16,185,129,0.3)]">
            AT
          </div>
          <div className="flex flex-col">
            <span className="text-base sm:text-lg font-bold tracking-tight text-white font-display">
              Apex Terminal
            </span>
            <span className="text-[9px] font-mono text-emerald-400 tracking-widest uppercase">
              Agentic v1.0
            </span>
          </div>
        </div>

        {/* Central Workspace Tab Selectors */}
        <div className="hidden md:flex gap-6 text-sm font-medium">
          <button 
            onClick={() => setActiveTab("research")} 
            className={`px-3 py-1 rounded transition-all transition-colors ${activeTab === "research" ? "text-emerald-500 border-b-2 border-emerald-500 rounded-none font-bold pb-2" : "text-slate-400 hover:text-white"}`}
          >
            Market Research Desk
          </button>
          <button 
            onClick={() => setActiveTab("chat")} 
            className={`px-3 py-1 rounded transition-all transition-colors ${activeTab === "chat" ? "text-emerald-500 border-b-2 border-emerald-500 rounded-none font-bold pb-2" : "text-slate-400 hover:text-white"}`}
          >
            AI Copilot Arena
          </button>
          <button 
            onClick={() => setActiveTab("brief")} 
            className={`px-3 py-1 rounded transition-all transition-colors ${activeTab === "brief" ? "text-emerald-500 border-b-2 border-emerald-500 rounded-none font-bold pb-2" : "text-slate-400 hover:text-white"}`}
          >
            Daily Brief Agent
          </button>
          <button 
            onClick={() => setActiveTab("ipos")} 
            className={`px-3 py-1 rounded transition-all transition-colors ${activeTab === "ipos" ? "text-emerald-500 border-b-2 border-emerald-500 rounded-none font-bold pb-2" : "text-slate-400 hover:text-white"}`}
          >
            IPO Watch Hub
          </button>
        </div>

        <div className="flex items-center gap-3 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded text-right">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></div>
          <span className="text-[10px] font-mono text-slate-400 uppercase tracking-tight hidden sm:inline">
            NGX Floor: Open
          </span>
          <span className="text-[10px] font-mono text-slate-300">
            09:42 WAT
          </span>
        </div>
      </nav>

      {/* Mobile Tab View Bar */}
      <div className="flex md:hidden bg-[#0D0F14] border-b border-slate-800 p-2 overflow-x-auto gap-2">
        <button 
          onClick={() => setActiveTab("research")} 
          className={`px-3 py-1.5 rounded text-xs font-semibold shrink-0 transition-colors ${activeTab === "research" ? "bg-emerald-950 text-emerald-400 border border-emerald-800" : "bg-slate-900 text-slate-400"}`}
        >
          Research Desk
        </button>
        <button 
          onClick={() => setActiveTab("chat")} 
          className={`px-3 py-1.5 rounded text-xs font-semibold shrink-0 transition-colors ${activeTab === "chat" ? "bg-emerald-950 text-emerald-400 border border-emerald-800" : "bg-slate-900 text-slate-400"}`}
        >
          AI Copilot
        </button>
        <button 
          onClick={() => setActiveTab("brief")} 
          className={`px-3 py-1.5 rounded text-xs font-semibold shrink-0 transition-colors ${activeTab === "brief" ? "bg-emerald-950 text-emerald-400 border border-emerald-800" : "bg-slate-900 text-slate-400"}`}
        >
          Daily Brief
        </button>
        <button 
          onClick={() => setActiveTab("ipos")} 
          className={`px-3 py-1.5 rounded text-xs font-semibold shrink-0 transition-colors ${activeTab === "ipos" ? "bg-emerald-950 text-emerald-400 border border-emerald-800" : "bg-slate-900 text-slate-400"}`}
        >
          IPOs Registered
        </button>
      </div>

      {/* Mobile Sidebars Quick Toggle Panel */}
      <div className="flex lg:hidden items-center justify-between bg-[#12141c] p-2 border-b border-slate-800 font-mono text-[10px] select-none">
        <button
          onClick={() => {
            setIsMobileLeftSidebarOpen(!isMobileLeftSidebarOpen);
            setIsMobileRightSidebarOpen(false);
          }}
          className={`flex-1 mx-1 py-1.5 rounded border text-center font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
            isMobileLeftSidebarOpen 
              ? "bg-slate-900 border-emerald-500 text-emerald-400" 
              : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
          }`}
        >
          <Activity className="w-3.5 h-3.5 shrink-0" />
          <span>{isMobileLeftSidebarOpen ? "Close Control Hub" : "Open Control Hub"}</span>
        </button>
        <button
          onClick={() => {
            setIsMobileRightSidebarOpen(!isMobileRightSidebarOpen);
            setIsMobileLeftSidebarOpen(false);
          }}
          className={`flex-1 mx-1 py-1.5 rounded border text-center font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
            isMobileRightSidebarOpen 
              ? "bg-slate-900 border-emerald-500 text-emerald-400" 
              : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
          }`}
        >
          <Compass className="w-3.5 h-3.5 shrink-0" />
          <span>{isMobileRightSidebarOpen ? "Close Ticker List" : "Open Ticker List"}</span>
        </button>
      </div>

      {/* Main Workspace Frame */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        
        {/* SIDEBAR: ACTIVE DIGITAL AGENTS */}
        <AnimatePresence initial={false}>
          {(!isMobile || isMobileLeftSidebarOpen) && (
            <motion.aside
              initial={isMobile ? { height: 0, opacity: 0 } : undefined}
              animate={isMobile ? { height: "auto", opacity: 1 } : undefined}
              exit={isMobile ? { height: 0, opacity: 0 } : undefined}
              transition={{ duration: 0.25, ease: "easeInOut" }}
              className="w-full lg:w-72 border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col bg-[#0D0F14]/40 shrink-0 overflow-hidden lg:flex"
            >
          <div className="p-5 border-b border-slate-800 bg-[#0d0f14]/60 relative overflow-hidden">
            <h3 className="text-[10px] sm:text-xs uppercase tracking-widest text-slate-400 font-bold mb-3 flex items-center gap-1.5 font-mono">
              <Activity className="w-3.5 h-3.5 text-emerald-500" />
              Active Sub-Agents
            </h3>
            
            <div className="space-y-2.5">
              {/* Agent 1 Fund */}
              <div className="flex items-center justify-between p-2 rounded bg-slate-900/40 border-l-2 border-emerald-500 relative overflow-hidden">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded bg-emerald-500/10 text-emerald-400 flex items-center justify-center text-[10px] font-mono">01</span>
                  <div>
                    <h4 className="text-[11px] font-bold text-slate-200">MARKET RESEARCH</h4>
                    <p className="text-[9px] text-slate-500 font-mono">Fundamental analysis</p>
                  </div>
                </div>
                <span className={`w-1.5 h-1.5 rounded-full ${isAnalyzing && activeStepIndex === 0 ? "bg-emerald-400 animate-ping" : "bg-slate-600"}`}></span>
              </div>

              {/* Agent 2 Sentiment */}
              <div className="flex items-center justify-between p-2 rounded bg-slate-900/40 border-l-2 border-blue-500 relative overflow-hidden">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded bg-blue-500/10 text-blue-400 flex items-center justify-center text-[10px] font-mono">02</span>
                  <div>
                    <h4 className="text-[11px] font-bold text-slate-200">SENTIMENT PULSE</h4>
                    <p className="text-[9px] text-slate-500 font-mono">Twitter & Nairaland scan</p>
                  </div>
                </div>
                <span className={`w-1.5 h-1.5 rounded-full ${isAnalyzing && activeStepIndex === 2 ? "bg-blue-400 animate-ping" : "bg-slate-600"}`}></span>
              </div>

              {/* Agent 3 Policy */}
              <div className="flex items-center justify-between p-2 rounded bg-slate-900/40 border-l-2 border-purple-500 relative overflow-hidden">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded bg-purple-500/10 text-purple-400 flex items-center justify-center text-[10px] font-mono">03</span>
                  <div>
                    <h4 className="text-[11px] font-bold text-slate-200">NEWS INTELLIGENCE</h4>
                    <p className="text-[9px] text-slate-500 font-mono">Macro CBN monitor</p>
                  </div>
                </div>
                <span className={`w-1.5 h-1.5 rounded-full ${isAnalyzing && activeStepIndex === 1 ? "bg-purple-400 animate-ping" : "bg-slate-600"}`}></span>
              </div>

              {/* Agent 4 Scanner */}
              <div className="flex items-center justify-between p-2 rounded bg-slate-900/40 border-l-2 border-amber-500 relative overflow-hidden">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded bg-amber-500/10 text-amber-400 flex items-center justify-center text-[10px] font-mono">04</span>
                  <div>
                    <h4 className="text-[11px] font-bold text-slate-200">DIVIDEND SCANNER</h4>
                    <p className="text-[9px] text-slate-500 font-mono">Yield opportunities</p>
                  </div>
                </div>
                <span className={`w-1.5 h-1.5 rounded-full ${isAnalyzing && activeStepIndex === 3 ? "bg-amber-400 animate-ping" : "bg-slate-600"}`}></span>
              </div>

              {/* Agent 5 Beginner Explain */}
              <div className="flex items-center justify-between p-2 rounded bg-slate-900/40 border-l-2 border-rose-500 relative overflow-hidden">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded bg-rose-500/10 text-rose-400 flex items-center justify-center text-[10px] font-mono">05</span>
                  <div>
                    <h4 className="text-[11px] font-bold text-slate-200">LEARN EXPLAINER</h4>
                    <p className="text-[9px] text-slate-500 font-mono">ELI16 Youth Translator</p>
                  </div>
                </div>
                <span className={`w-1.5 h-1.5 rounded-full ${isAnalyzing && activeStepIndex === 4 ? "bg-rose-400 animate-ping" : "bg-slate-600"}`}></span>
              </div>
            </div>
          </div>

          {/* WATCHLIST QUICK PANEL (Persisted) */}
          <div className="p-5 flex-1">
            <h3 className="text-[10px] uppercase tracking-widest text-[#94a3b8] font-bold mb-3 flex items-center justify-between font-mono">
              <span>My Watchlist</span>
              <span className="text-[9px] px-1 bg-slate-800 text-emerald-400 font-mono">{watchlist.length} Tickers</span>
            </h3>
            
            {watchlist.length === 0 ? (
              <p className="text-[11px] text-slate-500 italic p-2.5 bg-slate-900/30 rounded">
                Watchlist empty. Toggle elements in tickers database!
              </p>
            ) : (
              <div className="space-y-1.5">
                {watchlist.map(sym => {
                  const item = stocks.find(s => s.symbol === sym);
                  if (!item) return null;
                  const isUp = item.change >= 0;
                  return (
                    <div 
                      key={sym} 
                      onClick={() => { 
                        setSelectedSymbol(sym); 
                        setActiveTab("research"); 
                        setIsMobileLeftSidebarOpen(false);
                      }}
                      className={`flex items-center justify-between p-2.5 bg-slate-900/60 hover:bg-slate-800/80 border transition-all cursor-pointer rounded geom-corner-cuts relative ${selectedSymbol === sym && activeTab === "research" ? "border-emerald-500 bg-emerald-950/15" : "border-slate-805"}`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-white">{sym}</span>
                        <span className="text-[10px] text-slate-400 truncate max-w-[100px]">{item.name.split(" ")[0]}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[11px] font-mono block text-white">₦{item.price}</span>
                        <span className={`text-[9px] font-mono flex items-center gap-0.5 justify-end ${isUp ? "text-emerald-400" : "text-rose-400"}`}>
                          {isUp ? "+" : ""}{item.changePercent}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-auto p-4 border-t border-slate-800 bg-emerald-950/[0.04] hidden lg:block">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider font-display mb-1">Youth Slogan</h4>
            <p className="text-[11px] text-emerald-400 italic font-mono leading-relaxed">
              "Nigeria's stock market isn't closed; it is simply waiting for a better translator."
            </p>
          </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* INTERACTION AREA (CENTER WINDOW) */}
        <main className="flex-1 flex flex-col min-w-0 bg-slate-950/20">
          <AnimatePresence mode="wait">
            
            {/* TAB CONTENT 1: RESEARCH DESK */}
            {activeTab === "research" && (
              <motion.div
                key="research-desk"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.22, ease: "easeInOut" }}
                className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-5"
              >
                  {/* Selected Stock Banner Detail Overview */}
              {selectedStock ? (
                <div className="geom-panel geom-corner-cuts p-4 sm:p-6 relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-full blur-2xl -z-10"></div>
                  
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2 flex-wrap">
                        <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded font-mono text-xs font-bold uppercase tracking-wider">
                          NGX: {selectedStock.symbol}
                        </span>
                        <span className="text-xs font-mono text-slate-400">
                          {selectedStock.sector}
                        </span>
                      </div>
                      <h2 className="text-2xl sm:text-3xl font-display font-light text-white tracking-tight">
                        {selectedStock.name}
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed">
                        {selectedStock.description}
                      </p>
                    </div>

                    <div className="flex sm:flex-row lg:flex-col items-center sm:items-center lg:items-end justify-between lg:justify-start gap-4 bg-[#171a22] p-4 rounded-lg border border-slate-800 w-full lg:w-auto shrink-0 geom-panel geom-corner-cuts">
                      <div className="text-left lg:text-right">
                        <span className="text-[10px] text-slate-400 uppercase font-mono tracking-wider">Market Price</span>
                        <div className="text-xl sm:text-2xl font-mono font-bold text-white leading-tight">
                          ₦{selectedStock.price.toFixed(2)}
                        </div>
                      </div>
                      <div className="text-right sm:text-left lg:text-right whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 font-mono text-xs px-2 py-0.5 rounded ${
                          selectedStock.change >= 0 
                            ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" 
                            : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                        }`}>
                          {selectedStock.change >= 0 ? "+" : ""}{selectedStock.changePercent}%
                        </span>
                        <span className="block text-[10px] font-mono text-slate-500 mt-1">Vol: {selectedStock.volume}</span>
                      </div>
                    </div>
                  </div>

                  {/* Dynamic Timeframe Sparkline Selection block */}
                  <div className="mt-6 border-t border-slate-800/85 pt-5 space-y-3.5">
                    <div className="flex items-center justify-between flex-wrap gap-3">
                      <div className="flex items-center gap-2">
                        <TrendingUp className={`w-4 h-4 ${selectedStock.change >= 0 ? "text-emerald-500" : "text-rose-500"}`} />
                        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-400">
                          Historical Price Action ({researchRange})
                        </span>
                      </div>
                      
                      {/* Timeframe selector controls */}
                      <div className="flex bg-slate-950/80 border border-slate-800 p-0.5 rounded font-mono text-[10px] overflow-hidden">
                        {(["1M", "3M", "6M", "1Y"] as const).map((r) => (
                          <button
                            key={r}
                            onClick={() => setResearchRange(r)}
                            className={`px-2.5 py-1 font-bold transition-all uppercase rounded-xs cursor-pointer ${
                              researchRange === r
                                ? "bg-emerald-500 text-black shadow-md font-extrabold"
                                : "text-slate-400 hover:text-white hover:bg-slate-900"
                            }`}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* SVG Interactive Chart Component Container */}
                    <div className="relative h-28 bg-[#090b0e] rounded border border-slate-800/80 p-4 pb-3 overflow-hidden flex flex-col justify-end geom-panel geom-corner-cuts">
                      {/* Grid background markers for aesthetic geometric pattern */}
                      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.015)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.015)_1px,transparent_1px)] bg-[size:16px_16px] pointer-events-none" />
                      
                      {/* Period extrema stats */}
                      <div className="absolute top-3 left-4 flex gap-4 text-[9px] font-mono text-slate-500 z-10 select-none">
                        <div>
                          <span className="uppercase tracking-wider">High</span>{" "}
                          <span className="text-emerald-400 font-bold ml-1">₦{getSparklinePath(selectedStock.symbol, selectedStock.price, selectedStock.changePercent, 100, 50, researchRange).maxPrice.toFixed(2)}</span>
                        </div>
                        <div>
                          <span className="uppercase tracking-wider">Low</span>{" "}
                          <span className="text-rose-400 font-bold ml-1">₦{getSparklinePath(selectedStock.symbol, selectedStock.price, selectedStock.changePercent, 100, 50, researchRange).minPrice.toFixed(2)}</span>
                        </div>
                      </div>

                      {/* Sparkline Visualizer */}
                      <div className="w-full h-16 relative z-10 mt-3">
                        <ResearchSparkline
                          symbol={selectedStock.symbol}
                          price={selectedStock.price}
                          changePercent={selectedStock.changePercent}
                          range={researchRange}
                          isPositive={selectedStock.change >= 0}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Geometric Quick Stats Columns */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-5 border-t border-slate-800">
                    <div className="p-4 bg-slate-900/40 rounded border border-slate-800/40 geom-corner-cuts relative overflow-hidden backdrop-blur-sm">
                      <span className="block text-[10px] text-slate-500 font-mono uppercase tracking-wider mb-0.5">
                        <GlossaryTerm term="Market Cap">Market Cap</GlossaryTerm>
                      </span>
                      <span className="text-sm font-bold text-white font-mono">₦{selectedStock.marketCap}</span>
                    </div>
                    <div className="p-4 bg-slate-900/40 rounded border border-slate-800/40 geom-corner-cuts relative overflow-hidden backdrop-blur-sm">
                      <span className="block text-[10px] text-slate-500 font-mono uppercase tracking-wider mb-0.5">
                        <GlossaryTerm term="P/E Ratio">Trailing P/E</GlossaryTerm>
                      </span>
                      <span className="text-sm font-bold text-white font-mono">{selectedStock.peRatio}x</span>
                    </div>
                    <div className="p-4 bg-slate-900/40 rounded border border-slate-800/40 geom-corner-cuts relative overflow-hidden backdrop-blur-sm">
                      <span className="block text-[10px] text-slate-500 font-mono uppercase tracking-wider mb-0.5">
                        <GlossaryTerm term="Dividend Yield">Dividend Yield</GlossaryTerm>
                      </span>
                      <span className="text-sm font-bold text-emerald-400 font-mono">{selectedStock.divYield}%</span>
                    </div>
                    <div className="p-4 bg-slate-900/40 rounded border border-slate-800/40 geom-corner-cuts relative overflow-hidden backdrop-blur-sm">
                      <span className="block text-[10px] text-slate-500 font-mono uppercase tracking-wider mb-0.5">
                        <GlossaryTerm term="Debt to Equity">Debt to Equity</GlossaryTerm>
                      </span>
                      <span className="text-sm font-bold text-white font-mono">{selectedStock.financials.debtToEquity}</span>
                    </div>
                  </div>

                  {/* Primary Buttons Area */}
                  <div className="flex flex-wrap gap-3 mt-6">
                    <button
                      onClick={() => runMultiAgentResearch(selectedStock.symbol)}
                      disabled={isAnalyzing}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold uppercase tracking-wider rounded transition-all disabled:opacity-50 cursor-pointer shadow-[0_0_20px_rgba(16,185,129,0.25)]"
                    >
                      <Sparkles className="w-4 h-4" />
                      {isAnalyzing ? "Synthesizing Agents..." : "Run Multi-Agent Synthesis"}
                    </button>
                    <button
                      onClick={() => toggleWatchlist(selectedStock.symbol)}
                      className={`px-4 py-2.5 text-xs font-bold uppercase tracking-wider border rounded transition-all ${
                        watchlist.includes(selectedStock.symbol) 
                          ? "bg-emerald-950/20 text-emerald-400 border-emerald-500/40"
                          : "border-slate-700 text-slate-300 hover:bg-slate-800"
                      }`}
                    >
                      {watchlist.includes(selectedStock.symbol) ? "★ In Watchlist" : "☆ Add to Watchlist"}
                    </button>
                    <button
                      onClick={() => sendFastMessage(`Explain the dividend risk of ${selectedStock.symbol} like I'm 16`)}
                      className="px-4 py-2.5 border border-slate-700 hover:border-emerald-500/40 text-slate-300 text-xs font-bold uppercase tracking-wider rounded transition-all hover:bg-slate-800"
                    >
                      Ask Explainer Agent
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-center p-8 bg-slate-900 border border-slate-800 rounded-xl">
                  Please select a stock ticker to analyze fundamental layers.
                </div>
              )}

              {/* LIVE AGENT PREPARATIONS OR GENERATED REPORT */}
              {selectedStock && (
                <div id="research-desk-subtabs" className="flex border-b border-slate-900/60 gap-6 font-mono text-xs pb-1 mt-2 mb-4">
                  <button
                    id="subtab-btn-analysis"
                    onClick={() => setResearchSubTab("analysis")}
                    className={`pb-2 px-1 font-bold relative transition-all uppercase tracking-wider cursor-pointer ${
                      researchSubTab === "analysis" 
                        ? "text-emerald-400 font-extrabold" 
                        : "text-slate-500 hover:text-slate-350"
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      Synthesis & Profile
                    </span>
                    {researchSubTab === "analysis" && (
                      <motion.div
                        layoutId="researchSubTabActiveBg"
                        className="absolute bottom-0 left-0 right-0 h-[2px] bg-emerald-500"
                      />
                    )}
                  </button>
                  <button
                    id="subtab-btn-financials"
                    onClick={() => setResearchSubTab("financials")}
                    className={`pb-2 px-1 font-bold relative transition-all uppercase tracking-wider cursor-pointer ${
                      researchSubTab === "financials" 
                        ? "text-emerald-400 font-extrabold" 
                        : "text-slate-500 hover:text-slate-350"
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5" />
                      Financial History
                    </span>
                    {researchSubTab === "financials" && (
                      <motion.div
                        layoutId="researchSubTabActiveBg"
                        className="absolute bottom-0 left-0 right-0 h-[2px] bg-emerald-500"
                      />
                    )}
                  </button>
                </div>
              )}

              {/* TABS VIEW SWITCHER PANEL */}
              {researchSubTab === "financials" && selectedStock ? (
                <div id="research-view-financials" className="space-y-6">
                  <QuarterFinancialsChart symbol={selectedStock.symbol} />
                </div>
              ) : (
                <div id="agent-orchestration-view" className="space-y-6">
                
                {/* SEQUENTIAL AGENT LOADING TIMELINE */}
                {isAnalyzing && (
                  <div className="geom-panel geom-corner-cuts p-6 space-y-5 shadow-xl">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping"></div>
                        <h3 className="text-xs uppercase tracking-widest text-[#10b981] font-bold font-mono">
                          Multi-Agent Collaboration Pipe Active
                        </h3>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400">
                        Analyzing {selectedStock?.symbol}
                      </span>
                    </div>

                    <p className="text-xs text-slate-400 leading-relaxed italic max-w-2xl font-mono mb-4">
                      Our platform fires up 5 specialized system-level agents to retrieve files, check investor forums, monitor CBN rate regulations, scour the NGX, and compile report insights.
                    </p>

                    <div className="space-y-3 relative before:absolute before:left-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-800">
                      {agentSteps.map((step, idx) => {
                        const isPending = idx > activeStepIndex;
                        const isActive = idx === activeStepIndex;
                        const isDone = idx < activeStepIndex;

                        return (
                          <div 
                            key={step.title}
                            className={`flex gap-3 text-left pl-1 transition-all duration-300 ${
                              isPending ? "opacity-30" : "opacity-100"
                            }`}
                          >
                            <div className="relative z-10">
                              {isDone ? (
                                <div className="w-6 h-6 rounded-full bg-emerald-500 text-black flex items-center justify-center text-[10px] font-mono font-bold">✓</div>
                              ) : isActive ? (
                                <div className="w-6 h-6 rounded-full bg-emerald-950 border border-emerald-500 text-emerald-400 flex items-center justify-center text-[10px] font-mono font-bold animate-pulse-slow">●</div>
                              ) : (
                                <div className="w-6 h-6 rounded-full bg-slate-900 border border-slate-800 text-slate-500 flex items-center justify-center text-[10px] font-mono">{idx + 1}</div>
                              )}
                            </div>

                            <div className="flex-1 pb-2">
                              <h4 className={`text-xs font-bold uppercase tracking-tight ${
                                isActive ? "text-emerald-400 font-mono" : isDone ? "text-slate-300" : "text-slate-500"
                              }`}>
                                {step.title}
                              </h4>
                              <p className="text-[11px] text-slate-400 leading-normal mt-0.5">
                                {step.detail}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* THE RENDERED BEAUTIFUL INTERACTIVE REPORT CARD */}
                {!isAnalyzing && compiledReport && (
                  <motion.div
                    whileHover={{ y: -5 }}
                    transition={{ type: "spring", stiffness: 300, damping: 20 }}
                    className="geom-panel geom-corner-cuts p-4 sm:p-8 space-y-5 shadow-2xl animate-fade-in relative hover:shadow-emerald-500/10 hover:shadow-[0_20px_45px_-12px_rgba(16,185,129,0.1)] transition-shadow duration-300"
                  >
                    <div className="absolute top-0 right-0 p-1.5 bg-emerald-500 text-black text-[9px] font-bold font-mono tracking-widest uppercase rounded-bl">
                      Orchestrated report
                    </div>
                    
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-800 pb-4 gap-3">
                      <div className="flex items-center gap-2">
                        <div className="w-4 h-4 bg-emerald-500 rounded-full flex items-center justify-center text-black text-[8px] font-bold">◆</div>
                        <span className="text-xs font-bold uppercase text-white tracking-widest">
                          Synthesis Overview
                        </span>
                      </div>
                      
                      {/* Dynamic Weekly Performance Sentiment Score Pill & Arrow */}
                      <div className="flex flex-wrap items-center gap-2.5 sm:self-auto">
                        {(() => {
                          const { data: trendData } = computeSentimentTrend(selectedStock.symbol, selectedStock.sentiment.score);
                          const initialScore = trendData[0] ? trendData[0].score : selectedStock.sentiment.score;
                          const currentScore = selectedStock.sentiment.score;
                          const diff = currentScore - initialScore;
                          
                          return (
                            <div className="flex items-center gap-2">
                              <span className="text-[9px] font-mono text-slate-500 uppercase tracking-wider">AI Vibe Score:</span>
                              <div className="flex items-center gap-1.5 bg-[#10b981]/10 px-2 py-0.5 rounded border border-emerald-500/20">
                                <span className={`text-[10px] font-mono font-bold ${
                                  currentScore >= 50 ? "text-emerald-400" : "text-rose-400"
                                }`}>
                                  {currentScore}% {currentScore >= 50 ? "BULL" : "BEAR"}
                                </span>
                                
                                {/* Subtle directional dynamic Arrow changing rotation and color based on performance */}
                                <motion.span
                                  initial={{ rotate: diff >= 0 ? 0 : 180 }}
                                  animate={{ 
                                    rotate: diff > 0 ? 0 : diff < 0 ? 180 : 90,
                                    scale: [1, 1.15, 1]
                                  }}
                                  transition={{ type: "spring", stiffness: 220, damping: 14 }}
                                  title={`Previous week's baseline shift: ${diff >= 0 ? "+" : ""}${diff}%`}
                                  className={`inline-flex items-center font-bold ${
                                    diff > 0 
                                      ? "text-emerald-400" 
                                      : diff < 0 
                                        ? "text-rose-400" 
                                        : "text-blue-400"
                                  }`}
                                >
                                  {diff > 0 ? (
                                    <TrendingUp className="w-3.5 h-3.5" />
                                  ) : diff < 0 ? (
                                    <TrendingDown className="w-3.5 h-3.5" />
                                  ) : (
                                    <Activity className="w-3.5 h-3.5" />
                                  )}
                                </motion.span>
                                
                                <span className={`text-[9px] font-mono font-semibold ${
                                  diff > 0 ? "text-emerald-500" : diff < 0 ? "text-rose-500" : "text-slate-500"
                                }`}>
                                  ({diff >= 0 ? "+" : ""}{diff}%)
                                </span>
                              </div>
                            </div>
                          );
                        })()}

                        <span className="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-mono">
                          QUERY_ID: IA-{selectedSymbol}-2026
                        </span>
                      </div>
                    </div>

                    {/* Report body */}
                    <div className="prose prose-invert prose-emerald max-w-none text-sm text-slate-300 leading-relaxed font-sans space-y-4">
                      <Markdown>{compiledReport}</Markdown>
                    </div>

                    {/* Highly interactive 30D Moving Average Sentiment Trend Analyzer */}
                    <ReportSentimentTrend symbol={selectedStock.symbol} currentScore={selectedStock.sentiment.score} />

                    <div className="mt-8 pt-4 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-[11px] text-slate-500 font-mono">
                      <span>Sources Citations: Nairaland Forum, CBN Directives, SEC Filings (NGX-2026)</span>
                      <span>Confidence Threshold: High</span>
                    </div>
                  </motion.div>
                )}

                {/* DEFAULT REUSE VALUE STATS PANEL (WHEN NO ACTIVE COMPILED REPORT YET) */}
                {!isAnalyzing && !compiledReport && selectedStock && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                    {/* Financial health */}
                    <div className="geom-panel geom-corner-cuts p-4 sm:p-6 space-y-4 text-left">
                      <h3 className="text-xs uppercase tracking-widest text-slate-400 font-bold flex items-center gap-2">
                        <Building2 className="w-3.5 h-3.5 text-emerald-500" />
                        Finances (GAAP)
                      </h3>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="border-l border-slate-800 pl-3">
                          <span className="text-[9px] uppercase font-mono tracking-wider text-slate-500 block">Revenue</span>
                          <span className="text-sm font-bold text-white font-mono">{selectedStock.financials.revenue}</span>
                        </div>
                        <div className="border-l border-slate-800 pl-3">
                          <span className="text-[9px] uppercase font-mono tracking-wider text-slate-500 block">Net Income</span>
                          <span className="text-sm font-bold text-white font-mono">{selectedStock.financials.profit}</span>
                        </div>
                        <div className="border-l border-slate-800 pl-3">
                          <span className="text-[9px] uppercase font-mono tracking-wider text-slate-500 block">Net Margin</span>
                          <span className="text-sm font-bold text-white font-mono">{selectedStock.financials.netMargin}</span>
                        </div>
                        <div className="border-l border-slate-800 pl-3">
                          <span className="text-[9px] uppercase font-mono tracking-wider text-slate-500 block">D/E Ratio</span>
                          <span className="text-sm font-bold text-white font-mono">{selectedStock.financials.debtToEquity}</span>
                        </div>
                      </div>
                    </div>

                    {/* Sentiment pulse indicator */}
                    <div className="geom-panel geom-corner-cuts p-4 sm:p-6 space-y-4 text-left">
                      <h3 className="text-xs uppercase tracking-widest text-slate-400 font-bold flex items-center justify-between">
                        <span className="flex items-center gap-2">
                          <Layers className="w-3.5 h-3.5 text-blue-400" />
                          Retail Vibe Monitor
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={handleDownloadSentimentCsv}
                            title="Download sentiment history CSV"
                            className="p-1 hover:bg-slate-800 text-slate-500 hover:text-emerald-400 border border-slate-805 hover:border-emerald-500/20 rounded transition-all cursor-pointer flex items-center justify-center"
                          >
                            <Download className="w-3 h-3" />
                          </button>
                          <span className="text-[9px] px-2 py-0.5 bg-blue-500/10 text-blue-400 font-mono italic">live buzz</span>
                        </div>
                      </h3>
                      
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-slate-300 font-semibold">Nairaland / Twitter Index Trend</span>
                          <span className={`text-xs font-mono font-bold px-1.5 py-0.5 rounded ${
                            selectedStock.sentiment.score >= 50 ? "text-emerald-400 bg-emerald-500/10" : "text-rose-400 bg-rose-500/10"
                          }`}>
                            {selectedStock.sentiment.score}% {selectedStock.sentiment.score >= 50 ? "Bullish" : "Bearish"}
                          </span>
                        </div>

                        {/* High-fidelity D3 Sentiment Timeline */}
                        <div className="h-32 w-full bg-[#07090c] rounded border border-slate-800/80 p-3 pt-4 overflow-hidden relative geom-panel">
                          {/* Aesthetic mesh grid backdrop pattern */}
                          <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.006)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.006)_1px,transparent_1px)] bg-[size:10px_10px] pointer-events-none" />
                          <SentimentTimeline
                            symbol={selectedStock.symbol}
                            currentScore={selectedStock.sentiment.score}
                          />
                        </div>

                        {/* Agentic Trend Summary Box */}
                        {(() => {
                          const { summary } = computeSentimentTrend(selectedStock.symbol, selectedStock.sentiment.score);
                          return (
                            <motion.div 
                              key={`summary-${selectedStock.symbol}`}
                              initial={{ opacity: 0, y: 4 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.4 }}
                              className="p-3 bg-blue-950/15 border border-blue-900/25 rounded-lg flex items-start gap-2.5"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                              <div className="space-y-0.5">
                                <span className="block text-[8px] font-mono font-bold tracking-widest text-[#60a5fa] uppercase">
                                  AGENTIC TREND SUMMARY
                                </span>
                                <p className="text-[10.5px] text-slate-300 leading-normal font-sans font-medium">
                                  {summary}
                                </p>
                              </div>
                            </motion.div>
                          );
                        })()}

                        <p className="text-[11px] text-slate-400 leading-normal italic">
                          " {selectedStock.sentiment.narrative} "
                        </p>

                        <div className="flex flex-wrap gap-1.5 pt-1.5">
                          {selectedStock.sentiment.trendingTopics.map(tag => (
                            <span key={tag} className="text-[9px] px-2 py-0.5 bg-slate-900 text-slate-300 font-mono border border-slate-800 rounded hover:text-blue-400 hover:border-blue-900/30 transition-colors">
                              #{tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Anchor key advice bullets */}
                    <div className="geom-panel geom-corner-cuts p-4 sm:p-6 md:col-span-2 text-left space-y-4">
                      <h3 className="text-xs uppercase tracking-widest text-slate-400 font-bold flex items-center gap-2">
                        <Info className="w-3.5 h-3.5 text-amber-400" />
                        Anchor Intelligence Notes
                      </h3>
                      <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 pl-1">
                        {selectedStock.bulletPoints.map((bullet, idx) => (
                          <li key={idx} className="text-xs text-slate-400 leading-relaxed flex items-start gap-2">
                            <span className="text-emerald-500 shrink-0 font-mono mt-0.5">◆</span>
                            <span>{bullet}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

              </div>
              )}
            </motion.div>
          )}

          {/* TAB CONTENT 2: AI COPILOT ARENA (CHAT CONSOLE) */}
          {activeTab === "chat" && (
            <motion.div
              key="chat-arena"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.22, ease: "easeInOut" }}
              className="flex-1 flex flex-col justify-between overflow-hidden text-left"
            >
              
              {/* Sleek expandable diagnostic panel */}
              <div className="mx-4 sm:mx-6 mt-4 p-3 bg-slate-950/60 border border-slate-900 rounded geom-corner-cuts">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Activity className={`w-4 h-4 ${diagnosticData?.status === "Connected" ? "text-emerald-500" : "text-amber-500 animate-pulse"}`} />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-300 font-display">
                      AI Model Connection Console
                    </span>
                    <span className={`text-[10px] uppercase font-mono px-2 py-0.5 rounded ${
                      diagnosticData?.status === "Connected" 
                        ? "bg-emerald-950/80 text-emerald-400 border border-emerald-800" 
                        : "bg-amber-950/80 text-amber-400 border border-amber-900"
                    }`}>
                      {diagnosticData?.status || "Detecting..."}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button 
                      onClick={() => setShowDiagnosticSection(!showDiagnosticSection)}
                      className="text-xs font-mono text-slate-500 hover:text-white cursor-pointer select-none"
                    >
                      {showDiagnosticSection ? "[ Hide Diagnostic Details ]" : "[ Show Diagnostic Details ]"}
                    </button>
                    <button 
                      onClick={runLlmDiagnostic}
                      disabled={runningDiagnostic}
                      className="flex items-center gap-1.5 text-[11px] bg-slate-900 hover:bg-slate-800 text-slate-300 px-2 py-1 rounded border border-slate-800 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${runningDiagnostic ? "animate-spin" : ""}`} />
                      Ping Test
                    </button>
                  </div>
                </div>

                {showDiagnosticSection && (
                  <div className="mt-3 pt-3 border-t border-slate-900/60 grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className="flex flex-col space-y-0.5">
                      <span className="text-[10px] uppercase tracking-wider font-mono text-slate-500">
                        Primary Key Active
                      </span>
                      <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                        <span className={`w-1.5 h-1.5 rounded-full ${diagnosticData?.keyStatus === "Active" || diagnosticData?.keyStatus === "Configured" ? "bg-emerald-500" : "bg-amber-500 animate-pulse"}`}></span>
                        {diagnosticData?.keyStatus || "Detecting..."}
                      </span>
                    </div>

                    <div className="flex flex-col space-y-0.5">
                      <span className="text-[10px] uppercase tracking-wider font-mono text-slate-500">
                        Default LLM Engine
                      </span>
                      <span className="text-xs font-semibold text-slate-300 font-mono">
                        {diagnosticData?.modelUsed || "Dynamic Grounded Simulator"}
                      </span>
                    </div>

                    <div className="flex flex-col space-y-0.5">
                      <span className="text-[10px] uppercase tracking-wider font-mono text-slate-500">
                        Diagnostic Ping
                      </span>
                      <span className="text-xs font-semibold text-slate-300 font-mono">
                        {runningDiagnostic ? "Pinging..." : diagnosticData?.latency ? `${diagnosticData.latency} ms` : "---"}
                      </span>
                    </div>

                    <div className="flex flex-col space-y-0.5">
                      <span className="text-[10px] uppercase tracking-wider font-mono text-slate-500">
                        Fallback Cascade
                      </span>
                      <span className="text-xs font-semibold text-emerald-400 font-mono flex items-center gap-1">
                        <Layers className="w-3.5 h-3.5" />
                        3.5-Flash → Lite
                      </span>
                    </div>

                    {diagnosticData?.error && (
                      <div className="col-span-2 sm:col-span-4 bg-amber-950/20 px-3 py-2 rounded border border-amber-950 text-[11px] text-amber-400 leading-relaxed font-mono">
                        ⚠️ <strong>LLM Engine Notice</strong>: {diagnosticData.error}
                      </div>
                    )}
                  </div>
                )}

                {/* Active Model Selector and Description */}
                <div className="mt-3 pt-3 border-t border-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Cpu className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <div>
                      <span className="text-[10px] sm:text-xs font-bold text-slate-300 uppercase tracking-widest font-display block">
                        Active Copilot Engine
                      </span>
                      <span className="text-[9px] text-slate-500 font-mono block">
                        {selectedLlmId === "llama" 
                          ? "Meta Llama 3.3 (Free Tier, Highly Optimized)" 
                          : selectedLlmId === "gemini" 
                          ? "Gemini 3.5 Flash (Complex Multimodal Model)" 
                          : "Gemini 3.1 Flash-Lite (Eco Latency-Optimized)"
                        }
                      </span>
                    </div>
                  </div>
                  
                  <div className="flex bg-slate-900/80 p-0.5 rounded border border-slate-800 shrink-0 select-none overflow-hidden sm:max-w-xs w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setSelectedLlmId("llama")}
                      className={`flex-1 sm:flex-initial text-center px-3 py-1.5 text-[10px] sm:text-[11px] font-mono rounded-sm transition-all duration-150 cursor-pointer ${
                        selectedLlmId === "llama"
                          ? "bg-emerald-500 text-black font-bold"
                          : "text-slate-400 hover:text-white hover:bg-slate-950/40"
                      }`}
                    >
                      🦙 Llama 3.3 (Free)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedLlmId("gemini")}
                      className={`flex-1 sm:flex-initial text-center px-3 py-1.5 text-[10px] sm:text-[11px] font-mono rounded-sm transition-all duration-150 cursor-pointer ${
                        selectedLlmId === "gemini"
                          ? "bg-emerald-500 text-black font-bold"
                          : "text-slate-400 hover:text-white hover:bg-slate-950/40"
                      }`}
                    >
                      🌟 3.5 Flash
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedLlmId("lite")}
                      className={`flex-1 sm:flex-initial text-center px-3 py-1.5 text-[10px] sm:text-[11px] font-mono rounded-sm transition-all duration-150 cursor-pointer ${
                        selectedLlmId === "lite"
                          ? "bg-emerald-500 text-black font-bold"
                          : "text-slate-400 hover:text-white hover:bg-slate-950/40"
                      }`}
                    >
                      ⚡ Lite
                    </button>
                  </div>
                </div>
              </div>

              {/* Message Arena */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                
                {chatHistory.map(msg => {
                  const isUser = msg.role === "user";
                  return (
                    <div 
                      key={msg.id} 
                      className={`flex gap-3 max-w-3xl ${isUser ? "ml-auto flex-row-reverse" : "mr-auto"}`}
                    >
                      <div className={`w-7 h-7 rounded-sm flex items-center justify-center shrink-0 font-display text-xs ${
                        isUser 
                          ? "bg-emerald-500 text-black font-bold" 
                          : "bg-slate-900 border border-slate-700 text-emerald-400"
                      }`}>
                        {isUser ? "ME" : "KA"}
                      </div>

                      <div className={`p-4 rounded-xl border relative text-left ${
                        isUser 
                          ? "bg-[#161a23] border-slate-700 text-slate-100" 
                          : "bg-[#101217] border-slate-800/80 text-slate-200 shadow-xl"
                      }`}>
                        <div className="prose prose-invert prose-emerald text-xs sm:text-sm leading-relaxed max-w-none">
                          <Markdown>{msg.text}</Markdown>
                        </div>

                        {/* Sandbox / simulated label */}
                        {!isUser && msg.simulated && (
                          <div className="text-[9px] text-[#ecc94b] font-mono mt-3 opacity-80 flex items-center gap-1 border-t border-slate-800/40 pt-2">
                            <span className="w-1.5 h-1.5 bg-amber-500 rounded-full"></span>
                            Mock Offline Assistant Engine Context (GEMINI Key not provided in Secrets Box)
                          </div>
                        )}

                        {!isUser && !msg.simulated && msg.modelUsed && (
                          <div className="text-[9px] text-emerald-400 font-mono mt-3 opacity-80 flex items-center gap-1 border-t border-slate-800/40 pt-2 text-left">
                            <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></span>
                            Processed via {msg.modelUsed}
                          </div>
                        )}

                        <span className="absolute bottom-1 right-2 text-[9px] font-mono text-slate-500">
                          {msg.timestamp}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {chatLoading && (
                  <div className="flex gap-3 mr-auto items-center">
                    <div className="w-7 h-7 rounded-sm bg-slate-900 border border-emerald-500 text-emerald-400 flex items-center justify-center text-xs animate-pulse">
                      AT
                    </div>
                    <div className="p-3 bg-[#101217] border border-slate-800 rounded-xl flex items-center gap-2">
                       <div className="w-2 h-2 bg-emerald-500 rounded-full animate-bounce"></div>
                       <div className="w-2 h-2 bg-emerald-500 rounded-full animate-bounce delay-100"></div>
                       <div className="w-2 h-2 bg-emerald-500 rounded-full animate-bounce delay-200"></div>
                      <span className="text-xs font-mono text-slate-500 ml-1">Apex Copilot is thinking...</span>
                    </div>
                  </div>
                )}

                <div ref={chatBottomRef} />
              </div>

              {/* Chat Input Dock Area */}
              <div className="p-4 bg-[#0D0F14] border-t border-slate-800 space-y-3">
                
                {/* Micro Buttons Quick Actions */}
                <div className="flex flex-wrap gap-2">
                  <span className="text-[10px] text-slate-500 font-mono flex items-center gap-1 uppercase tracking-wider select-none shrink-0 py-1">
                    Quick Queries:
                  </span>
                  <button 
                    onClick={() => sendFastMessage("What is a P/E ratio in plain English?")}
                    className="text-[11px] px-2.5 py-1 bg-slate-900 border border-slate-800 rounded hover:border-emerald-500/30 text-slate-300 transition-all cursor-pointer"
                  >
                    💡 P/E Ratio
                  </button>
                  <button 
                    onClick={() => sendFastMessage("How do I get my CSCS profile set up in Nigeria?")}
                    className="text-[11px] px-2.5 py-1 bg-slate-900 border border-slate-800 rounded hover:border-emerald-500/30 text-slate-300 transition-all cursor-pointer"
                  >
                    💳 CSCS Account Info
                  </button>
                  <button 
                    onClick={() => sendFastMessage("Which stocks on the NGX pay high dividend yields?")}
                    className="text-[11px] px-2.5 py-1 bg-slate-900 border border-slate-800 rounded hover:border-emerald-500/30 text-slate-300 transition-all cursor-pointer"
                  >
                    💰 Best Dividend Yields
                  </button>
                </div>

                <form onSubmit={handleSendChat} className="flex gap-3 bg-slate-900 border border-slate-800 rounded-lg px-3.5 py-2 items-center">
                  <div className="text-emerald-500 font-bold font-mono">◆</div>
                  <input 
                    type="text"
                    value={chatMessage}
                    onChange={(e) => setChatMessage(e.target.value)}
                    placeholder="Ask about any NGX stock, IPO timeline, policy shifts..."
                    className="flex-1 bg-transparent border-0 text-white outline-none focus:ring-0 text-sm select-text"
                  />
                  <button 
                    type="submit"
                    disabled={chatLoading || !chatMessage.trim()}
                    className="p-1 px-3 bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-black text-xs font-bold uppercase tracking-wider rounded transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send
                  </button>
                </form>
              </div>

            </motion.div>
          )}

          {/* TAB CONTENT 3: DAILY BRIEF AGENT */}
          {activeTab === "brief" && (
            <motion.div
              key="daily-brief"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.22, ease: "easeInOut" }}
              className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-5"
            >
              <div className="geom-panel geom-corner-cuts p-4 sm:p-6 relative overflow-hidden text-left shadow-xl">
                <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-full blur-2xl -z-10"></div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4 mb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-emerald-500/10 text-emerald-400 rounded-lg border border-emerald-500/20">
                      <Newspaper className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold tracking-widest px-2 py-0.5 bg-emerald-500/10 text-emerald-400 rounded font-mono uppercase">
                          Morning Release
                        </span>
                        <span className="flex items-center gap-1 text-[10px] font-mono text-slate-500">
                          <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping"></span>
                          ESTABLISHED 2026
                        </span>
                      </div>
                      <h2 className="text-xl font-display font-bold text-white mt-1">
                        Apex Daily Intelligence Brief
                      </h2>
                    </div>
                  </div>

                  <button
                    onClick={fetchDailyBrief}
                    disabled={loadingBrief}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white text-xs font-bold uppercase tracking-wider rounded transition-all cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingBrief ? "animate-spin" : ""}`} />
                    Compile Current Brief
                  </button>
                </div>

                {loadingBrief ? (
                  <div className="py-16 flex flex-col items-center justify-center gap-3">
                    <div className="w-8 h-8 border-3 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin"></div>
                    <span className="text-xs font-mono text-slate-500 animate-pulse-slow">Newsletter Brief Agent is compiling macroeconomic telemetry...</span>
                  </div>
                ) : (
                  <div className="prose prose-invert prose-emerald max-w-none text-sm text-slate-300 leading-relaxed font-sans space-y-4">
                    <Markdown>{dailyBrief}</Markdown>
                  </div>
                )}

                <div className="mt-8 pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-[10px] font-mono text-[#475569]">
                  <div className="flex items-center gap-3.5">
                    <span>INDEX ALL-SHARE: <strong className="text-slate-300">98,245.20 (+0.84%)</strong></span>
                    <span>|</span>
                    <span>CBN DIR: <strong className="text-slate-300">22.75% MPR</strong></span>
                  </div>
                  <span>Last Compiled: Today, {new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB CONTENT 4: IPO WATCH REGISTER */}
          {activeTab === "ipos" && (
            <motion.div
              key="ipos-register"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.22, ease: "easeInOut" }}
              className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-5"
            >
              <div className="text-left max-w-4xl mx-auto space-y-5">
                <div>
                  <h2 className="text-2xl font-display font-light text-white tracking-tight">
                    IPO & Rights Offerings Discovery
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-400 mt-1 leading-relaxed">
                    Access secondary listing rumors and active primary corporate Right issues declared with the Securities and Exchange Commission (SEC) of Nigeria. No gatekeepers, complete action-blueprints.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                  {ipos.map(ipo => {
                    const isAlertActive = alerts.includes(ipo.id);
                    return (
                      <div 
                        key={ipo.id}
                        className="geom-panel geom-corner-cuts p-4 sm:p-6 space-y-4 flex flex-col justify-between relative overflow-hidden"
                      >
                        {ipo.relevance === "Very High" && (
                          <div className="absolute top-0 right-0 p-1 bg-amber-500 text-black text-[8px] font-bold uppercase font-mono tracking-widest">
                            🔥 High Yield Offer
                          </div>
                        )}
                        {ipo.relevance === "High" && (
                          <div className="absolute top-0 right-0 p-1 bg-emerald-500 text-black text-[8px] font-bold uppercase font-mono tracking-widest">
                            🌟 Hot Rumor
                          </div>
                        )}

                        <div className="space-y-4">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] bg-slate-900 border border-slate-800 text-emerald-400 px-1.5 py-0.5 rounded font-mono font-bold uppercase">
                              {ipo.status}
                            </span>
                            <span className="text-[10px] text-slate-500 font-mono">
                              Timeline: {ipo.timeline}
                            </span>
                          </div>

                          <div>
                            <h3 className="text-base font-bold text-white font-display">
                              {ipo.name}
                            </h3>
                            <p className="text-xs text-slate-400 leading-relaxed mt-1.5">
                              {ipo.description}
                            </p>
                          </div>

                          {/* Reactive Subscription Timeline Countdown */}
                          <IpoCountdown
                            ipoId={ipo.id}
                            ipoName={ipo.name}
                            isAlertActive={isAlertActive}
                            onToggleAlert={() => toggleAlert(ipo.id)}
                          />

                          <div className="p-3 bg-slate-950/30 rounded border border-slate-800/40">
                            <h4 className="text-[10px] uppercase text-emerald-400 font-mono font-bold tracking-wider mb-1 flex items-center gap-1">
                              <Compass className="w-3 h-3" />
                              Action Blueprint (For You)
                            </h4>
                            <p className="text-[11px] text-slate-300 leading-normal">
                              {ipo.actionGuide}
                            </p>
                          </div>

                          {/* Prospectus slide over launcher */}
                          <button
                            onClick={() => setSelectedProspectus({ id: ipo.id, name: ipo.name })}
                            className="w-full py-2 bg-slate-905/60 hover:bg-slate-850 border border-slate-800/80 rounded text-[10px] font-mono font-bold text-slate-300 hover:text-emerald-400 hover:border-emerald-500/30 uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-150"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            View Prospectus Summary
                          </button>
                        </div>

                        <div className="pt-3 border-t border-slate-800/40 flex items-center justify-between text-[11px] font-mono text-slate-500">
                          <span>
                            Est. Capital Pool: <strong className="text-white">{ipo.size}</strong>
                          </span>
                          <span className="text-emerald-500 font-bold bg-emerald-950/20 px-1.5 py-0.5 rounded border border-emerald-900/10">
                            SEC REGISTERED
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Dynamic Prospectus Side Sheet Drawer */}
                <IpoProspectusModal
                  ipoId={selectedProspectus?.id || ""}
                  ipoName={selectedProspectus?.name || ""}
                  isOpen={!!selectedProspectus}
                  onClose={() => setSelectedProspectus(null)}
                />

                <div className="p-4 bg-emerald-950/10 rounded-xl border border-emerald-900/30 text-xs text-emerald-400 leading-relaxed flex items-start gap-2 max-w-3xl">
                  <HelpCircle className="w-4 h-4 shrink-0 text-emerald-500 mt-0.5" />
                  <div>
                    <span className="font-bold">What is a <GlossaryTerm term="CSCS">CSCS</GlossaryTerm> Brokerage Identifier?</span> To purchase listed shares, you require a unique numerical ID stored digitally with the <GlossaryTerm term="CSCS">Central Securities Clearing System</GlossaryTerm>. You can provision this in minutes inside legal fintech broker portals globally (e.g. Trove, Bamboo, Chaka) right with your bank verification BVN codes.
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          </AnimatePresence>
        </main>

        {/* RIGHT SIDEBAR: TICKERS DATABASE & SEARCH */}
        <AnimatePresence initial={false}>
          {(!isMobile || isMobileRightSidebarOpen) && (
            <motion.aside
              initial={isMobile ? { height: 0, opacity: 0 } : undefined}
              animate={isMobile ? { height: "auto", opacity: 1 } : undefined}
              exit={isMobile ? { height: 0, opacity: 0 } : undefined}
              transition={{ duration: 0.25, ease: "easeInOut" }}
              className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l border-slate-800 bg-[#0D0F14]/20 flex flex-col shrink-0 overflow-hidden lg:flex"
            >
          
          {/* Header & Filter Controls */}
          <div className="p-5 border-b border-slate-800 space-y-3 bg-[#0d0f14]/60">
            <div className="flex justify-between items-center">
              <h3 className="text-[11px] uppercase tracking-widest text-[#94a3b8] font-bold flex items-center gap-1.5 font-mono">
                <Compass className="w-4 h-4 text-emerald-400" />
                NGX Tickers Database
              </h3>
              <span className="text-[10px] text-emerald-500 font-mono">
                {stocks.length} Companies
              </span>
            </div>

            {/* Micro Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input 
                type="text" 
                value={searchQuery}
                onFocus={() => setIsSearchFocused(true)}
                onBlur={() => setIsSearchFocused(false)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search symbol or name..."
                className="w-full bg-slate-900 border border-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded px-2 pl-8 py-1.5 text-xs text-white outline-none placeholder-slate-500"
              />

              {/* Auto suggest dropdown */}
              {isSearchFocused && searchQuery.trim().length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-[#0f111a]/95 border border-emerald-500/30 rounded shadow-2xl z-50 overflow-hidden divide-y divide-slate-800/60 backdrop-blur-md">
                  {stocks.filter(s => 
                    s.symbol.toLowerCase().includes(searchQuery.toLowerCase()) || 
                    s.name.toLowerCase().includes(searchQuery.toLowerCase())
                  ).slice(0, 5).map(item => {
                    const isPositive = item.change >= 0;
                    return (
                      <div
                        key={item.symbol}
                        onMouseDown={(e) => {
                          e.preventDefault(); // Prevents input blur from firing before selection is registered
                          setSelectedSymbol(item.symbol);
                          setSearchQuery("");
                          setIsSearchFocused(false);
                          setActiveTab("research");
                          setIsMobileLeftSidebarOpen(false);
                          setIsMobileRightSidebarOpen(false);
                        }}
                        className="flex items-center justify-between p-2.5 hover:bg-emerald-500/15 cursor-pointer transition-colors text-left"
                      >
                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-950/45 px-1.5 py-0.25 rounded border border-emerald-800/30">
                              {item.symbol}
                            </span>
                            <span className="text-[9px] text-slate-400 truncate max-w-[120px]">
                              {item.sector.split(" / ")[0]}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-200 font-medium truncate max-w-[170px] mt-0.5">
                            {item.name}
                          </span>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-[11px] font-mono text-white block">
                            ₦{item.price.toFixed(2)}
                          </span>
                          <span className={`text-[9px] font-mono block ${isPositive ? 'text-emerald-400' : 'text-rose-450'}`}>
                            {isPositive ? "▲" : "▼"}{isPositive ? "+" : ""}{item.changePercent}%
                          </span>
                        </div>
                      </div>
                    );
                  })}
                  {stocks.filter(s => 
                    s.symbol.toLowerCase().includes(searchQuery.toLowerCase()) || 
                    s.name.toLowerCase().includes(searchQuery.toLowerCase())
                  ).length === 0 && (
                    <div className="p-3 text-center text-xs text-slate-500 font-mono">
                      No suggestions found
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Quick Micro Sector Filters */}
            <div className="flex gap-1 overflow-x-auto pb-1 scrollbar-none">
              {sectorList.map(sector => {
                const label = sector === "All" ? "All" : sector.substring(0, 11) + "..";
                const isSelected = selectedSector === sector;
                return (
                  <button
                    key={sector}
                    title={sector}
                    onClick={() => setSelectedSector(sector)}
                    className={`text-[9px] font-mono px-2 py-0.75 rounded-sm shrink-0 transition-all border ${
                      isSelected 
                        ? "bg-slate-700 border-emerald-500 text-emerald-400 font-bold"
                        : "bg-slate-900/60 border-slate-800 text-slate-400 hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Core Ticker Listing */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {loadingStocks ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2">
                <div className="w-5 h-5 border-2 border-slate-800 border-t-emerald-500 rounded-full animate-spin"></div>
                <span className="text-[10px] font-mono text-slate-600">Sifting boards...</span>
              </div>
            ) : filteredStocks.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-500 font-mono">
                No matching titles found.
              </div>
            ) : (
              <AnimatePresence mode="popLayout">
                {filteredStocks.map((item, idx) => {
                  const isSelected = selectedSymbol === item.symbol;
                  const isPositive = item.change >= 0;
                  const spark = getSparklinePath(item.symbol, item.price, item.changePercent);
                  return (
                    <motion.div
                      layout
                      initial={{ opacity: 0, y: 15, filter: "blur(4px)" }}
                      animate={{ 
                        opacity: 1, 
                        y: 0, 
                        filter: "blur(0px)",
                        ...(isSelected ? {
                          scale: [1, 1.02, 1],
                          boxShadow: [
                            "0 0 0px rgba(16, 185, 129, 0)",
                            "0 0 12px rgba(16, 185, 129, 0.3)",
                            "0 0 0px rgba(16, 185, 129, 0)"
                          ]
                        } : {})
                      }}
                      exit={{ opacity: 0, scale: 0.95, filter: "blur(4px)" }}
                      key={item.symbol}
                      onClick={() => { 
                        setSelectedSymbol(item.symbol); 
                        setActiveTab("research"); 
                        setIsMobileLeftSidebarOpen(false);
                        setIsMobileRightSidebarOpen(false);
                      }}
                      whileHover={{ 
                        scale: 1.015,
                        backgroundColor: isSelected ? "rgba(17, 20, 25, 0.95)" : "rgba(30, 41, 59, 0.55)"
                      }}
                      whileTap={{ scale: 0.985 }}
                      transition={{ 
                        type: "spring",
                        stiffness: 300,
                        damping: 24,
                        delay: Math.min(idx * 0.035, 0.25)
                      }}
                      className={`group cursor-pointer rounded p-3.5 text-left border transition-all duration-150 geom-corner-cuts relative overflow-hidden ${
                        isSelected 
                          ? "bg-[#111419]/90 border-emerald-500 text-white"
                          : "bg-slate-900/30 hover:bg-slate-800/50 border-slate-800/40 hover:border-emerald-500/20 text-slate-300"
                      }`}
                    >
                      {/* Active Item Glide Highlighter */}
                      {isSelected && (
                        <motion.div
                          layoutId="sharedActiveHighlight"
                          className="absolute inset-0 bg-emerald-500/[0.04] border border-emerald-500/10 rounded z-0 pointer-events-none geom-corner-cuts"
                          transition={{ type: "spring", stiffness: 350, damping: 28 }}
                        />
                      )}

                      <div className="relative z-10">
                        <div className="flex justify-between items-start mb-1.5">
                          <div className="flex items-center gap-1.5">
                            <span className={`text-[10px] font-mono font-bold px-1.5 py-0.25 rounded border ${
                              isSelected 
                                ? "bg-emerald-900/30 border-emerald-700 text-emerald-400" 
                                : "bg-slate-900 border-slate-800 text-slate-400"
                            }`}>
                              {item.symbol}
                            </span>
                            <span className="text-[10px] font-medium text-slate-400 truncate max-w-[100px]">
                              {item.sector.split(" / ")[0]}
                            </span>
                          </div>

                          <div className={`inline-flex items-center gap-0.5 font-mono text-[9px] px-1 py-0.25 rounded ${
                            isPositive 
                              ? "bg-emerald-500/10 text-emerald-400" 
                              : "bg-rose-500/10 text-rose-400"
                          }`}>
                            {isPositive ? "▲" : "▼"}{isPositive ? "+" : ""}{item.changePercent}%
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-3 mb-1.5">
                          <div className="min-w-0 flex-1">
                            <h4 className="text-xs font-bold font-display truncate text-white uppercase group-hover:text-emerald-400 transition-colors">
                              {item.name}
                            </h4>
                          </div>
                          <div className="shrink-0 bg-slate-950/40 border border-slate-800/40 rounded px-1.5 py-1 flex items-center justify-center">
                            <svg width="68" height="15" className="overflow-visible">
                              <path
                                d={spark.path}
                                fill="none"
                                stroke={isPositive ? "#10b981" : "#f43f5e"}
                                strokeWidth="1.25"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <circle
                                cx={spark.lastPoint.x}
                                cy={spark.lastPoint.y}
                                r="1.75"
                                fill={isPositive ? "#34d399" : "#fb7185"}
                              />
                            </svg>
                          </div>
                        </div>

                        {/* Compact Financial Stats */}
                        <div className="flex items-center justify-between text-[10px] mt-1.5 text-slate-500 font-mono border-t border-slate-800/10 pt-1.5">
                          <span>₦{item.price.toFixed(2)}</span>
                          <span>
                            <GlossaryTerm term="Dividend Yield" align="right">Yield {item.divYield}%</GlossaryTerm>
                          </span>
                          <span>
                            <GlossaryTerm term="P/E Ratio" align="right">P/E {item.peRatio}</GlossaryTerm>
                          </span>
                        </div>
                      </div>
                    </motion.div>
                );
              })}
              </AnimatePresence>
            )}
          </div>

          {/* Community snapshot card bottom */}
          <div className="p-4 border-t border-slate-800 bg-[#0D0F14]/20">
            <div className="flex items-center gap-2 mb-2 justify-between">
              <div className="flex -space-x-1.5">
                <div className="w-5 h-5 rounded-full border border-black bg-slate-800 flex items-center justify-center text-[7px] font-mono text-slate-400">B</div>
                <div className="w-5 h-5 rounded-full border border-black bg-emerald-700 flex items-center justify-center text-[7px] font-mono text-emerald-100">K</div>
                <div className="w-5 h-5 rounded-full border border-black bg-slate-700 flex items-center justify-center text-[7px] font-mono text-slate-400">O</div>
              </div>
              <span className="text-[9px] text-[#475569] font-mono font-bold tracking-tight uppercase">
                1,248 INVESTORS LIVE
              </span>
            </div>
            <p className="text-[10px] tracking-tight hover:text-emerald-400 transition-colors cursor-pointer text-slate-400 leading-normal italic text-left">
              "Zenith dividend at 9.6% yield is pure steeze... comparing FX hedges next."
            </p>
          </div>
            </motion.aside>
          )}
        </AnimatePresence>

      </div>

    </div>
  );
}
