import { isAuthed } from './_lib.js';

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    server: true,
    authed: isAuthed(req),
    password: !!process.env.APP_PASSWORD,
    anthropic: !!process.env.ANTHROPIC_API_KEY,
    openai: !!process.env.OPENAI_API_KEY,
    github: !!process.env.GH_TOKEN,
    telegram: !!process.env.TELEGRAM_BOT_TOKEN,
  });
}
