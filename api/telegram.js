// 텔레그램 봇 연동 — 단톡방에서 @에이전트이름 으로 부르면 해당 에이전트가 답합니다.
//
// 필요한 Vercel 환경변수
//   TELEGRAM_BOT_TOKEN      @BotFather에서 받은 봇 토큰 (필수)
//   TELEGRAM_SECRET         웹훅 보호용 임의 문자열 (필수, 영문·숫자·_- 만)
//   TELEGRAM_ALLOWED_CHATS  봇을 쓸 수 있는 방 ID, 쉼표로 구분 (예: -1001234567890,987654321)
//   TELEGRAM_AGENTS         (선택) 에이전트 목록 JSON — 없으면 기본 에이전트 사용
//
// 웹훅 등록: agent.cap89.com 에 로그인한 상태에서 /api/telegram?setup=1 을 열면 됩니다.

import { waitUntil } from '@vercel/functions';
import { isAuthed, body, callModel } from './_lib.js';

const TG = 'https://api.telegram.org/bot';
const MAX_LEN = 4000; // 텔레그램 한 메시지 최대 4096자

const DEFAULT_AGENTS = [
  { name: 'Claude', provider: 'anthropic', model: 'claude-sonnet-5-5', role: '설계·검토·글쓰기 전반을 돕는 도우미' },
  { name: 'GPT', provider: 'openai', model: 'chat-latest', role: '아이디어와 초안을 빠르게 내는 도우미' },
];

function loadAgents() {
  let list = DEFAULT_AGENTS;
  if (process.env.TELEGRAM_AGENTS) {
    try {
      const parsed = JSON.parse(process.env.TELEGRAM_AGENTS);
      if (Array.isArray(parsed) && parsed.length) list = parsed;
    } catch { /* 잘못된 JSON이면 기본값 사용 */ }
  }
  // API 키가 없는 제공사의 에이전트는 뺍니다.
  return list
    .filter(a => a && a.name)
    .map(a => ({ provider: 'anthropic', ...a }))
    .filter(a => (a.provider === 'openai' ? !!process.env.OPENAI_API_KEY : !!process.env.ANTHROPIC_API_KEY));
}

