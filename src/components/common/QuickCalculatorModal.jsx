import { Calculator, Check, Copy, Delete, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const getCalculatedPosition = (modalRef, anchorRef) => {
  if (typeof window === "undefined") {
    return { x: 100, y: 100 };
  }

  const calcWidth = 264;
  const calcHeight = 440;
  const margin = 12;
  const windowWidth = window.innerWidth;
  const windowHeight = window.innerHeight;

  // 1. Identify popup modal element
  let modalEl = modalRef?.current;
  if (!modalEl && anchorRef?.current) {
    modalEl = anchorRef.current.closest(".fixed.inset-0 .bg-white, [role='dialog'], .max-w-2xl, .max-w-xl, .max-w-3xl, .max-w-4xl");
  }
  if (!modalEl) {
    modalEl = document.querySelector(".fixed.inset-0 .max-w-2xl, .fixed.inset-0 .rounded-2xl, .fixed.inset-0 .rounded-xl");
  }

  if (modalEl) {
    const mRect = modalEl.getBoundingClientRect();

    // Position immediately to the right side of the popup
    let targetX = mRect.right + margin;

    // If it doesn't fit on the right side of viewport, check left side of popup
    if (targetX + calcWidth > windowWidth - margin) {
      const leftSideX = mRect.left - margin - calcWidth;
      if (leftSideX >= margin) {
        targetX = leftSideX;
      } else {
        // Fallback: clamp within viewport
        targetX = Math.max(margin, windowWidth - calcWidth - margin);
      }
    }

    // Align vertically with the modal top
    let targetY = mRect.top;
    targetY = Math.max(margin, Math.min(windowHeight - calcHeight - margin, targetY));

    return { x: Math.round(targetX), y: Math.round(targetY) };
  }

  // 2. If anchor button is provided without a modal (e.g., full page view)
  if (anchorRef?.current) {
    const rect = anchorRef.current.getBoundingClientRect();
    let targetX = rect.right - calcWidth;
    if (targetX < margin) targetX = Math.max(margin, rect.left);
    targetX = Math.max(margin, Math.min(windowWidth - calcWidth - margin, targetX));

    let targetY = rect.bottom + 8;
    if (targetY + calcHeight > windowHeight) {
      targetY = Math.max(margin, rect.top - calcHeight - 8);
    }
    return { x: Math.round(targetX), y: Math.round(targetY) };
  }

  // 3. Fallback: top right of screen
  return {
    x: Math.max(margin, windowWidth - calcWidth - 24),
    y: 60,
  };
};

export default function QuickCalculatorModal({ isOpen = true, onClose, onApply, anchorRef, modalRef }) {
  const [calcInput, setCalcInput] = useState("");
  const [calcResult, setCalcResult] = useState("");
  const [copied, setCopied] = useState(false);

  // Position state initialized synchronously so there is zero flash or flight from the corner
  const [position, setPosition] = useState(() => getCalculatedPosition(modalRef, anchorRef));
  const isDragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const hasUserDragged = useRef(false);

  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  if (!prevIsOpen && isOpen) {
    setPrevIsOpen(true);
    setCopied(false);
  } else if (prevIsOpen && !isOpen) {
    setPrevIsOpen(false);
  }

  // Synchronously compute position right before browser paint on open
  useLayoutEffect(() => {
    if (isOpen) {
      hasUserDragged.current = false;
      const rId = requestAnimationFrame(() => {
        setPosition(getCalculatedPosition(modalRef, anchorRef));
      });
      return () => cancelAnimationFrame(rId);
    }
  }, [isOpen, modalRef, anchorRef]);

  // Keep aligned if window is resized (unless user has dragged it manually)
  useEffect(() => {
    if (!isOpen) return;
    const handleResize = () => {
      if (!isDragging.current && !hasUserDragged.current) {
        setPosition(getCalculatedPosition(modalRef, anchorRef));
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [isOpen, modalRef, anchorRef]);

  // Safe arithmetic evaluator
  const evaluateExpression = (expr) => {
    try {
      if (!expr || !expr.trim()) return "";
      // Sanitize input
      let sanitized = expr.replace(/[^0-9+\-*/.()%]/g, "");
      if (!sanitized) return "";

      // Replace percentage patterns: e.g. "1000 * 18%" -> "1000 * 0.18"
      // or "100 + 10%" -> "100 + (100 * 0.1)" or "10%" -> "(10/100)"
      sanitized = sanitized.replace(/(\d+(\.\d+)?)%/g, "($1/100)");

      // Safe evaluation using Function
      // eslint-disable-next-line no-eval
      const result = Function(`'use strict'; return (${sanitized})`)();
      if (result === undefined || isNaN(result)) return "Error";
      if (!isFinite(result)) return "Error";

      // Round to 4 decimal places if floating
      const rounded = Number.isInteger(result) ? result : parseFloat(result.toFixed(4));
      return String(rounded);
    } catch {
      return "Error";
    }
  };

  const handleButtonClick = (val) => {
    if (val === "C") {
      setCalcInput("");
      setCalcResult("");
    } else if (val === "BACK") {
      setCalcInput((prev) => prev.slice(0, -1));
    } else if (val === "=") {
      const res = evaluateExpression(calcInput);
      setCalcResult(res);
      if (res && res !== "Error") {
        setCalcInput(res);
      }
    } else {
      setCalcInput((prev) => prev + val);
    }
  };

  const handleCopy = () => {
    const textToCopy = calcResult || calcInput;
    if (!textToCopy || textToCopy === "Error") return;
    navigator.clipboard?.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  // Keyboard support when calculator is open
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      // Don't intercept if user is typing in another input unless it's calculator
      if (e.target && e.target.tagName === "INPUT" && !e.target.classList.contains("calc-keypad-listener")) {
        // Still allow Escape to close calculator
        if (e.key === "Escape") {
          onClose();
        }
        return;
      }

      const key = e.key;
      if (key >= "0" && key <= "9") {
        setCalcInput((prev) => prev + key);
      } else if (["+", "-", "*", "/", "%", "(", ")", "."].includes(key)) {
        setCalcInput((prev) => prev + key);
      } else if (key === "Enter" || key === "=") {
        e.preventDefault();
        handleButtonClick("=");
      } else if (key === "Backspace") {
        setCalcInput((prev) => prev.slice(0, -1));
      } else if (key === "Escape") {
        onClose();
      } else if (key.toLowerCase() === "c") {
        setCalcInput("");
        setCalcResult("");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, calcInput]);

  // Apply handler
  const handleApply = () => {
    if (!onApply) return;
    let val = calcResult;
    if (!val && calcInput) {
      val = evaluateExpression(calcInput);
    }
    if (val && val !== "Error") {
      onApply(val);
    }
  };

  // Drag handlers
  const handleMouseDown = (e) => {
    if (e.target.closest("button")) return;
    isDragging.current = true;
    hasUserDragged.current = true;
    const currentX = position.x ?? (window.innerWidth - 300);
    const currentY = position.y ?? 60;
    dragStart.current = {
      x: e.clientX - currentX,
      y: e.clientY - currentY,
    };

    const handleMouseMove = (moveEvent) => {
      if (!isDragging.current) return;
      const newX = Math.max(10, Math.min(window.innerWidth - 270, moveEvent.clientX - dragStart.current.x));
      const newY = Math.max(10, Math.min(window.innerHeight - 380, moveEvent.clientY - dragStart.current.y));
      setPosition({ x: newX, y: newY });
    };

    const handleMouseUp = () => {
      isDragging.current = false;
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  if (!isOpen) return null;

  const style = {
    left: `${position.x}px`,
    top: `${position.y}px`,
  };

  return createPortal(
    <div
      style={style}
      className="fixed z-[99999] w-64 bg-white border border-slate-300 rounded-xl shadow-2xl overflow-hidden font-sans select-none animate-in fade-in duration-75"
    >
      {/* Header (Draggable) */}
      <div
        onMouseDown={handleMouseDown}
        className="bg-slate-800 text-white px-3 py-2 flex items-center justify-between cursor-move"
      >
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded-md bg-blue-500/30 flex items-center justify-center text-blue-300">
            <Calculator className="w-3.5 h-3.5" />
          </div>
          <span className="font-bold text-xs tracking-wide">Calculator</span>
        </div>
        <div className="flex items-center gap-1">
          {onApply && (
            <button
              type="button"
              onClick={handleApply}
              title="Apply value to form"
              className="px-2 py-0.5 text-[10px] font-bold bg-[#753c8d] hover:bg-[#632d78] text-white rounded transition cursor-pointer flex items-center gap-1 shadow-xs"
            >
              <Check className="w-3 h-3 stroke-[2.5]" />
              <span>Apply</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            title={copied ? "Copied!" : "Copy Result"}
            className="p-1 hover:bg-slate-700 rounded text-slate-300 hover:text-white transition cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close"
            className="p-1 hover:bg-rose-600/80 rounded text-slate-300 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Screen Display */}
      <div className="bg-slate-900 text-white p-3 text-right font-mono border-b border-slate-700">
        <div className="text-[11px] text-slate-400 h-4 truncate">
          {calcInput || "0"}
        </div>
        <div className="text-xl font-bold tracking-wider text-emerald-400 truncate mt-0.5">
          {calcResult || "0"}
        </div>
      </div>

      {/* Buttons Grid */}
      <div className="p-2.5 bg-slate-50 space-y-1.5">
        {/* Row 1: Clear, Backspace, %, / */}
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={() => handleButtonClick("C")}
            className="py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs transition cursor-pointer border border-rose-200"
          >
            C
          </button>
          <button
            type="button"
            onClick={() => handleButtonClick("BACK")}
            className="py-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs transition cursor-pointer flex items-center justify-center border border-slate-300"
          >
            <Delete className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleButtonClick("%")}
            className="py-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs transition cursor-pointer border border-slate-300"
          >
            %
          </button>
          <button
            type="button"
            onClick={() => handleButtonClick("/")}
            className="py-2 rounded-lg bg-blue-100 hover:bg-blue-200 text-blue-800 font-bold text-xs transition cursor-pointer border border-blue-200"
          >
            /
          </button>
        </div>

        {/* Row 2: 7, 8, 9, * */}
        <div className="grid grid-cols-4 gap-1.5">
          {["7", "8", "9"].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => handleButtonClick(n)}
              className="py-2 rounded-lg bg-white hover:bg-slate-100 text-slate-800 font-semibold text-xs transition cursor-pointer border border-slate-200 shadow-2xs"
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleButtonClick("*")}
            className="py-2 rounded-lg bg-blue-100 hover:bg-blue-200 text-blue-800 font-bold text-xs transition cursor-pointer border border-blue-200"
          >
            *
          </button>
        </div>

        {/* Row 3: 4, 5, 6, - */}
        <div className="grid grid-cols-4 gap-1.5">
          {["4", "5", "6"].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => handleButtonClick(n)}
              className="py-2 rounded-lg bg-white hover:bg-slate-100 text-slate-800 font-semibold text-xs transition cursor-pointer border border-slate-200 shadow-2xs"
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleButtonClick("-")}
            className="py-2 rounded-lg bg-blue-100 hover:bg-blue-200 text-blue-800 font-bold text-xs transition cursor-pointer border border-blue-200"
          >
            -
          </button>
        </div>

        {/* Row 4: 1, 2, 3, + */}
        <div className="grid grid-cols-4 gap-1.5">
          {["1", "2", "3"].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => handleButtonClick(n)}
              className="py-2 rounded-lg bg-white hover:bg-slate-100 text-slate-800 font-semibold text-xs transition cursor-pointer border border-slate-200 shadow-2xs"
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleButtonClick("+")}
            className="py-2 rounded-lg bg-blue-100 hover:bg-blue-200 text-blue-800 font-bold text-xs transition cursor-pointer border border-blue-200"
          >
            +
          </button>
        </div>

        {/* Row 5: 0, ., ( ), = */}
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={() => handleButtonClick("0")}
            className="py-2 rounded-lg bg-white hover:bg-slate-100 text-slate-800 font-semibold text-xs transition cursor-pointer border border-slate-200 shadow-2xs"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => handleButtonClick(".")}
            className="py-2 rounded-lg bg-white hover:bg-slate-100 text-slate-800 font-bold text-xs transition cursor-pointer border border-slate-200 shadow-2xs"
          >
            .
          </button>
          <button
            type="button"
            onClick={() => {
              // Toggle parentheses or insert
              const openCount = (calcInput.match(/\(/g) || []).length;
              const closeCount = (calcInput.match(/\)/g) || []).length;
              if (openCount > closeCount) {
                handleButtonClick(")");
              } else {
                handleButtonClick("(");
              }
            }}
            className="py-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs transition cursor-pointer border border-slate-300"
          >
            ()
          </button>
          <button
            type="button"
            onClick={() => handleButtonClick("=")}
            className="py-2 rounded-lg bg-[#1976d2] hover:bg-[#1565c0] text-white font-bold text-xs transition cursor-pointer shadow-md"
          >
            =
          </button>
        </div>

        {/* Optional Apply to Form Button */}
        {onApply && (
          <button
            type="button"
            onClick={handleApply}
            className="w-full mt-2 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-lg transition cursor-pointer shadow-sm flex items-center justify-center gap-1.5 active:scale-[0.98]"
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Apply Value to Field</span>
          </button>
        )}
      </div>
    </div>,
    document.body
  );
}
