import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import routes from "./routes.js";
import { ok } from "./utils/http.js";
import { limitPerMinute } from "./utils/rateLimit.js";

const app = express();
app.set("trust proxy", env.TRUST_PROXY);

app.use(cors({ origin: env.CLIENT_ORIGINS }));

app.get("/health", (_req, res) => {
  res.json(ok({ status: "ok" }));
});

// High, because a school or office can share one address. Costly routes have their own limits.
app.use("/api", limitPerMinute(600), express.json(), routes);

// Order matters: 404 after every route, error handler last.
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
