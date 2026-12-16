import MarkdownIt from './markdown-it.mjs';
const markdown = new MarkdownIt({ html: false, linkify: true, breaks: true });
markdown.disable('image');
const escape = value => String(value || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const styles = {
  p:'margin:0 0 16px;font-size:16px;line-height:1.65;color:#302720',
  h1:'margin:20px 0 12px;font:normal 28px/1.2 Georgia,serif;color:#302720',
  h2:'margin:18px 0 10px;font:normal 24px/1.25 Georgia,serif;color:#302720',
  h3:'margin:16px 0 8px;font:normal 20px/1.3 Georgia,serif;color:#302720',
  a:'color:#805134;text-decoration:underline',
  blockquote:'margin:12px 0;padding:8px 16px;border-left:3px solid #b67f59;color:#5f4b3c',
  ul:'padding-left:24px;margin:0 0 16px',ol:'padding-left:24px;margin:0 0 16px',
  pre:'white-space:pre-wrap;background:#efe6db;padding:12px;color:#302720',
  code:'font-family:monospace;font-size:14px',table:'border-collapse:collapse',
  th:'border:1px solid #d9c9b8;padding:6px',td:'border:1px solid #d9c9b8;padding:6px'
};
export function renderNewsletter({ subject, body, address, unsubscribe, test = false }) {
  const content = markdown.render(body || '').replace(/<(p|h1|h2|h3|a|blockquote|ul|ol|pre|code|table|th|td)(?=[\s>])/g,
    (_, tag) => '<' + tag + ' style="' + styles[tag] + '"');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + escape(subject) +
    '</title></head><body style="margin:0;padding:0;background-color:#e9e0d6;font-family:Arial,Helvetica,sans-serif">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#e9e0d6"><tr><td align="center" style="padding:24px 12px">' +
    '<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;background-color:#faf6ef;border:1px solid #d9c9b8">' +
    '<tr><td style="padding:28px 30px;background-color:#241b17;border-bottom:4px solid #bd8964">' +
    '<div style="font:normal 38px/1 Georgia,serif;letter-spacing:-2px;color:#f3e8db">ravello<span style="color:#d6a47e">.</span></div>' +
    '<div style="padding-top:9px;font:11px/1.4 Arial,sans-serif;letter-spacing:2px;color:#d8b396">LETTERS FROM RAVELLO</div></td></tr>' +
    '<tr><td style="padding:28px 30px;font:16px/1.65 Arial,Helvetica,sans-serif;color:#302720">' +
    '<div style="font:normal 27px/1.2 Georgia,serif;color:#302720;margin-bottom:20px">' + escape(subject) + '</div>' + content + '</td></tr>' +
    '<tr><td style="padding:18px 30px;background-color:#f0e7dc;border-top:1px solid #d9c9b8;font:12px/1.6 Arial,sans-serif;color:#67584c">' +
    '<a href="https://ravello.rocks/" style="color:#805134;text-decoration:underline">ravello.rocks</a><br>' + escape(address) + '<br>' +
    (test ? 'Test email · No subscription changes' : '<a href="' + escape(unsubscribe) + '" style="color:#805134;text-decoration:underline">Unsubscribe</a>') +
    '</td></tr></table></td></tr></table></body></html>';
}
