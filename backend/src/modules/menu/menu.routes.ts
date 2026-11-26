import { Router } from 'express';

import {
  listAvailableMenuController,
} from './menu.controller.js';

export const menuRouter = Router();

menuRouter.get('/available', listAvailableMenuController);
