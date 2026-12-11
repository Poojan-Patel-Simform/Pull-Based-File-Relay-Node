import type { AuthContext } from '../modules/auth/services/auth.service.js';

declare module 'http' {
  interface IncomingMessage {
    id: string;
  }
}

declare module 'express-serve-static-core' {
  interface Request {
    /** Set by `requireAuth`. */
    auth?: AuthContext;
  }
}
