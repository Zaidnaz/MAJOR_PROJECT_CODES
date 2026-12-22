import express from "express";
import { existsSync } from "node:fs";
if (process.env.LEENA_LOCAL_ONLY === "1") {
  process.env.GEMINI_API_KEY = "";
  process.env.ELEVENLABS_API_KEY = "";
} else if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const { handle } = await import("./api.js");
const { PORT = "3000" } = process.env;
const app = express();
app.disable("x-powered-by");
let count = 0;
setInterval(() => (count = 0), 60000).unref();
app.use((req, res, next) => {
  if (!["localhost", "127.0.0.1"].includes(req.hostname))
    return res.sendStatus(403);
  res.set(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'",
  );
  res.set("X-Content-Type-Options", "nosniff");
  next();
});

app.use(
  "/api",
  express.raw({ type: "application/json", limit: "2mb" }),
  async (req, res) => {
    if (++count > 35) return res.sendStatus(429);
    if (req.method !== "POST") return res.sendStatus(405);
    const request = new Request(
      "http://" + req.headers.host + req.originalUrl,
      {
        method: req.method,
        headers: {
          origin: req.get("origin") || "",
          "content-type": req.get("content-type") || "",
        },
        body: req.body,
      },
    );
    const result = await handle(request);
    res
      .status(result.status)
      .set(Object.fromEntries(result.headers))
      .send(Buffer.from(await result.arrayBuffer()));
  },
);
app.use(express.static("public", { index: "index.html" }));
app.use((err, req, res, next) => res.sendStatus(err.status || 500));
app.listen(Number(PORT), "127.0.0.1", (error) => {
  if (error) {
    console.error(`LEENA could not listen on port ${PORT} (${error.code})`);
    process.exitCode = 1;
    return;
  }
  console.log("LEENA ready at http://localhost:" + PORT);
});
