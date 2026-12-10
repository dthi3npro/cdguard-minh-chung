import { useEffect, useState } from 'react';

// Follow the visible screen when a mobile keyboard overlays the layout viewport.
export function useChatViewport(enabled: boolean) {
  const [viewport, setViewport] = useState<{ height?: number; top: number; keyboardOpen: boolean }>({ top: 0, keyboardOpen: false });
  useEffect(() => {
    if (!enabled) { setViewport({ top: 0, keyboardOpen: false }); return; }
    const visual = window.visualViewport;
    let baseline = window.innerHeight;
    let width = window.innerWidth;
    let frame = 0;
    const update = () => {
      frame = 0;
      const height = visual?.height || window.innerHeight;
      const focused = document.activeElement instanceof HTMLElement
        && !!document.activeElement.closest('[data-chat="composer"]')
        && document.activeElement.matches('textarea, input');
      if (window.innerWidth !== width) { width = window.innerWidth; baseline = window.innerHeight; }
      if (!focused) baseline = Math.max(baseline, window.innerHeight, height);
      const zoomed = visual && Math.abs(visual.scale - 1) > .05;
      const keyboardOpen = !zoomed && focused && baseline - height > 120;
      const next = { height: zoomed ? undefined : Math.round(height), top: zoomed ? 0 : Math.round(visual?.offsetTop || 0), keyboardOpen: !!keyboardOpen };
      setViewport(previous => previous.height === next.height && previous.top === next.top && previous.keyboardOpen === next.keyboardOpen ? previous : next);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    visual?.addEventListener('resize', schedule);
    visual?.addEventListener('scroll', schedule);
    window.addEventListener('resize', schedule);
    document.addEventListener('focusin', schedule);
    document.addEventListener('focusout', schedule);
    return () => {
      cancelAnimationFrame(frame);
      visual?.removeEventListener('resize', schedule);
      visual?.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      document.removeEventListener('focusin', schedule);
      document.removeEventListener('focusout', schedule);
    };
  }, [enabled]);
  return viewport;
}
