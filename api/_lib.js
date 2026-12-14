import crypto from 'node:crypto';

const COOKIE = 'ar_session';
const DAYS = 30;

function secret() {
  return process.env.APP_PASSWORD ? 'ar:' + process.env.APP_PASSWORD : '';
}
function sign(v) {
  return crypto.createHmac('sha256', secret()).update(v).digest('hex');
}
export function makeCookie() {
  const exp = String(Date.now() + DAYS * 864e5);
  const token = exp + '.' + sign(exp);
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DAYS * 86400}`;
}
export function clearCookie() {
  return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}
export function isAuthed(req) {
  if (!secret()) return false;
  const raw = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(COOKIE + '='));
  if (!raw) return false;
  const [exp, sig] = raw.slice(COOKIE.length + 1).split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const good = sign(exp);
  return sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good));
}
export function passwordOk(pw) {
  const real = process.env.APP_PASSWORD || '';
  if (!real || typeof pw !== 'string') return false;
  const a = crypto.createHash('sha256').update(pw).digest();
  const b = crypto.createHash('sha256').update(real).digest();
  return crypto.timingSafeEqual(a, b);
}
export async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  return {};
}
export function guard(req, res, method = 'POST') {
  if (req.method !== method) { res.status(405).json({ error: '허용되지 않은 요청입니다.' }); return false; }
  if (!isAuthed(req)) { res.status(401).json({ error: '로그인이 필요합니다.' }); return false; }
  return true;
}
export function validRepo(r) {
  return typeof r === 'string' && /^[\w.-]+\/[\w.-]+$/.test(r);
}
export async function gh(path, opts = {}) {
  const token = process.env.GH_TOKEN;
  if (!token) throw new Error('서버에 GH_TOKEN이 설정되지 않았습니다.');
  const r = await fetch('https://api.github.com' + path, {
    ...opts,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'agent-room',
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`GitHub 오류 ${r.status}: ${data.message || ''}`);
  return data;
}
