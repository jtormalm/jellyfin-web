import DOMPurify from 'dompurify';
import escapeHtml from 'escape-html';
import markdownIt from 'markdown-it';

/** A single paragraph without anything markdown or HTML could treat as formatting. */
const PLAIN_TEXT_REGEX = /^(?![\s+\-=~]|\d+[.)])[^<>&*_`#[\]\\|\r\n]+$/;

let renderer;

/**
 * Renders markdown to sanitized HTML.
 * Creating the renderer takes over 100 ms in old browsers, so it is shared and only created when needed.
 * @param {string} [text] The markdown text.
 * @returns {string} The HTML, safe to insert into the page.
 */
export function renderMarkdown(text) {
    if (!text) {
        return '';
    }

    // Most overviews are plain text, so skip the slow markdown parser and sanitizer
    if (PLAIN_TEXT_REGEX.test(text)) {
        return `<p>${escapeHtml(text)}</p>`;
    }

    // eslint-disable-next-line sonarjs/disabled-auto-escaping
    renderer = renderer || markdownIt({ html: true });
    return DOMPurify.sanitize(renderer.render(text));
}
