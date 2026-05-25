import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Clock, Check, Bell, BellOff } from "lucide-react";

interface TimeRemaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
}

interface IpoCountdownProps {
  ipoId: string;
  ipoName: string;
  isAlertActive: boolean;
  onToggleAlert: () => void;
}

// Map the IPO target dates securely
const TARGET_DATES: Record<string, string> = {
  "dangote-ref": "2026-11-15T09:00:00Z", // Dangote Refinery Listing Countdown
  "cbn-recap": "2026-08-31T17:00:00Z",   // CBN Banking Recap deadline/offers
  "aradel-follow": "2026-07-10T15:00:00Z" // Upcoming follow-on allocation window
};

export const IpoCountdown: React.FC<IpoCountdownProps> = ({
  ipoId,
  ipoName,
  isAlertActive,
  onToggleAlert
}) => {
  const targetDateStr = TARGET_DATES[ipoId] || "2026-12-31T23:59:59Z";
  
  const calculateTimeRemaining = (): TimeRemaining => {
    const difference = +new Date(targetDateStr) - +new Date();
    
    if (difference <= 0) {
      return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
    }

    return {
      days: Math.floor(difference / (1000 * 60 * 60 * 24)),
      hours: Math.floor((difference / (1000 * 60 * 60)) % 24),
      minutes: Math.floor((difference / 1000 / 60) % 60),
      seconds: Math.floor((difference / 1000) % 60),
      expired: false
    };
  };

  const [timeRemaining, setTimeRemaining] = useState<TimeRemaining>(calculateTimeRemaining());
  const [showToast, setShowToast] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeRemaining(calculateTimeRemaining());
    }, 1000);

    return () => clearInterval(timer);
  }, [targetDateStr]);

  const handleNotifyClick = () => {
    onToggleAlert();
    // Only show toast if we are activating the alert
    if (!isAlertActive) {
      setShowToast(true);
      const t = setTimeout(() => setShowToast(false), 4000);
      return () => clearTimeout(t);
    }
  };

  if (timeRemaining.expired) {
    return (
      <div className="bg-slate-950/50 rounded border border-slate-800 p-3 flex items-center gap-2.5">
        <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
        <span className="text-[10px] font-mono font-bold text-emerald-400 uppercase tracking-widest">
          Subscription Window Active or Complete
        </span>
      </div>
    );
  }

  // Formatting digits to have safety leading zeroes
  const formatDigit = (num: number) => num.toString().padStart(2, "0");

  return (
    <div className="space-y-3.5 bg-slate-950/60 rounded border border-slate-850 p-4 relative overflow-hidden geom-panel">
      {/* Tiny subtle line background styling for geometric flavor */}
      <div className="absolute top-0 left-0 w-1.5 h-full bg-emerald-500/20" />
      
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Clock className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
            SEC Official Subscription Countdown
          </span>
        </div>
        <span className="text-[9px] font-mono text-slate-500 uppercase">
          UTC Standard
        </span>
      </div>

      {/* Ticking Digital Layout */}
      <div className="grid grid-cols-4 gap-2 text-center">
        <div className="bg-slate-900/40 border border-slate-850 rounded p-1.5 font-mono">
          <div className="text-lg font-bold text-white tracking-tight">
            {formatDigit(timeRemaining.days)}
          </div>
          <div className="text-[8px] uppercase text-slate-500 tracking-widest">Days</div>
        </div>
        <div className="bg-slate-900/40 border border-slate-850 rounded p-1.5 font-mono">
          <div className="text-lg font-bold text-white tracking-tight">
            {formatDigit(timeRemaining.hours)}
          </div>
          <div className="text-[8px] uppercase text-slate-500 tracking-widest">Hours</div>
        </div>
        <div className="bg-slate-900/40 border border-slate-850 rounded p-1.5 font-mono">
          <div className="text-lg font-bold text-white tracking-tight">
            {formatDigit(timeRemaining.minutes)}
          </div>
          <div className="text-[8px] uppercase text-slate-500 tracking-widest">Mins</div>
        </div>
        <div className="bg-slate-900/40 border border-slate-850 rounded p-1.5 font-mono">
          <div className="text-lg font-bold text-emerald-400 tracking-tight transition-all">
            {formatDigit(timeRemaining.seconds)}
          </div>
          <div className="text-[8px] uppercase text-slate-500 tracking-widest">Secs</div>
        </div>
      </div>

      {/* Notify triggering control inline */}
      <div className="pt-2 flex items-center justify-between gap-3 text-left">
        <span className="text-[9px] text-slate-400 max-w-[150px] leading-tight">
          Configure an automated trigger notification alert for live allocation.
        </span>
        
        <button
          onClick={handleNotifyClick}
          className={`px-3 py-1.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer border shrink-0 ${
            isAlertActive
              ? "bg-slate-900 text-slate-300 border-emerald-500/40 hover:bg-slate-850"
              : "bg-emerald-500 text-black border-emerald-500 hover:bg-emerald-400"
          }`}
        >
          {isAlertActive ? (
            <>
              <BellOff className="w-3 w-3" />
              <span>Cancel Alert</span>
            </>
          ) : (
            <>
              <Bell className="w-3 w-3" />
              <span>Get Notified</span>
            </>
          )}
        </button>
      </div>

      {/* Dynamic Animated Notification Toast confirmation */}
      <AnimatePresence>
        {showToast && (
          <motion.div
            initial={{ opacity: 0, y: 10, height: 0 }}
            animate={{ opacity: 1, y: 0, height: "auto" }}
            exit={{ opacity: 0, y: -8, height: 0 }}
            transition={{ type: "spring", stiffness: 400, damping: 25 }}
            className="overflow-hidden"
          >
            <div className="p-2.5 bg-emerald-950/60 border border-emerald-800/60 text-[10px] text-emerald-400 rounded flex items-start gap-2 leading-relaxed">
              <Check className="w-3.5 h-3.5 shrink-0 text-emerald-400 mt-0.5" />
              <div>
                <span className="font-bold uppercase tracking-wider font-mono mr-1">Notification Setup Alert:</span>
                Successfully scheduled! Instant Nigerian regulatory push metrics configured for **{ipoName}**. We will ping your active CSCS pipeline profiles.
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
