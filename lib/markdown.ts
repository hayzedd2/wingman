/**
 * Converts rendered answer HTML back to clean plain text for the clipboard.
 * Keeps list markers and paragraph breaks, drops visual-only markup.
 */
export function renderedText(root: HTMLElement): string {
  const doc = root.ownerDocument;
  const clone = root.cloneNode(true) as HTMLElement;

  // Drop source-formatting whitespace (newline + indentation) while keeping
  // the single spaces that separate inline elements.
  const walker = doc.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
  const formattingNodes: Text[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (/\n/.test(node.nodeValue ?? '') && !(node.nodeValue ?? '').trim()) {
      formattingNodes.push(node);
    }
  }
  formattingNodes.forEach((node) => node.remove());

  clone.querySelectorAll('script, style, noscript').forEach((node) => node.remove());
  clone.querySelectorAll('br').forEach((node) => node.replaceWith(doc.createTextNode('\n')));

  clone.querySelectorAll('ol').forEach((list) => {
    Array.from(list.children)
      .filter((child) => child.tagName === 'LI')
      .forEach((item, index) => {
        item.insertBefore(doc.createTextNode(`${index + 1}. `), item.firstChild);
      });
  });
  clone.querySelectorAll('ul').forEach((list) => {
    Array.from(list.children)
      .filter((child) => child.tagName === 'LI')
      .forEach((item) => {
        item.insertBefore(doc.createTextNode('- '), item.firstChild);
      });
  });

  clone.querySelectorAll('li, tr').forEach((node) => node.append(doc.createTextNode('\n')));
  clone
    .querySelectorAll(
      'p, div, section, article, ul, ol, h1, h2, h3, h4, h5, h6, blockquote, pre, table',
    )
    .forEach((node) => node.append(doc.createTextNode('\n\n')));

  return (clone.textContent ?? '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
