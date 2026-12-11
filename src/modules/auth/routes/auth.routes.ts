import { Router } from 'express';
import { requireJsonBody } from '../../../middlewares/requireJsonBody.js';
import { login, logout, me, register } from '../controllers/auth.controller.js';
import { ipLimiter, loginEmailLimiter } from '../middlewares/auth.limiters.js';
import { requireAuth } from '../middlewares/auth.middleware.js';

export const authRouter = Router();

authRouter.use(requireJsonBody);

authRouter.post('/register', ipLimiter, register);
authRouter.post('/login', ipLimiter, loginEmailLimiter, login);
authRouter.post('/logout', logout);
authRouter.get('/me', requireAuth, me);
