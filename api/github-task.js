import { guard, body, validRepo, gh } from './_lib.js';

// 방의 요청을 대상 저장소 이슈로 만들어 @claude / @codex 등에게 넘깁니다.
export default async function handler(req, res) {
  if (!guard(req, res)) return;
  const { repo, mention, title, request, context, room } = await body(req);
  if (!validRepo(repo)) return res.status(400).json({ error: '방에 owner/repo 형식의 저장소를 먼저 연결하세요.' });
  const handle = String(mention || '@claude').replace(/[^@\w-]/g, '') || '@claude';
  const issueBody = `${handle} ${String(request || '').slice(0, 20000)}

---
<details><summary>에이전트 룸 "${String(room || '').slice(0, 100)}"의 최근 대화</summary>

${String(context || '').slice(0, 30000)}

</details>`;
  try {
    const issue = await gh(`/repos/${repo}/issues`, {
      method: 'POST',
      body: JSON.stringify({ title: String(title || request || '에이전트 룸 요청').slice(0, 120), body: issueBody }),
    });
    res.json({ number: issue.number, url: issue.html_url });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
}
