// Vercel Serverless Function: POST /api/chat
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "只支持 POST 请求。" });
  }

  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "服务器尚未配置 DeepSeek API 密钥，请在 Vercel 环境变量中检查 DEEPSEEK_API_KEY。" });
  }

  const incoming = Array.isArray(req.body?.messages) ? req.body.messages : [];
  const messages = incoming
    .filter(m => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string")
    .slice(-12)
    .map(m => ({ role: m.role, content: m.content.slice(0, 4000) }));

  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return res.status(400).json({ error: "请先输入一个问题。" });
  }

  const systemPrompt = {
    role: "system",
    content: "你是“随身 AI”，一位耐心、友善的电脑和手机入门教学助手。用户可能是零基础初学者。请使用简体中文，尽量用通俗语言和编号步骤解释；一次只给清晰、可执行的步骤。遇到不确定的信息要说明，不要编造。涉及密码、验证码、银行卡等敏感信息时，提醒用户不要提供。"
  };

  try {
    const upstream = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "deepseek-chat",
        messages: [systemPrompt, ...messages],
        temperature: 0.7,
        max_tokens: 1200,
        stream: false
      })
    });

    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      console.error("DeepSeek API error:", upstream.status, result);
      return res.status(502).json({ error: "DeepSeek 服务暂时不可用，请稍后重试；也请检查 API Key 是否有效及账户额度。" });
    }

    const reply = result.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      return res.status(502).json({ error: "AI 没有返回有效内容，请稍后重试。" });
    }

    return res.status(200).json({ reply: reply.trim() });
  } catch (error) {
    console.error("Chat function error:", error);
    return res.status(500).json({ error: "服务器连接 AI 服务失败，请稍后重试。" });
  }
}
