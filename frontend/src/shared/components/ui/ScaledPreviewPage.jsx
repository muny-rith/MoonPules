import React, { useEffect, useRef, useState } from 'react';

export const ScaledPreviewPage = ({ children, scale, baseWidth = 840, aspectRatio = 1.414 }) => {
  const pageRef = useRef(null);
  const [pageHeight, setPageHeight] = useState(0);

  useEffect(() => {
    const el = pageRef.current;
    if (!el) return;

    const updateHeight = () => {
      if (el) {
        setPageHeight(el.offsetHeight);
      }
    };

    updateHeight();

    let ro;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(updateHeight);
      ro.observe(el);
    }

    const imgs = el.querySelectorAll('img');
    imgs.forEach((img) => {
      if (!img.complete) {
        img.addEventListener('load', updateHeight, { once: true });
      }
    });

    return () => {
      if (ro) ro.disconnect();
    };
  }, [children, scale]);

  if (scale >= 0.99) {
    return children;
  }

  const estimatedHeight = pageHeight > 0 ? pageHeight : Math.round(baseWidth * aspectRatio);
  const scaledHeight = Math.round(estimatedHeight * scale);
  const scaledWidth = Math.round(baseWidth * scale);

  return (
    <div
      style={{
        width: `${scaledWidth}px`,
        height: `${scaledHeight}px`,
        position: 'relative',
        overflow: 'hidden',
        flexShrink: 0,
        alignSelf: 'center',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)',
        borderRadius: '4px',
        backgroundColor: '#ffffff',
      }}
    >
      <div
        ref={pageRef}
        style={{
          width: `${baseWidth}px`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          boxSizing: 'border-box',
        }}
      >
        {children}
      </div>
    </div>
  );
};
