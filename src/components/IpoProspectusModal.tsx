import React, { useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, Building2, AlertTriangle, Coins, FileText, CheckCircle2 } from "lucide-react";

interface ProspectusDetails {
  issuerInfo: string;
  riskDisclosures: string[];
  useOfProceeds: string;
  minimumInvestmentStyle: string;
  leadUnderwriter: string;
}

const PROSPECTUS_REGISTRY: Record<string, ProspectusDetails> = {
  "dangote-ref": {
    issuerInfo: "Dangote Oil Refining Company represents Africa's largest single-train crude oil refinery located in the Lekki Free Zone, Lagos, with a massive capacity of 650,000 barrels per day (bpd). It forms the industrial cornerstone of Nigeria's domestic fuel security and international export dominance.",
    riskDisclosures: [
      "Securing consistent crude oil feedstock supplies from local and foreign partners under OPEC quotas.",
      "Extreme foreign exchange (FX) volatility influencing outstanding dollar-denominated equipment and production debts.",
      "Operational risks associated with commissioning and scaling massive, high-pressure downstream chemical units.",
      "Compliance pressure relating to evolving environmental, social, and governance (ESG) guidelines across West Africa."
    ],
    useOfProceeds: "Primarily reserved to refinance existing high-interest bank syndicate short-term debt, bolster operational working capital for massive crude acquisition pipelines, and support retail infrastructure scaling.",
    minimumInvestmentStyle: "₦50,000 minimum allocation unit (100 shares at initial prospective price).",
    leadUnderwriter: "Vetiva Capital Management Limited & Chapel Hill Denham Advisers."
  },
  "cbn-recap": {
    issuerInfo: "Aggregated financial banking capitalization offers provisioned following the CBN's 2024–2026 banking consolidation recapitalization mandate. Leads tier-1 and tier-2 institutions to raise private equity to match the minimum capital thresholds.",
    riskDisclosures: [
      "Fierce capital dilution risk as major commercial institutions issue millions of new common shares simultaneously.",
      "Macro-monetary guidelines including sky-high Central Bank MPR rates limiting immediate credit yield margins.",
      "Integration and systemic operational risks for mid-tier banks undergoing forced acquisitions or defensive merges."
    ],
    useOfProceeds: "100% focused on optimizing native capital adequacy tiers, acquiring robust cloud-banking cybersecurity arrays, and amplifying localized credit loan facilities to stimulate agricultural and manufacturing exports.",
    minimumInvestmentStyle: "₦25,000 minimum standard investment package across participating broker portals.",
    leadUnderwriter: "Stanbic IBTC Capital Limited & FCMB Capital Markets."
  },
  "aradel-follow": {
    issuerInfo: "Aradel Holdings Plc is Nigeria's veteran integrated independent energy conglomerate, operating exploration, gas commercialization, and petroleum refinery initiatives through key concessions in the Niger Delta.",
    riskDisclosures: [
      "Fluctuations in global crude pricing benchmarks (Brent/Bonny Light) affecting international margins.",
      "Pipeline surveillance integrity and community-relations maintenance in concession communities.",
      "Rapid legislative changes relating to the historic Petroleum Industry Act (PIA) fiscal allowances."
    ],
    useOfProceeds: "Financing field development across Ogbele marginal field wells, expanding clean gas gathering modules, and accelerating shallow offshore oil acreage evaluation parameters.",
    minimumInvestmentStyle: "₦100,000 standard block investment due to premium share price valuation.",
    leadUnderwriter: "CardinalStone Partners Limited & RMB Nigeria."
  }
};

interface IpoProspectusModalProps {
  ipoId: string;
  ipoName: string;
  isOpen: boolean;
  onClose: () => void;
}

