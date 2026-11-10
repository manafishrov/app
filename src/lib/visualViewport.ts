/** Keep floating editors within the visible area without resizing the camera.
 * WebView/WKWebView report keyboard changes here in CSS pixels. */
export const trackVisualViewport = (): (() => void) => {
  const viewport = window.visualViewport;
  if (!viewport) {
    return (): void => {
      // Browsers without a visual viewport use the CSS fallback.
    };
  }
  const { style } = document.documentElement;
  const measure = (): void => {
    style.setProperty('--visual-viewport-height', `${viewport.height}px`);
  };
  viewport.addEventListener('resize', measure);
  measure();
  return (): void => {
    viewport.removeEventListener('resize', measure);
    style.removeProperty('--visual-viewport-height');
  };
};
