/**
 * Layout for runtime GUI objects. Pure functions: no DOM, so they can be tested
 * in Node. The overlay component turns the boxes into positioned elements.
 */

export interface GuiElement {
  id: number;
  className: string;
  parentId: number | null;
  text: string;
  textColor: { r: number; g: number; b: number };
  textSize: number;
  font: string;
  textXAlignment: string;
  textYAlignment: string;
  background: { r: number; g: number; b: number };
  backgroundTransparency: number;
  visible: boolean;
  size: { xScale: number; xOffset: number; yScale: number; yOffset: number };
  position: {
    xScale: number;
    xOffset: number;
    yScale: number;
    yOffset: number;
  };
}

export interface GuiBox {
  id: number;
  element: GuiElement;
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

function place(element: GuiElement, parent: Rect): Rect {
  return {
    left:
      parent.left +
      element.position.xScale * parent.width +
      element.position.xOffset,
    top:
      parent.top +
      element.position.yScale * parent.height +
      element.position.yOffset,
    width: element.size.xScale * parent.width + element.size.xOffset,
    height: element.size.yScale * parent.height + element.size.yOffset,
  };
}

/**
 * Lays out every visible GUI element below the ScreenGui roots, in draw order
 * (parents before children). ScreenGui roots take the whole viewport. A hidden
 * element hides its whole subtree.
 */
export function layoutGui(
  elements: GuiElement[],
  viewport: { width: number; height: number },
): GuiBox[] {
  const childrenOf = new Map<number, GuiElement[]>();
  for (const element of elements) {
    if (element.parentId === null) continue;
    const siblings = childrenOf.get(element.parentId) ?? [];
    siblings.push(element);
    childrenOf.set(element.parentId, siblings);
  }

  const boxes: GuiBox[] = [];
  const visit = (element: GuiElement, parent: Rect) => {
    if (!element.visible) return;
    const rect = place(element, parent);
    boxes.push({ id: element.id, element, ...rect });
    for (const child of childrenOf.get(element.id) ?? []) {
      visit(child, rect);
    }
  };

  const whole: Rect = {
    left: 0,
    top: 0,
    width: viewport.width,
    height: viewport.height,
  };
  for (const root of elements.filter(
    (element) => element.className === "ScreenGui",
  )) {
    if (!root.visible) continue;
    for (const child of childrenOf.get(root.id) ?? []) {
      visit(child, whole);
    }
  }
  return boxes;
}
