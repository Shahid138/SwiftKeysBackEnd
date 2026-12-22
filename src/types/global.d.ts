/** The signed-in person, from their Firebase ID token. */
interface AuthUser {
  /** Firebase uid. A guest who creates an account keeps theirs. */
  id: string;
  /** The name other players see. */
  name: string;
  isGuest: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export type { AuthUser };
