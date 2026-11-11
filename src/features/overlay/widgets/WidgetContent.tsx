import type { Component, JSXElement } from 'solid-js';

import type { OverlayAnchor, OverlayWidget } from '@/stores/overlayTypes';

import { getWidgetSizes, SINGLE_LINE_ROWS } from '@/stores/overlayWidgetSizes';

export const WIDGET_CELL_SIZE = 12;
export const WIDGET_GUTTER = 4;
const HALF = 0.5;
const PERCENT = 100;
const ANCHORS: Record<OverlayAnchor, readonly [number, number]> = {
  topLeft: [0, 0],
  top: [HALF, 0],
  topRight: [1, 0],
  left: [0, HALF],
  center: [HALF, HALF],
  right: [1, HALF],
  bottomLeft: [0, 1],
  bottom: [HALF, 1],
  bottomRight: [1, 1],
};

type WidgetContentProps = {
  children: JSXElement;
  widget: Pick<OverlayWidget, 'type' | 'columnSpan' | 'rowSpan' | 'options'>;
  anchor: OverlayAnchor;
  preview?: boolean;
};

/** Larger readings and capabilities enlarge their contents as well as their surface. */
const contentMagnification = (widget: WidgetContentProps['widget']): number => {
  const [base] = getWidgetSizes(widget);
  if (!base || (widget.type !== 'capability' && base.rows !== SINGLE_LINE_ROWS)) {
    return 1;
  }
  return Math.min(widget.columnSpan / base.columns, widget.rowSpan / base.rows);
};

/** Built-in reading hierarchy follows saved enlargement, never incidental slot stretch. */
const readingTextScale = (widget: WidgetContentProps['widget']): number => {
  const [base] = getWidgetSizes(widget);
  return widget.type !== 'capability' && base && base.rows === SINGLE_LINE_ROWS
    ? contentMagnification(widget)
    : Number.POSITIVE_INFINITY;
};

/** Every instrument uses the same reference cell, typography and gutter. */
/** Attitude diagrams draw at a fixed square size and are scaled as a whole. */
const isFluid = (widget: WidgetContentProps['widget']): boolean =>
  !widget.type.startsWith('attitude');

const measureContent = (
  slot: () => HTMLDivElement | undefined,
  setSize: (size: { width: number; height: number }) => void,
): void => {
  createEffect(() => {
    const outer = slot();
    if (!outer) {
      return;
    }
    const measure = (): void => {
      const { width: slotWidth, height: slotHeight } = outer.getBoundingClientRect();
      setSize({ width: slotWidth, height: slotHeight });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(outer);
    measure();
    onCleanup(() => {
      observer.disconnect();
    });
  });
};

const WidgetContent: Component<WidgetContentProps> = (props) => {
  const [slot, setSlot] = createSignal<HTMLDivElement>();
  const [size, setSize] = createSignal({ width: 0, height: 0 });
  const width = (): number =>
    (props.widget.columnSpan * WIDGET_CELL_SIZE - WIDGET_GUTTER) /
    contentMagnification(props.widget);
  const height = (): number =>
    (props.widget.rowSpan * WIDGET_CELL_SIZE - WIDGET_GUTTER) / contentMagnification(props.widget);

  measureContent(slot, setSize);

  const position = (): Record<string, string> => {
    const [horizontal, vertical] = ANCHORS[props.anchor];
    const referenceScale = Math.min(
      size().width / width(),
      size().height / height(),
      readingTextScale(props.widget),
      props.preview === true ? 1 : Number.POSITIVE_INFINITY,
    );
    if (isFluid(props.widget)) {
      // Preserve readable text and larger saved sizes without scaling borders
      // Or shrinking the actual button inside its surface.
      return {
        width: '100%',
        height: '100%',
        '--widget-text-scale': String(Math.max(1, referenceScale)),
      };
    }
    const scale = referenceScale;
    return {
      width: `${width()}px`,
      height: `${height()}px`,
      left: `calc(${horizontal * PERCENT}% - ${horizontal * width() * scale}px)`,
      top: `calc(${vertical * PERCENT}% - ${vertical * height() * scale}px)`,
      transform: `scale(${scale})`,
    };
  };

  return (
    <div ref={setSlot} class='relative h-full w-full' data-widget-content>
      <div class='absolute origin-top-left' style={position()}>
        {props.children}
      </div>
    </div>
  );
};

export { WidgetContent };
