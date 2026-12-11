import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { HelpCircle } from "lucide-react";

export function MetricTooltip({ label, text }) {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, placeBelow: false });
  const buttonRef = useRef(null);
  const tooltipRef = useRef(null);

  const isOpen = hovered || pinned;

  const updatePosition = useCallback(() => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const tooltipWidth = 256;
    const padding = 12;
    const placeBelow = rect.top < 140;
    const rawLeft = rect.left + rect.width / 2 - tooltipWidth / 2;
    const clampedLeft = Math.max(
      padding,
      Math.min(rawLeft, window.innerWidth - tooltipWidth - padding)
    );
    const top = placeBelow ? rect.bottom + 8 : rect.top - 8;
    setCoords({ top, left: clampedLeft, placeBelow });
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    updatePosition();
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!pinned) return undefined;
    const handleOutside = (event) => {
      if (
        buttonRef.current?.contains(event.target) ||
        tooltipRef.current?.contains(event.target)
      ) {
        return;
      }
      setPinned(false);
    };
    const handleKey = (event) => {
      if (event.key === "Escape") {
        setPinned(false);
        setHovered(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [pinned]);

  return (
    <span className="relative inline-flex items-center">
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Explain ${label}`}
        aria-expanded={isOpen}
        onClick={(e) => {
          e.stopPropagation();
          setPinned((prev) => !prev);
        }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={`ml-1.5 inline-flex items-center rounded-full transition focus:outline-none focus:ring-2 focus:ring-blue-500 ${
          isOpen ? "text-blue-700" : "text-slate-400 hover:text-blue-700"
        }`}
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>
      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <span
            ref={tooltipRef}
            role="tooltip"
            style={{
              position: "fixed",
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: "256px",
              transform: coords.placeBelow ? "none" : "translateY(-100%)",
            }}
            className="z-50 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs font-normal normal-case tracking-normal leading-relaxed text-slate-700 shadow-lg"
          >
            {text}
          </span>,
          document.body
        )}
    </span>
  );
}
