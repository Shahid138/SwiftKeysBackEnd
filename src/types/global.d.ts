/** The user attached to a request by the auth middleware. */
interface AuthUser {
  id: string;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export type { AuthUser };
