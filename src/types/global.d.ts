import "express";

declare module "express-serve-static-core" {
  interface Request {
    user?: {
      id: string;
      email: string;
    };
  }
}

declare global {
  namespace Express {
    // Keep namespace augmentation for any libs that still rely on it
    interface Request {
      user?: {
        id: string;
        email: string;
      };
    }
  }
}

export {};