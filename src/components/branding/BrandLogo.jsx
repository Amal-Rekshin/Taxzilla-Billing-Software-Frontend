import { ImageIcon } from 'lucide-react';
import { useCallback, useState } from 'react';

/**
 * A logo in a fixed-size box (so nothing shifts while it loads), scaled with object-fit: contain. With no logo, or
 * when the image fails to load, a neutral blank placeholder takes the same box.
 *
 * Load/failure state is remembered per `src` (not reset in an effect): a cached image can fire `load` before effects
 * run, and resetting afterwards would leave it invisible.
 */
export default function BrandLogo({
  src,
  alt = 'Logo',
  loading = false,
  boxClassName = 'h-10 w-[180px]',
  align = 'left',
  placeholderLabel = 'Logo not configured',
  testId = 'brand-logo',
}) {
  const [loadedSrc, setLoadedSrc] = useState(null);
  const [failedSrc, setFailedSrc] = useState(null);
  const failed = Boolean(src) && failedSrc === src;
  const loaded = Boolean(src) && loadedSrc === src;

  // An image already decoded from the browser cache may be complete before React sees its load event.
  const imgRef = useCallback((img) => {
    if (img && img.complete && img.naturalWidth > 0) {
      setLoadedSrc(img.getAttribute('src'));
    }
  }, []);

  const position = align === 'center' ? 'object-center' : 'object-left';
  const showImage = !loading && Boolean(src) && !failed;

  return (
    <div className={`relative shrink-0 ${boxClassName}`} data-testid={testId} data-state={loading ? 'loading' : showImage ? 'logo' : 'placeholder'}>
      {loading ? null : showImage ? (
        <img
          key={src}
          ref={imgRef}
          src={src}
          alt={alt}
          onLoad={() => setLoadedSrc(src)}
          onError={() => setFailedSrc(src)}
          className={`h-full w-full object-contain ${position} transition-opacity duration-200 ${loaded ? 'opacity-100' : 'opacity-0'}`}
          draggable={false}
        />
      ) : (
        <div
          role="img"
          aria-label={placeholderLabel}
          title={placeholderLabel}
          className="flex h-full w-full items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-slate-300"
        >
          <ImageIcon className="h-1/2 max-h-6 w-auto" strokeWidth={1.5} aria-hidden="true" />
        </div>
      )}
    </div>
  );
}
