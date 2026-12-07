import EventDAO from '../dao/event.dao.js';

// El repository abstrae el acceso a datos y delega al DAO.
class EventRepository {
  async getAll() {
    return EventDAO.getAll();
  }

  async getById(id) {
    return EventDAO.getById(id);
  }

  async create(eventData) {
    return EventDAO.create(eventData);
  }

  async update(id, eventData) {
    return EventDAO.update(id, eventData);
  }

  async delete(id) {
    return EventDAO.delete(id);
  }
}

export default new EventRepository();
