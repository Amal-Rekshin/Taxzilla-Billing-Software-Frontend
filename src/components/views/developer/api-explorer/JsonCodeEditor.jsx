import { json } from '@codemirror/lang-json';
import CodeMirror from '@uiw/react-codemirror';
import { AlertCircle, CheckCircle2, FileCode, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';

/**
 * High-performance JSON editor using CodeMirror 6.
 * Features: syntax highlighting, auto-formatting, line/column syntax validation,
 * sample loading, and clean slate operations.
 */
export default function JsonCodeEditor({
  value = '',
  onChange,
  onLoadSample,
  sampleAvailable = false,
  readOnly = false,
  height = '240px',
  isDark = true,
}) {
  const [validationError, setValidationError] = useState(null);
  const [formatSuccess, setFormatSuccess] = useState(false);

  const handleFormat = () => {
    setValidationError(null);
    setFormatSuccess(false);
    if (!value || !value.trim()) return;

    try {
      const parsed = JSON.parse(value);
      const formatted = JSON.stringify(parsed, null, 2);
      onChange?.(formatted);
      setFormatSuccess(true);
      setTimeout(() => setFormatSuccess(false), 2000);
    } catch (err) {
      parseJsonError(err.message, value);
    }
  };

  const handleValidate = () => {
    setValidationError(null);
    setFormatSuccess(false);
    if (!value || !value.trim()) {
      setValidationError('JSON body is empty');
      return;
    }

    try {
      JSON.parse(value);
      setFormatSuccess(true);
      setTimeout(() => setFormatSuccess(false), 2000);
    } catch (err) {
      parseJsonError(err.message, value);
    }
  };

  const parseJsonError = (errMsg, text) => {
    // Extract position from typical browser error "at position 42 (line 3 column 5)"
    let line = 1;
    let col = 1;
    const posMatch = errMsg.match(/position (\d+)/i);
    if (posMatch) {
      const pos = parseInt(posMatch[1], 10);
      const lines = text.slice(0, pos).split('\n');
      line = lines.length;
      col = lines[lines.length - 1].length + 1;
    } else {
      const lineColMatch = errMsg.match(/line (\d+) column (\d+)/i);
      if (lineColMatch) {
        line = parseInt(lineColMatch[1], 10);
        col = parseInt(lineColMatch[2], 10);
      }
    }
    setValidationError(`Invalid JSON at Line ${line}, Col ${col}: ${errMsg}`);
  };

  const handleClear = () => {
    setValidationError(null);
    onChange?.('');
  };

  return (
    <div className={`flex flex-col border rounded-xl overflow-hidden ${
      isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-white'
    }`}>
      {/* Editor Toolbar */}
      {!readOnly && (
        <div className={`flex items-center justify-between px-3 py-2 border-b text-xs ${
          isDark ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
        }`}>
          <div className="flex items-center gap-2">
            <span className={`font-mono text-[11px] font-bold flex items-center gap-1.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              <FileCode className="w-3.5 h-3.5 text-emerald-500" /> JSON Body
            </span>
            {formatSuccess && (
              <span className="flex items-center gap-1 text-[11px] text-emerald-500 font-semibold animate-in fade-in">
                <CheckCircle2 className="w-3 h-3" /> Valid JSON
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {sampleAvailable && (
              <button
                type="button"
                onClick={onLoadSample}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition ${
                  isDark
                    ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white'
                    : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 shadow-xs'
                }`}
                title="Load sample payload from registry"
              >
                <Sparkles className="w-3 h-3 text-amber-500" /> Sample
              </button>
            )}
            <button
              type="button"
              onClick={handleFormat}
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 shadow-xs'
              }`}
              title="Prettify JSON"
            >
              Format
            </button>
            <button
              type="button"
              onClick={handleValidate}
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 shadow-xs'
              }`}
              title="Validate JSON Syntax"
            >
              Validate
            </button>
            <button
              type="button"
              onClick={handleClear}
              className={`p-1 rounded-lg transition ${
                isDark
                  ? 'bg-slate-800 hover:bg-rose-950/60 hover:text-rose-400 text-slate-400'
                  : 'bg-white hover:bg-rose-50 hover:text-rose-600 text-slate-400 border border-slate-200 shadow-xs'
              }`}
              title="Clear Body"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* CodeMirror Surface */}
      <div className="relative font-mono text-xs">
        <CodeMirror
          value={value}
          height={height}
          theme={isDark ? 'dark' : 'light'}
          extensions={[json()]}
          editable={!readOnly}
          onChange={(val) => {
            if (validationError) setValidationError(null);
            onChange?.(val);
          }}
          basicSetup={{
            lineNumbers: true,
            highlightActiveLineGutter: true,
            highlightSpecialChars: true,
            history: true,
            foldGutter: true,
            drawSelection: true,
            dropCursor: true,
            allowMultipleSelections: true,
            indentOnInput: true,
            bracketMatching: true,
            closeBrackets: true,
            autocompletion: true,
            rectangularSelection: true,
            crosshairCursor: true,
            highlightActiveLine: true,
            highlightSelectionMatches: true,
            closeBracketsKeymap: true,
            searchKeymap: true,
            lintKeymap: true,
          }}
        />
      </div>

      {/* Validation Error Banner */}
      {validationError && (
        <div className="flex items-center gap-2 px-3 py-2 bg-rose-950/80 border-t border-rose-800 text-rose-300 text-xs font-mono">
          <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span className="truncate">{validationError}</span>
        </div>
      )}
    </div>
  );
}
