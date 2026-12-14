import { guard, validRepo, gh } from './_lib.js';

// 이슈에 달린 새 댓글과 연결된 PR 상태를 가져옵니다.
export default async function handler(req, res) {
  if (!guard(req, res, 'GET')) return;
  const { repo, issue, since } = req.query || {};
  if (!validRepo(repo) || !/^\d+$/.test(String(issue))) return res.status(400).json({ error: '잘못된 요청입니다.' });
  try {
    const comments = await gh(`/repos/${repo}/issues/${issue}/comments?per_page=50`);
    const info = await gh(`/repos/${repo}/issues/${issue}`);
    const sinceId = Number(since || 0);
    const fresh = comments.filter(c => c.id > sinceId).map(c => ({
      id: c.id, user: c.user?.login || '', bot: c.user?.type === 'Bot', body: c.body || '', url: c.html_url,
    }));
    res.setHeader('Cache-Control', 'no-store');
    res.json({ comments: fresh, state: info.state });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
}
