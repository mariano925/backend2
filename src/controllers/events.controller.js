
import EventService from '../services/event.service.js';

const editableFields = ['title', 'description', 'date', 'location'];

function pickEditableFields(data) {
  if (!data || typeof data !== 'object') return {};

  return Object.fromEntries(
    editableFields
      .filter((field) => Object.hasOwn(data, field))
      .map((field) => [field, data[field]])
  );
}

function eventPayload(event) {
  const data = typeof event.toObject === 'function' ? event.toObject() : event;
  return {
    ...data,
    id: String(data._id ?? data.id),
    ...(data.organizer == null ? {} : { organizer: String(data.organizer) }),
  };
}

// Recibe solicitudes de eventos, delega al service, forma las respuestas y deriva errores.
export async function getEvents(req, res, next) {
  try {
    const events = await EventService.getAll();
    return res.status(200).json({
      status: 'success',
      payload: events,
    });
  } catch (error) {
    next(error);
  }
}

export async function createEvent(req, res, next) {
  try {
    const event = await EventService.create({
      ...pickEditableFields(req.body),
      organizer: req.user._id || req.user.id,
    });

    return res.status(201).json({
      status: 'success',
      payload: eventPayload(event),
    });
  } catch (error) {
    next(error);
  }
}

export async function updateEvent(req, res, next) {
  try {
    const event = await EventService.update(
      req.event._id,
      pickEditableFields(req.body)
    );

    if (!event) {
      return res.status(404).json({
        status: 'error',
        message: 'Evento no encontrado',
      });
    }

    return res.status(200).json({
      status: 'success',
      payload: eventPayload(event),
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteEvent(req, res, next) {
  try {
    const event = await EventService.delete(req.event._id);

    if (!event) {
      return res.status(404).json({
        status: 'error',
        message: 'Evento no encontrado',
      });
    }

    return res.status(200).json({
      status: 'success',
      payload: eventPayload(event),
    });
  } catch (error) {
    next(error);
  }
}
