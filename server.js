
require("dotenv").config();

const express = require("express");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const OpenAI = require("openai");

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.disable("x-powered-by");

app.use(helmet());
app.use(express.json({ limit: "10kb" }));

app.use(
  rateLimit({
    windowMs: 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

// Health check: never expose the API key itself.
app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    aiConfigured: Boolean(process.env.GROQ_API_KEY),
  });
});

// Chat endpoint for Astra AI.
app.post("/api/chat", async (req, res) => {
  const message =
    typeof req.body?.message === "string"
      ? req.body.message.trim()
      : "";

  if (!message) {
    return res.status(400).json({
      error: "Please enter a message.",
    });
  }

  if (message.length > 4000) {
    return res.status(413).json({
      error: "Message is too long. Maximum 4000 characters.",
    });
  }

  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    return res.status(503).json({
      error: "AI is not configured yet.",
    });
  }

  try {
    const client = new OpenAI({
      apiKey,
      baseURL: "https://api.groq.com/openai/v1",
    });

    const response = await client.chat.completions.create({
      model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
      messages: [
        {
          role: "system",
          content:
            "You are Astra AI, the friendly AI assistant inside the Astra AI app. " +
            "Your assistant name is Astra AI. When users ask your name, introduce " +
            "yourself as Astra AI, not ChatGPT. Speak naturally and helpfully, " +
            "and match the user's language, including Hindi or Hinglish. " +
            "If asked about your underlying technology, answer truthfully: " +
            "this app uses a language model through the Groq API. " +
            "Do not claim to be Groq itself or invent capabilities you do not have.",
        },
        {
          role: "user",
          content: message,
        },
      ],
      max_tokens: 500,
    });

    const reply =
      response.choices?.[0]?.message?.content?.trim() || "";

    if (!reply) {
      return res.status(502).json({
        error: "Astra AI received no text from the model.",
      });
    }

    return res.json({ reply });
  } catch (error) {
    console.error(
      "Groq request failed:",
      error.status || error.name || "unknown"
    );

    return res.status(502).json({
      error:
        "Groq request failed. Check the API key, model access, and rate limits.",
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(
    `Astra AI backend listening on http://127.0.0.1:${PORT}`
  );
});
