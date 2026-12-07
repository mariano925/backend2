import Event from '../models/Event.js';

// Encapsula el acceso a los eventos del modelo Event.
class EventDAO {
  async getAll() {
    return Event.find();
  }

  async getById(id) {
    return Event.findById(id);
  }

  async create(eventData) {
    return Event.create(eventData);
  }

  async update(id, eventData) {
    return Event.findByIdAndUpdate(id, eventData, {
      returnDocument: 'after',
      runValidators: true,
    });
  }

  async delete(id) {
    return Event.findByIdAndDelete(id);
  }
}

export default new EventDAO();
