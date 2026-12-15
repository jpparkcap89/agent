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
  - `telegram` 텔레그램 단톡방 봇 (아래 '텔레그램 연결' 참고)
- `docs/claude.yml` — 일을 맡길 저장소에 넣는 Claude Code GitHub Action 예시

## Vercel 환경변수
| 이름 | 내용 |
|---|---|
| `APP_PASSWORD` | 사이트 로그인 비밀번호 (필수) |
| `ANTHROPIC_API_KEY` | Claude API 키 |
| `OPENAI_API_KEY` | OpenAI API 키 (선택) |
| `GH_TOKEN` | 이슈를 만들 저장소에 Issues 읽기/쓰기 권한이 있는 GitHub fine-grained 토큰 |
| `TELEGRAM_BOT_TOKEN` | @BotFather에서 받은 텔레그램 봇 토큰 |
| `TELEGRAM_SECRET` | 웹훅 보호용 임의 문자열 (영문·숫자·`_`·`-`만) |
| `TELEGRAM_ALLOWED_CHATS` | 봇을 쓸 수 있는 방 ID, 쉼표로 구분 |
| `TELEGRAM_AGENTS` | (선택) 텔레그램 에이전트 목록 JSON |

환경변수를 바꾼 뒤에는 Vercel에서 다시 배포(Redeploy)해야 적용됩니다.

## 텔레그램 연결
1. 텔레그램에서 **@BotFather** → `/newbot` 으로 봇을 만들고 토큰을 받습니다.
2. 단톡방에서 `@에이전트이름` 으로 부르려면 @BotFather → `/setprivacy` → 봇 선택 → **Disable** (이미 방에 넣었다면 봇을 내보냈다가 다시 초대).
3. Vercel 환경변수에 `TELEGRAM_BOT_TOKEN`, `TELEGRAM_SECRET` 을 넣고 Redeploy.
4. agent.cap89.com 에 로그인한 상태에서 `https://agent.cap89.com/api/telegram?setup=1` 을 열면 웹훅이 등록됩니다.
5. 봇을 단톡방에 초대하고 `/id` 를 보내 방 ID를 확인 → `TELEGRAM_ALLOWED_CHATS` 에 넣고 Redeploy. (허용 목록에 없는 방에서는 답하지 않으므로 API 요금이 새지 않습니다.)

### 쓰는 법
- `@Claude 회의록 세 줄로 요약해 줘` — 이름을 부르면 그 에이전트가 답합니다.
- `@Claude @GPT 학부모 안내문 초안` — 여러 명을 부르면 차례로, 앞 사람 답을 보고 이어서 답합니다.
- 봇 답에 **답장**하면 같은 에이전트가 이어서 답합니다. 다른 사람 메시지에 답장하며 부르면 그 메시지를 참고합니다.
- `/help` 사용법·에이전트 목록, `/ask 질문` 기본 에이전트에게 질문, `/id` 방 ID 보기. 1:1 대화에서는 이름 없이 말해도 됩니다.

### 에이전트 바꾸기 (`TELEGRAM_AGENTS`)
기본은 `Claude`(ANTHROPIC_API_KEY 필요)와 `GPT`(OPENAI_API_KEY 필요)입니다. 바꾸려면 JSON 한 줄로 넣습니다.
```json
[{"name":"기획","provider":"anthropic","model":"claude-sonnet-5-5","role":"수업·행사 기획","system":"초등학교 맥락에서 답하세요."},
 {"name":"검토","provider":"anthropic","role":"문서 검토와 맞춤법"}]
```
