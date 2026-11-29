const jwt = require('jsonwebtoken');
const { getEnv } = require('../config/env');

/**
 * Valida el token JWT en Authorization: Bearer <token> e inyecta req.user.
 */
function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'No autorizado. Se requiere token Bearer.',
    });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({
      error: 'No autorizado. Token vacío.',
    });
  }

  try {
    const decoded = jwt.verify(token, getEnv().jwtSecret);
    if (!decoded || !Number.isInteger(Number(decoded.id))) {
      return res.status(401).json({ error: 'Token inválido.' });
    }

    req.user = {
      id: Number(decoded.id),
      email: decoded.email,
    };
    return next();
  } catch {
    return res.status(401).json({
      error: 'Token inválido o expirado.',
    });
  }
}

module.exports = authMiddleware;
