/**
 * Animated equaliser-style bar loader. The `animate-barLoader` utility and its keyframes live in src/index.css
 * (@theme), and the animation is paused for users who prefer reduced motion.
 *
 * @param {object} props
 * @param {number} [props.bars=8]        Number of bars.
 * @param {number} [props.barWidth=10]   Width of each bar (px).
 * @param {number} [props.barHeight=70]  Height of each bar (px).
 * @param {string} [props.color]         Tailwind background class(es) for the bars, e.g. "bg-theme-purple".
 * @param {number} [props.speed=1.2]     Animation duration per cycle (seconds).
 * @param {string} [props.label]         Accessible label; when set the loader is announced as a status.
 * @param {string} [props.className]
 */
export default function BarLoader({
  bars = 8,
  barWidth = 10,
  barHeight = 70,
  color = 'bg-[#7CF562]',
  speed = 1.2,
  label,
  className = '',
}) {
  const a11y = label ? { role: 'status', 'aria-label': label } : { 'aria-hidden': true };

  return (
    <div {...a11y} className={`relative flex justify-center items-end gap-1 ${className}`}>
      {Array.from({ length: bars }, (_, i) => (
        <div
          key={i}
          className={`${color} rounded-t-xl origin-bottom animate-barLoader`}
          style={{
            width: `${barWidth}px`,
            height: `${barHeight}px`,
            animationDelay: `${(i + 1) * 0.1}s`,
            animationDuration: `${speed}s`,
          }}
        />
      ))}
    </div>
  );
}
