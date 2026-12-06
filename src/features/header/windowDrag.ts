const INTERACTIVE_SELECTOR = 'button, a, input, [role="button"]';

/* Only a press on the header's own empty surface moves the window. Solid
   delivers events from portaled popovers to the component that owns them, so
   a press inside the View menu would otherwise start a drag and swallow the
   click. */
export const startsWindowDrag = (header: Element, target: EventTarget | null): boolean =>
  target instanceof Element && header.contains(target) && !target.closest(INTERACTIVE_SELECTOR);
