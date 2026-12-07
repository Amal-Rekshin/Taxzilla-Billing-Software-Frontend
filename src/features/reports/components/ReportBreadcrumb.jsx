import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

/** Reports › Category › Report. Items: [{ label, to? }]; the last item is the current page. */
export default function ReportBreadcrumb({ items = [] }) {
  if (!items.length) return null;
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
        {items.map((item, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${item.label}-${i}`} className="flex items-center gap-1 min-w-0">
              {i > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" aria-hidden="true" />}
              {item.to && !last ? (
                <Link
                  to={item.to}
                  className="truncate rounded hover:text-theme-purple focus:outline-none focus-visible:ring-2 focus-visible:ring-theme-purple/40"
                >
                  {item.label}
                </Link>
              ) : (
                <span className={`truncate ${last ? 'font-medium text-slate-700' : ''}`} aria-current={last ? 'page' : undefined}>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
