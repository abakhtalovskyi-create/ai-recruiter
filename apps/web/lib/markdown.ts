import { Marked } from "marked";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Reports quote job titles and company names from job boards, so raw HTML in the
 * markdown is shown as text, never rendered, and only http(s) links are kept.
 */
const md = new Marked({
  async: false,
  renderer: {
    html({ text }) { return esc(text); },
    link({ href, text }) {
      return /^https?:\/\//i.test(href) ? `<a href="${esc(href)}" rel="noopener noreferrer" target="_blank">${esc(text)}</a>` : esc(text);
    },
  },
});

export function renderMarkdown(src: string): string {
  return md.parse(src) as string;
}
