export interface StockSentiment {
  narrative: string;
  score: number;
  trendingTopics: string[];
}

export interface StockFinancials {
  revenue: string;
  profit: string;
  netMargin: string;
  debtToEquity: string;
}

export interface Stock {
  symbol: string;
  name: string;
  sector: string;
  price: number;
  change: number;
  changePercent: number;
  marketCap: string;
  peRatio: number;
  divYield: number;
  volume: string;
  description: string;
  sentiment: StockSentiment;
  bulletPoints: string[];
  financials: StockFinancials;
}

export interface Ipo {
  id: string;
  name: string;
  status: string;
  timeline: string;
  size: string;
  relevance: string;
  description: string;
  actionGuide: string;
}

export interface AgentStep {
  title: string;
  status: string;
  detail: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
  timestamp: string;
  simulated?: boolean;
  modelUsed?: string;
}
