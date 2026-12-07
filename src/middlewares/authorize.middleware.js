import mongoose from 'mongoose';
import EventService from '../services/event.service.js';

export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        status: 'error',
        message: 'No autenticado',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        status: 'error',
        message: 'No tenés permisos para realizar esta acción',
      });
    }

    return next();
  };
}

export async function authorizeEventOwnerOrAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: 'No autenticado',
    });
  }

  const { eventId } = req.params;
  if (!mongoose.isObjectIdOrHexString(eventId)) {
    return res.status(400).json({
      status: 'error',
      message: 'ID de evento inválido',
    });
  }

  try {
    const event = await EventService.getById(eventId);
    if (!event) {
      return res.status(404).json({
        status: 'error',
        message: 'Evento no encontrado',
      });
    }

    const organizerId = event.organizer?.toString();
    const userId = String(req.user._id || req.user.id);
    if (req.user.role !== 'admin' && (!organizerId || organizerId !== userId)) {
      return res.status(403).json({
        status: 'error',
        message: 'No tenés permisos para realizar esta acción',
      });
    }

    req.event = event;
    return next();
  } catch (error) {
    return next(error);
  }
}
