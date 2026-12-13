/**
 * The one DOM helper every panel builds with.
 *
 * Plain DOM rather than a framework — the whole UI is a few hundred nodes and
 * the render loop already owns the frame budget, so per-frame updates in the
 * panels are hand-written and touch only the text that actually changed.
 */

export const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className !== undefined && className !== '') {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
};

/**
 * Set an element's text only if it differs. Assigning the same string still
 * replaces the text node, which costs a style recalculation and clears any
 * text selection the reader has made in it.
 */
export function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) {
    node.textContent = text;
  }
}

/**
 * Whether a panel's body can be seen. Both layouts mark what they hide as
 * inert, so that Tab skips it: folding a panel makes its body inert, and the
 * phone layout makes a closed sheet's whole panel inert. Reading the flags
 * forces no layout, unlike measuring the element.
 */
export function panelShown(panel: HTMLElement, body: HTMLElement): boolean {
  return !panel.inert && !body.inert;
}
