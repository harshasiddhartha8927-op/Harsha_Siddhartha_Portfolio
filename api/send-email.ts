import type { IncomingMessage, ServerResponse } from 'node:http';
import { getPortfolioData } from './admin/_dbStore.js';
import { apiError, json, noStore, readJson, requireSameOrigin } from './admin/_http.js';
import { PortfolioError } from './admin/_portfolioMutations.js';
import { enforceRateLimit } from './admin/_rateLimit.js';
import { readEmailConfig } from './admin/_serverConfig.mjs';

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  noStore(res);
  res.setHeader('Allow', 'POST');
  if (req.method !== 'POST') { json(res, 405, { error: 'Method Not Allowed' }); return; }
  try {
    requireSameOrigin(req);
    const body = await readJson(req, 65536) as Record<string, unknown>;
    if (typeof body.honeypot === 'string' && body.honeypot.trim()) {
      json(res, 200, { success: true, message: 'Message sent successfully!' }); return;
    }
    const { visitorEmail, subject, message } = body;
    if (typeof visitorEmail !== 'string' || visitorEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(visitorEmail.trim()) || /[\r\n\u0000]/.test(visitorEmail)) throw new PortfolioError(400, 'INVALID_EMAIL', 'A valid email address is required.');
    if (typeof subject !== 'string' || !subject.trim() || subject.length > 160 || /[\r\n\u0000]/.test(subject)) throw new PortfolioError(400, 'INVALID_SUBJECT', 'Use a subject between 1 and 160 characters, without line breaks.');
    if (typeof message !== 'string' || !message.trim() || message.length > 10000) throw new PortfolioError(400, 'INVALID_MESSAGE', 'Use a message between 1 and 10,000 characters.');
    await enforceRateLimit(req, res, 'contact');

    // Delivery follows the same saved contact address displayed by the portfolio.
    const { contact } = await getPortfolioData();
    const { apiKey, from } = readEmailConfig();
    if (!contact.email) throw new PortfolioError(503, 'EMAIL_NOT_CONFIGURED', 'Message delivery is unavailable. Please use the displayed contact links.');
    let response: Response;
    try { response = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        from, to: [contact.email],
        reply_to: visitorEmail.trim(), subject: `[Portfolio Contact] ${subject.trim().replace(/[\r\n]/g, ' ')}`,
        html: `<p>From: ${escapeHtml(visitorEmail.trim())}</p><p style="white-space:pre-wrap">${escapeHtml(message.trim())}</p>`,
      }),
    }); } catch { throw new PortfolioError(502, 'EMAIL_DELIVERY_FAILED', 'Message delivery failed. Please try again or use the displayed contact links.'); }
    if (!response.ok) throw new PortfolioError(502, 'EMAIL_DELIVERY_FAILED', 'Message delivery failed. Please try again or use the displayed contact links.');
    json(res, 200, { success: true, message: 'Message sent successfully!' });
  } catch (error) { apiError(res, error); }
}
