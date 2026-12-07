/**
 * Page frame of one report. It is a named container ("report") so every report component adapts to the width it
 * actually has (the app sidebar and the report navigation both take space), not to the viewport. Breakpoints used
 * across the reports module:
 *   @md/report  (28rem)  two-column summary cards, icon in header
 *   @3xl/report (48rem)  desktop table instead of cards, filters always open, header in one row
 *   @[52rem]/report      four summary cards and four filter columns per row
 */
export default function ReportPageLayout({ children, fill = false, className = '' }) {
  // fill: the page takes the full height of the workspace so a child can flex-grow into a definite height
  // (used by report bodies that scroll internally).
  return (
    <div className={`@container/report w-full min-w-0 ${fill ? 'h-full' : ''} ${className}`}>
      <div
        className={`mx-auto w-full max-w-[1400px] min-w-0 px-3 py-3 @3xl/report:px-5 @3xl/report:py-5 flex flex-col gap-3 @3xl/report:gap-4 ${fill ? 'h-full' : ''}`}
      >
        {children}
      </div>
    </div>
  );
}
