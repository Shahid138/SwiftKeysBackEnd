import express from "express";
import { errorMiddleware } from "./middleware/error.middleware";
import routes from "./routes/routes";

const app = express();

app.use(express.json());
app.use("/api", routes);

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

// 404 handler (must be BEFORE error middleware)
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

// Global error handler (LAST)
app.use(errorMiddleware);

export default app;
