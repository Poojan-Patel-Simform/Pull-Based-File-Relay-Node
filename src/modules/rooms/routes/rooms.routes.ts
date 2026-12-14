import { Router } from 'express';
import { requireJsonBody } from '../../../middlewares/requireJsonBody.js';
import { requireAuth } from '../../auth/middlewares/auth.middleware.js';
import { create, get, join, leave, list, reinvite } from '../controllers/rooms.controller.js';
import { joinLimiter } from '../middlewares/rooms.limiters.js';

export const roomsRouter = Router();

roomsRouter.use(requireJsonBody, requireAuth);

roomsRouter.post('/', create);
roomsRouter.get('/', list);
roomsRouter.post('/join', joinLimiter, join);
roomsRouter.get('/:id', get);
roomsRouter.post('/:id/invite', reinvite);
roomsRouter.post('/:id/leave', leave);
