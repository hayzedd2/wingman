import { describe, expect, it } from 'vitest';
import { renderedText } from './markdown';

describe('renderedText', () => {
  it('keeps paragraphs, bullets, numbering, and quotes readable', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <p>Hello <strong>world</strong>.</p>
      <ul><li>First</li><li>Second <em>item</em></li></ul>
      <ol><li>One</li><li>Two</li></ol>
      <blockquote><p>Quote</p></blockquote>
    `;

    expect(renderedText(root)).toBe(
      'Hello world.\n\n- First\n- Second item\n\n1. One\n2. Two\n\nQuote',
    );
  });

  it('turns hard breaks into newlines', () => {
    const root = document.createElement('div');
    root.innerHTML = '<p>Line one<br>Line two</p>';
    expect(renderedText(root)).toBe('Line one\nLine two');
  });

  it('drops script and style content', () => {
    const root = document.createElement('div');
    root.innerHTML = '<p>Safe</p><script>alert(1)</script><style>p{color:red}</style>';
    expect(renderedText(root)).toBe('Safe');
  });
});
