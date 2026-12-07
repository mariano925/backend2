import passport from 'passport';

export function authenticate(req, res, next) {
  return passport.authenticate(
    'current',
    { session: false },
    (error, user) => {
      if (error) return next(error);

      if (!user) {
        return res.status(401).json({
          status: 'error',
          message: 'No autenticado',
        });
      }

      req.user = user;
      return next();
    }
  )(req, res, next);
}
