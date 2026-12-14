import { Router } from 'express';
import { originCheck } from './middlewares/originCheck.js';
import { authRouter } from './modules/auth/routes/auth.routes.js';
import { roomsRouter } from './modules/rooms/routes/rooms.routes.js';

/** Feature routers are mounted here under /api/v1. */
export const apiV1Router = Router();

apiV1Router.use(originCheck);
apiV1Router.use('/auth', authRouter);
apiV1Router.use('/rooms', roomsRouter);
