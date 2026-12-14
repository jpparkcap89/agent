# 에이전트 룸 (agent.cap89.com)

사람과 여러 AI 에이전트가 프로젝트별 채팅방에서 함께 일하는 페이지입니다.

## 구조
- `index.html` — 화면 전체 (대화·작업·에셋은 브라우저 localStorage에 저장)
- `api/` — Vercel 서버 함수
  - `login` 비밀번호 로그인 (쿠키 30일)
  - `status` 서버 설정 상태
  - `chat` Claude / OpenAI API 호출
  - `github-task` 방 저장소에 이슈를 만들어 `@claude` 등에게 일 넘기기
  - `github-updates` 이슈의 봇 댓글 가져오기 (페이지가 1분마다 자동 확인)
- `docs/claude.yml` — 일을 맡길 저장소에 넣는 Claude Code GitHub Action 예시

## Vercel 환경변수
| 이름 | 내용 |
|---|---|
| `APP_PASSWORD` | 사이트 로그인 비밀번호 (필수) |
| `ANTHROPIC_API_KEY` | Claude API 키 |
| `OPENAI_API_KEY` | OpenAI API 키 (선택) |
| `GH_TOKEN` | 이슈를 만들 저장소에 Issues 읽기/쓰기 권한이 있는 GitHub fine-grained 토큰 |

환경변수를 바꾼 뒤에는 Vercel에서 다시 배포(Redeploy)해야 적용됩니다.