async function tg(method, payload) {
  const r = await fetch(TG + process.env.TELEGRAM_BOT_TOKEN + '/' + method, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const d = await r.json().catch(() => ({}));
  if (!d.ok) throw new Error(`텔레그램 ${method} 오류: ${d.description || r.status}`);
  return d.result;
}

async function send(chatId, text, replyTo) {
  const chunks = [];
  for (let s = String(text || '(빈 답)'); s.length; s = s.slice(MAX_LEN)) chunks.push(s.slice(0, MAX_LEN));
  for (const [i, chunk] of chunks.entries()) {
    await tg('sendMessage', {
      chat_id: chatId,
      text: chunk,
      ...(i === 0 && replyTo ? { reply_parameters: { message_id: replyTo, allow_sending_without_reply: true } } : {}),
    });
  }
}

function allowed(chatId) {
  const list = (process.env.TELEGRAM_ALLOWED_CHATS || '').split(',').map(s => s.trim()).filter(Boolean);
  return list.includes(String(chatId));
}

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// 메시지에서 불린 에이전트 찾기
function findCalled(text, agents, botName) {
  const lower = text.toLowerCase();
  const called = agents
    .filter(a => lower.includes('@' + a.name.toLowerCase()))
    .sort((x, y) => lower.indexOf('@' + x.name.toLowerCase()) - lower.indexOf('@' + y.name.toLowerCase()));
  // 같은 이름이 다른 이름의 일부인 경우(예: @Claude 와 @Claude Ultra) 긴 이름만 남김
  const result = called.filter(a => !called.some(b => b !== a && b.name.length > a.name.length && b.name.toLowerCase().startsWith(a.name.toLowerCase())));
  if (!result.length && botName && lower.includes('@' + botName.toLowerCase())) return [agents[0]];
  return result;
}

function stripMentions(text, agents, botName) {
  let t = text;
  const names = [...agents.map(a => a.name), botName].filter(Boolean).sort((a, b) => b.length - a.length);
  for (const n of names) t = t.replace(new RegExp('@' + esc(n), 'gi'), ' ');
  return t.replace(/\s+/g, ' ').trim();
}

function systemPrompt(agent, others, chatTitle) {
  return [
    `당신은 텔레그램 단톡방${chatTitle ? ` "${chatTitle}"` : ''}에서 일하는 AI 에이전트 "${agent.name}"입니다.`,
    agent.role ? `맡은 역할: ${agent.role}` : '',
    others.length ? `같은 방의 다른 에이전트: ${others.map(o => o.name + (o.role ? `(${o.role})` : '')).join(', ')}` : '',
    '한국어로, 단톡방에 맞게 간결하게 답하세요. 마크다운 표나 제목은 쓰지 말고 평범한 문장과 짧은 목록만 쓰세요.',
    agent.system || '',
  ].filter(Boolean).join('\n');
}

async function handleUpdate(update) {
  const msg = update.message || update.edited_message;
  if (!msg || msg.from?.is_bot) return;
  const text = (msg.text || msg.caption || '').trim();
  if (!text) return;

  const chatId = msg.chat.id;
  const isPrivate = msg.chat.type === 'private';
  const me = await tg('getMe', {});
  const botName = me.username;
  const agents = loadAgents();

  // 명령어
  const cmd = text.match(/^\/(\w+)(?:@(\w+))?\s*([\s\S]*)$/);
  if (cmd && (!cmd[2] || cmd[2].toLowerCase() === botName.toLowerCase())) {
    const [, name, , rest] = cmd;
    if (name === 'id') return send(chatId, `이 방의 ID: ${chatId}\n이 값을 Vercel 환경변수 TELEGRAM_ALLOWED_CHATS에 넣으면 봇을 쓸 수 있습니다.`, msg.message_id);
    if (!allowed(chatId)) return send(chatId, `아직 허용되지 않은 방입니다. (방 ID: ${chatId})`, msg.message_id);
    if (name === 'start' || name === 'help' || name === 'agents') {
      const list = agents.map(a => `• @${a.name}${a.role ? ` — ${a.role}` : ''}`).join('\n') || '(사용할 수 있는 에이전트가 없습니다. API 키를 확인하세요.)';
      return send(chatId, `에이전트 룸 봇입니다.\n\n이름을 불러 일을 맡기세요. 예) @${agents[0]?.name || 'Claude'} 회의록 요약해 줘\n여러 명을 함께 부르면 차례로 답합니다.\n봇 메시지에 답장해도 이어서 대화합니다.\n\n에이전트 목록\n${list}`, msg.message_id);
    }
    if (name === 'ask') {
      if (!rest.trim()) return send(chatId, '사용법: /ask 질문 내용', msg.message_id);
      return answer({ msg, chatId, agentsToCall: [agents[0]], question: rest.trim(), agents });
    }
    return;
  }

  // 누구를 불렀는지
  let agentsToCall = findCalled(text, agents, botName);
  const replied = msg.reply_to_message;
  const repliedToBot = replied?.from?.id === me.id;
  if (!agentsToCall.length && repliedToBot) {
    const who = agents.find(a => (replied.text || '').startsWith(`[${a.name}]`));
    agentsToCall = [who || agents[0]];
  }
  if (!agentsToCall.length && isPrivate) agentsToCall = [agents[0]];
  if (!agentsToCall.length || !agentsToCall[0]) return; // 봇을 부르지 않은 일반 대화는 무시

  if (!allowed(chatId)) return send(chatId, `아직 허용되지 않은 방입니다. 관리자에게 방 ID(${chatId})를 알려 주세요.`, msg.message_id);

  return answer({ msg, chatId, agentsToCall, question: stripMentions(text, agents, botName), agents });
}

async function answer({ msg, chatId, agentsToCall, question, agents }) {
  const asker = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ') || '사용자';
  const replied = msg.reply_to_message;
  const context = replied && (replied.text || replied.caption)
    ? `[답장한 메시지 — ${replied.from?.first_name || '알 수 없음'}]\n${(replied.text || replied.caption).slice(0, 6000)}\n\n`
    : '';
  let thread = `${context}[${asker}]\n${question || '(내용 없이 불렀습니다. 무엇을 도와드릴지 물어보세요.)'}`;

  for (const agent of agentsToCall) {
    await tg('sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {});
    let reply;
    try {
      reply = await callModel({
        provider: agent.provider,
        model: agent.model,
        system: systemPrompt(agent, agents.filter(a => a !== agent), msg.chat.title),
        messages: [{ role: 'user', content: thread }],
      });
    } catch (e) {
      reply = `오류가 났습니다: ${e.message || e}`;
    }
    await send(chatId, `[${agent.name}]\n${reply || '(빈 답)'}`, msg.message_id);
    // 다음 에이전트는 앞 에이전트의 답을 보고 이어서 답합니다.
    thread += `\n\n[${agent.name}의 답]\n${reply}`;
  }
}

async function setup(req, res) {
  if (!isAuthed(req)) return res.status(401).send('먼저 agent.cap89.com 에 로그인한 뒤 다시 열어 주세요.');
  if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_SECRET) {
    return res.status(503).send('Vercel 환경변수 TELEGRAM_BOT_TOKEN, TELEGRAM_SECRET 을 먼저 넣고 Redeploy 하세요.');
  }
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const url = `https://${host}/api/telegram`;
  try {
    await tg('setWebhook', {
      url,
      secret_token: process.env.TELEGRAM_SECRET,
      allowed_updates: ['message', 'edited_message'],
      drop_pending_updates: true,
    });
    await tg('setMyCommands', {
      commands: [
        { command: 'help', description: '사용법과 에이전트 목록' },
        { command: 'ask', description: '기본 에이전트에게 질문' },
        { command: 'id', description: '이 방의 ID 보기' },
      ],
    });
    const me = await tg('getMe', {});
    res.setHeader('content-type', 'text/plain; charset=utf-8');
    res.send(`연결 완료!\n봇: @${me.username}\n웹훅: ${url}\n에이전트: ${loadAgents().map(a => a.name).join(', ') || '(없음 — API 키 확인)'}`);
  } catch (e) {
    res.status(502).send(String(e.message || e));
  }
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    if (req.query?.setup) return setup(req, res);
    return res.json({ telegram: !!process.env.TELEGRAM_BOT_TOKEN });
  }
  if (req.method !== 'POST') return res.status(405).end();
  if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_SECRET) return res.status(503).end();
  if (req.headers['x-telegram-bot-api-secret-token'] !== process.env.TELEGRAM_SECRET) return res.status(401).end();

  const update = await body(req);
  // 텔레그램에는 바로 200을 돌려주고, AI 답변은 뒤에서 이어서 처리합니다.
  waitUntil(handleUpdate(update).catch(e => console.error('telegram', e)));
  res.status(200).json({ ok: true });
}
