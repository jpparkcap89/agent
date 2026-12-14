import { guard, body } from './_lib.js';

const DEFAULT_MODEL = { anthropic: 'claude-sonnet-5-5', openai: 'chat-latest' };

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  const { provider, model, system, prompt } = await body(req);
  if (!prompt || typeof prompt !== 'string' || prompt.length > 60000) return res.status(400).json({ error: '요청 내용이 비었거나 너무 깁니다.' });
  const sys = String(system || '').slice(0, 8000);
  const m = String(model || DEFAULT_MODEL[provider] || '').slice(0, 100);
  try {
    let text;
    if (provider === 'anthropic') {
      if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: '서버에 ANTHROPIC_API_KEY가 없습니다.' });
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: m, max_tokens: 2000, system: sys, messages: [{ role: 'user', content: prompt }] }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error?.message || 'Anthropic 오류 ' + r.status);
      text = (d.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n');
    } else if (provider === 'openai') {
      if (!process.env.OPENAI_API_KEY) return res.status(503).json({ error: '서버에 OPENAI_API_KEY가 없습니다.' });
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model: m, messages: [{ role: 'system', content: sys }, { role: 'user', content: prompt }] }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error?.message || 'OpenAI 오류 ' + r.status);
      text = d.choices?.[0]?.message?.content || '';
    } else {
      return res.status(400).json({ error: '지원하지 않는 제공사입니다.' });
    }
    res.json({ text: text.trim() || '(빈 답)', model: m });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
}
