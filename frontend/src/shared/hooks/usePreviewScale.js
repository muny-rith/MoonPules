import { useEffect, useState } from 'react';

export const usePreviewScale = (isOpen, wrapperRef, baseWidth = 840) => {
  const [previewScale, setPreviewScale] = useState(1);

  useEffect(() => {
    if (!isOpen) return;

    const el = wrapperRef?.current;
    if (!el) return;

    const updateScale = () => {
      const availableWidth = el.clientWidth - 16;
      if (availableWidth > 0 && availableWidth < baseWidth) {
        const s = Number((availableWidth / baseWidth).toFixed(3));
        setPreviewScale(Math.max(0.25, Math.min(1, s)));
      } else {
        setPreviewScale(1);
      }
    };

    updateScale();
    const animId = requestAnimationFrame(updateScale);

    let ro;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(updateScale);
      ro.observe(el);
    }

    const handleResize = () => updateScale();
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animId);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', handleResize);
    };
  }, [isOpen, wrapperRef, baseWidth]);

  return previewScale;
};
