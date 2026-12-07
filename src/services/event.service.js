import EventRepository from '../repositories/event.repository.js';

// Coordina las operaciones de eventos y delega las consultas y escrituras al repository.
class EventService {
  async getAll() {
    return EventRepository.getAll();
  }

  async getById(id) {
    return EventRepository.getById(id);
  }

  async create(eventData) {
    return EventRepository.create(eventData);
  }

  async update(id, eventData) {
    return EventRepository.update(id, eventData);
  }

  async delete(id) {
    return EventRepository.delete(id);
  }
}

export default new EventService();
