import UsersService from '../services/users.service.js';

export async function getUsers(req, res, next) {
  try {
    const users = await UsersService.getAll();
    const publicUsers = users.map((user) => {
      const data = typeof user.toObject === 'function' ? user.toObject() : user;
      const { password, ...userWithoutPassword } = data;
      return userWithoutPassword;
    });

    return res.status(200).json({
      status: 'success',
      payload: publicUsers,
    });
  } catch (error) {
    return next(error);
  }
}
