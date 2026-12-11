import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { scopeCss } from './documentLayout';
import { layoutCopies, layoutLoaded, quickPages } from './documentService';
import { MM_TO_PX } from './pageSetup';

/**
 * The pages of a document on screen: the same pages Print and PDF use, scaled to fit.
 *
 * `record` must be loaded (with its lines). Either `draft` (unsaved settings of the designer) or `layout` (pages made
 * by the caller, e.g. a report) may be given.
 */
export default function DocumentPages({ record, type = 'sale', printer, draft = null, config = null, thermal = null, layout: given = null, scale = null, revision = 0, showCopies = false, onLayout }) {
  const scope = `tzp${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const hostRef = useRef(null);
  const [width, setWidth] = useState(0);
  const [paged, setPaged] = useState(null);

  const first = useMemo(() => {
    if (given) return { layout: given };
    try {
      return quickPages(record, type, { printer, draft, config, thermal, showCopies });
    } catch (err) {
      return { error: err };
    }
    // `revision` changes when saved settings change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record, type, printer, draft, config, thermal, given, revision, showCopies]);

  useEffect(() => {
    if (given || first.error) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      const job = showCopies
        ? layoutCopies(record, type, { printer, draft, config, thermal })
        : layoutLoaded(record, type, { printer, draft, config, thermal });
      job
        .then((res) => {
          if (!cancelled) setPaged({ source: first, layout: res.layout });
        })
        .catch(() => null); // the unpaginated page stays on screen
    }, draft || thermal ? 150 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [first, given, record, type, printer, draft, config, thermal, showCopies]);

  const layout = paged?.source === first ? paged.layout : first.layout;

  useEffect(() => {
    if (layout && onLayout) onLayout(layout);
  }, [layout, onLayout]);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const measure = () => setWidth(host.clientWidth || 0);
    measure();
    if (typeof ResizeObserver !== 'function') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  if (first.error) return <p role="alert" className="text-sm text-rose-700 p-4">{first.error.message}</p>;

  const pageWidth = layout.width * MM_TO_PX;
  const pageHeight = layout.height * MM_TO_PX;
  const factor = scale || (width > 0 ? Math.min(1, width / pageWidth) : 1);
  return (
    <div ref={hostRef} className="w-full" data-testid="document-pages" data-page-count={layout.quick ? '' : layout.pages.length}>
      <style>{(layout.parts || [layout]).map((p, i) => scopeCss(p.css, `.${scope} .tzd-doc-${i}`)).join('\n')}</style>
      <div className={scope} style={{ width: pageWidth * factor, margin: '0 auto' }}>
        {layout.pages.map((html, i) => (
          <div key={i} className="shadow-md border border-slate-300 bg-white overflow-hidden mb-4" style={{ width: pageWidth * factor, height: layout.quick || layout.thermal ? undefined : pageHeight * factor }}>
            <div className="tzd-doc-0" style={{ width: pageWidth, transform: factor === 1 ? undefined : `scale(${factor})`, transformOrigin: '0 0' }}>
              {/* Every text inside these pages was escaped when they were drawn (documentHtml.js). */}
              <div className="tzd"><div className="pg" style={layout.quick ? { height: 'auto', minHeight: layout.thermal ? 0 : pageHeight } : undefined} dangerouslySetInnerHTML={{ __html: html }} /></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

