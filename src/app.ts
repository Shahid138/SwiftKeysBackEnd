import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import routes from "./routes.js";
import { ok } from "./utils/http.js";

const app = express();

app.use(cors({ origin: env.CLIENT_ORIGINS }));
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json(ok({ status: "ok" }));
});

app.use("/api", routes);

// Order matters: 404 after every route, error handler last.
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
