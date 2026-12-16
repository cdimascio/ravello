import MarkdownIt from './markdown-it.mjs';
const markdown = new MarkdownIt({ html: false, linkify: true, breaks: true });
markdown.disable('image');
const escape = value => String(value || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const styles = {
  p:'margin:0 0 16px;font-size:16px;line-height:1.65;color:#eeeae4',
  h1:'margin:20px 0 12px;font:normal 28px/1.2 Georgia,serif;color:#eeeae4',
  h2:'margin:18px 0 10px;font:normal 24px/1.25 Georgia,serif;color:#eeeae4',
  h3:'margin:16px 0 8px;font:normal 20px/1.3 Georgia,serif;color:#eeeae4',
  a:'color:#efd0b7;text-decoration:underline',
  blockquote:'margin:12px 0;padding:8px 16px;border-left:3px solid #d9916e;color:#c3bbb4',
  ul:'padding-left:24px;margin:0 0 16px',ol:'padding-left:24px;margin:0 0 16px',
  pre:'white-space:pre-wrap;background:#25211e;padding:12px;color:#eeeae4',
  code:'font-family:monospace;font-size:14px',table:'border-collapse:collapse',
  th:'border:1px solid #37312e;padding:6px',td:'border:1px solid #37312e;padding:6px'
};
export function renderNewsletter({ subject, body, address, unsubscribe, test = false }) {
  const content = markdown.render(body || '').replace(/<(p|h1|h2|h3|a|blockquote|ul|ol|pre|code|table|th|td)(?=[\s>])/g,
    (_, tag) => '<' + tag + ' style="' + styles[tag] + '"');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + escape(subject) +
    '</title></head><body bgcolor="#11100f" style="margin:0;padding:0;background-color:#11100f;font-family:Arial,Helvetica,sans-serif">' +
    '<table role="presentation" width="100%" bgcolor="#11100f" cellspacing="0" cellpadding="0" style="background-color:#11100f"><tr><td align="center" style="padding:16px 12px">' +
    '<!--[if mso]><table role="presentation" width="600" align="center" cellspacing="0" cellpadding="0"><tr><td><![endif]-->' +
    '<table role="presentation" width="100%" bgcolor="#191716" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;background-color:#191716;border:1px solid #37312e">' +
    '<tr><td bgcolor="#211b18" style="padding:24px 24px;background-color:#211b18;border-bottom:4px solid #d9916e">' +
    '<div style="font:normal 38px/1 Georgia,serif;letter-spacing:-2px;color:#eeeae4">ravello<span style="color:#d9916e">.</span></div>' +
    '<div style="padding-top:9px;font:11px/1.4 Arial,sans-serif;letter-spacing:2px;color:#c3a38d">LETTERS FROM RAVELLO</div></td></tr>' +
    '<tr><td bgcolor="#191716" style="padding:24px 24px;font:16px/1.65 Arial,Helvetica,sans-serif;color:#eeeae4">' +
    '<div style="font:normal 27px/1.2 Georgia,serif;color:#eeeae4;margin-bottom:20px">' + escape(subject) + '</div>' + content + '</td></tr>' +
    '<tr><td bgcolor="#211d1a" style="padding:16px 24px;background-color:#211d1a;border-top:1px solid #37312e;font:12px/1.6 Arial,sans-serif;color:#aaa29b">' +
    '<a href="https://ravello.rocks/" style="color:#efd0b7;text-decoration:underline">ravello.rocks</a><br>' + escape(address) + '<br>' +
    (test ? 'Test email · No subscription changes' : '<a href="' + escape(unsubscribe) + '" style="color:#efd0b7;text-decoration:underline">Unsubscribe</a>') +
    '</td></tr></table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>';
}
