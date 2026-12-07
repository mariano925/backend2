
import { Router } from 'express';
import {
  createEvent,
  deleteEvent,
  getEvents,
  updateEvent,
} from '../controllers/events.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import {
  authorizeEventOwnerOrAdmin,
  authorizeRoles,
} from '../middlewares/authorize.middleware.js';

const router = Router();

// Conecta los endpoints de eventos con sus controladores; app.js monta este router en /api/events.
router.get('/', getEvents);
router.post('/', authenticate, authorizeRoles('admin', 'organizer'), createEvent);
router.put(
  '/:eventId',
  authenticate,
  authorizeRoles('admin', 'organizer'),
  authorizeEventOwnerOrAdmin,
  updateEvent
);
router.delete(
  '/:eventId',
  authenticate,
  authorizeRoles('admin', 'organizer'),
  authorizeEventOwnerOrAdmin,
  deleteEvent
);

export default router;
