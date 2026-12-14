import { makeCookie, clearCookie, passwordOk, body } from './_lib.js';

export default async function handler(req, res) {
  if (req.method === 'DELETE') { res.setHeader('Set-Cookie', clearCookie()); return res.json({ ok: true }); }
  if (req.method !== 'POST') return res.status(405).json({ error: '허용되지 않은 요청입니다.' });
  if (!process.env.APP_PASSWORD) return res.status(503).json({ error: '서버에 APP_PASSWORD가 설정되지 않았습니다.' });
  const { password } = await body(req);
  if (!passwordOk(password)) {
    await new Promise(r => setTimeout(r, 800));
    return res.status(401).json({ error: '비밀번호가 맞지 않습니다.' });
  }
  res.setHeader('Set-Cookie', makeCookie());
  res.json({ ok: true });
}
