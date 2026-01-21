import { Router, Request } from "express";
import { authMiddleware } from "../modules/auth/auth.middleware";

interface RequestWithUser extends Request {
  user?: {
    id: string;
    email: string;
  };
}

const router = Router();

router.get("/me", authMiddleware, (req: RequestWithUser, res) => {
  res.json({
    success: true,
    user: req.user,
  });
});

export default router;