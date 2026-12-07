import UsersRepository from '../repositories/users.repository.js';

class UsersService {
  async getAll() {
    return UsersRepository.getAll();
  }
}

export default new UsersService();