export const IpoProspectusModal: React.FC<IpoProspectusModalProps> = ({
  ipoId,
  ipoName,
  isOpen,
  onClose
}) => {
  // Lock body scroll when slide-over is active
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  const details = PROSPECTUS_REGISTRY[ipoId] || {
    issuerInfo: `${ipoName} is a premiere registered enterprise raising equity to optimize business scale, leverage physical distributions, and deliver maximum shareholder ROIs across the Nigerian Stock Exchange.`,
    riskDisclosures: [
      "General market macroeconomic contractions impacting enterprise scale and corporate consumer spending.",
      "Fluctuations in interest rate structures and liquidity indicators.",
      "Operational supply chain delays across global physical trade networks."
    ],
    useOfProceeds: "Scaling distribution avenues, developing next-generation product modules, and clearing short-term commercial debts.",
    minimumInvestmentStyle: "₦10,000 standard entry unit.",
    leadUnderwriter: "Consolidated Securities Nigeria Joint Syndicate."
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop screen mask */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.65 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-[#06080c] backdrop-blur-sm cursor-pointer"
          />

          {/* Slide-over Content Drawer */}
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 220 }}
            className="fixed inset-y-0 right-0 z-50 w-full sm:max-w-lg bg-[#0d0e12] border-l border-slate-800 shadow-[[-10px_0_40px_rgba(0,0,0,0.8)]] flex flex-col overflow-hidden text-slate-200"
          >
            {/* Header section (Geometric with custom line highlight) */}
            <div className="p-6 border-b border-slate-850/90 relative bg-[#090a0d]">
              <div className="absolute top-0 left-0 right-0 h-[2.5px] bg-[linear-gradient(90deg,#10b981,#3b82f6)]" />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-emerald-400" />
                  <span className="text-xs font-mono font-bold tracking-widest text-[#10b981] uppercase">
                    IPO PROSPECTUS SUMMARY
                  </span>
                </div>
                <button
                  onClick={onClose}
                  className="p-1.5 rounded-md hover:bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition-all cursor-pointer"
                  title="Close panel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <h2 className="text-xl font-bold font-display text-white mt-4 tracking-tight leading-snug">
                {ipoName}
              </h2>
              <div className="text-[10px] font-mono text-slate-500 mt-1 uppercase">
                SEC-DRAFT DOCUMENT // REGULATORY CLASSIFIED SUMMARY
              </div>
            </div>

            {/* Scrollable Container */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-thin scrollbar-thumb-slate-800">
              
              {/* Section 1: Issuer Information */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 pb-1 border-b border-slate-850">
                  <Building2 className="w-4 h-4 text-emerald-400" />
                  Issuer Profile Info
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed font-sans font-normal">
                  {details.issuerInfo}
                </p>
              </div>

              {/* Section 2: Expected Use of Proceeds */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 pb-1 border-b border-slate-850">
                  <Coins className="w-4 h-4 text-emerald-400" />
                  Planned Allocation of Proceeds
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed font-sans font-normal">
                  {details.useOfProceeds}
                </p>
              </div>

              {/* Section 3: Risk Disclosures */}
              <div className="space-y-3">
                <h3 className="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 pb-1 border-b border-slate-850">
                  <AlertTriangle className="w-4 h-4 text-rose-400" />
                  Key Material Risk Disclosures
                </h3>
                <ul className="space-y-2">
                  {details.riskDisclosures.map((risk, index) => (
                    <li key={index} className="flex gap-2.5 text-xs text-slate-300 leading-relaxed">
                      <span className="text-rose-400 font-mono text-[10px] select-none shrink-0 mt-0.5 font-bold">
                        [0{index + 1}]
                      </span>
                      <span>{risk}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Section 4: Lead Underwriters & Minimum limits */}
              <div className="grid grid-cols-2 gap-4 pt-3">
                <div className="p-3 bg-slate-950/60 rounded border border-slate-850">
                  <span className="block text-[8px] font-mono text-slate-500 uppercase tracking-wider mb-1">
                    Minimum Entry Package
                  </span>
                  <span className="text-[11px] font-sans text-slate-200 font-bold leading-dense">
                    {details.minimumInvestmentStyle}
                  </span>
                </div>
                <div className="p-3 bg-slate-950/60 rounded border border-slate-850">
                  <span className="block text-[8px] font-mono text-slate-500 uppercase tracking-wider mb-1">
                    Issuing House Syndicate
                  </span>
                  <span className="text-[11px] font-sans text-slate-200 font-bold leading-dense">
                    {details.leadUnderwriter}
                  </span>
                </div>
              </div>

              {/* Verification Stamp banner */}
              <div className="p-4 bg-emerald-950/15 border border-emerald-900/35 rounded-lg flex items-start gap-3">
                <CheckCircle2 className="w-4.5 h-4.5 text-[#10b981] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-xs font-bold text-emerald-400 font-mono uppercase tracking-wider">
                    SEC Validated Draft
                  </p>
                  <p className="text-[10px] text-emerald-500/80 leading-normal">
                    This offering complies fully with Section 85 of the Investment and Securities Act (ISA). All regulatory files are indexed under active CSCS certificates globally.
                  </p>
                </div>
              </div>

            </div>

            {/* Footer buttons */}
            <div className="p-6 bg-[#090a0d] border-t border-slate-850 flex gap-3 text-right">
              <button
                onClick={onClose}
                className="flex-1 py-2 bg-slate-900 hover:bg-slate-850 text-slate-300 text-xs font-mono rounded border border-slate-800 transition-all font-bold uppercase cursor-pointer"
              >
                Close Summary
              </button>
            </div>
            
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
