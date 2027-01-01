// Email apps ignore stylesheets and block images, so everything is tables, inline styles and no pictures
const FONT = "font-family:'Libre Franklin',Arial,sans-serif;color:#453c5c;";

const TILES: [string, string, string][] = [
    ['S', '#f9c6d7', '#e79ab3'], ['C', '#ece8f6', '#d3cce6'], ['O', '#fde2c4', '#efc596'],
    ['R', '#ece8f6', '#d3cce6'], ['E', '#fde2c4', '#efc596'], ['', '', ''],
    ['B', '#c3e2f5', '#94c3df'], ['R', '#c3e2f5', '#94c3df'], ['E', '#c3e2f5', '#94c3df'], ['W', '#c3e2f5', '#94c3df'],
];

const logo = `<table role="presentation" aria-label="Scorebrew" cellpadding="0" cellspacing="0" align="center"><tr>${TILES.map(([letter, fill, edge]) =>
    letter
        ? `<td style="padding:0 1px"><div style="${FONT}width:24px;height:24px;line-height:24px;border-radius:6px;background:${fill};border-bottom:3px solid ${edge};font-size:14px;font-weight:800;text-align:center">${letter}</div></td>`
        : '<td style="width:8px"></td>').join('')}</tr></table>`;

const escapeHtml = (text: string) =>
    text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const layout = (title: string, content: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"></head><body style="margin:0;background:#f5f2fc"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f2fc"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:2px solid #ebe3f0;border-radius:20px"><tr><td style="padding:28px 24px;${FONT}font-size:16px;line-height:1.5">${logo}<h1 style="${FONT}margin:28px 0 12px;font-size:24px;line-height:1.25;font-weight:800">${title}</h1>${content}</td></tr></table></td></tr></table></body></html>`;

// One design for sign up, password reset and account deletion. Cognito swaps {####} for the code
export const codeEmail = layout('Your code', `<p style="margin:0 0 20px">Enter this on Scorebrew to carry on.</p><div style="${FONT}background:#d6c8f5;border-bottom:5px solid #b09bdd;border-radius:14px;padding:18px 8px;text-align:center;font-size:32px;font-weight:800;letter-spacing:4px">{####}</div><p style="margin:20px 0 0;color:#706785;font-size:14px">Didn't ask for this? You can ignore it. Never share the code with anyone.</p>`);

const step = (n: number, fill: string, edge: string, title: string, text: string) =>
    `<tr><td valign="top" style="padding:0 14px 18px 0"><div style="${FONT}width:36px;height:36px;line-height:36px;border-radius:9px;background:${fill};border-bottom:3px solid ${edge};font-size:18px;font-weight:800;text-align:center">${n}</div></td><td valign="top" style="${FONT}padding:0 0 18px;font-size:16px;line-height:1.5"><strong>${title}</strong><br>${text}</td></tr>`;

export const welcomeEmail = (name: string, siteUrl: string) => layout(`Welcome, ${escapeHtml(name)}`, `<p style="margin:0 0 24px">Here's how to get your first score on the board.</p><table role="presentation" cellpadding="0" cellspacing="0">${
    step(1, '#f9c6d7', '#e79ab3', 'Link your phone', "Tap Open WhatsApp and send the message that's filled in for you. You only do this once.")}${
    step(2, '#fde2c4', '#efc596', 'Play', 'Wordle, Connections or Krillion. The links are on your Today page.')}${
    step(3, '#c3e2f5', '#94c3df', 'Share your result', 'Send it to Scorebrew on WhatsApp.')
}</table><p style="margin:4px 0 24px">Each game is worth up to 100 points a day, and only your first result for each game each day counts.</p><table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr><td style="background:#d6c8f5;border-bottom:4px solid #b09bdd;border-radius:14px"><a href="${siteUrl}" style="${FONT}display:inline-block;padding:12px 24px;font-size:16px;font-weight:800;text-decoration:none">Open Scorebrew</a></td></tr></table><p style="margin:28px 0 0;color:#706785;font-size:14px">You can delete your account and data at any time from the Account page.</p>`);

// For email apps that don't show HTML
export const welcomeText = (name: string, siteUrl: string) => `Welcome, ${name}

Here's how to get your first score on the board.

1. Link your phone. Tap Open WhatsApp and send the message that's filled in for you. You only do this once.
2. Play Wordle, Connections or Krillion. The links are on your Today page.
3. Share your result. Send it to Scorebrew on WhatsApp.

Each game is worth up to 100 points a day, and only your first result for each game each day counts.

Open Scorebrew: ${siteUrl}

You can delete your account and data at any time from the Account page.
`;
