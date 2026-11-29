class AppError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function mapSqliteConstraintError(err) {
  const msg = String(err.message || '');
  if (msg.includes('UNIQUE constraint failed')) {
    return { status: 409, error: 'Ya existe un registro con esos datos.' };
  }
  if (msg.includes('FOREIGN KEY constraint failed')) {
    return {
      status: 409,
      error: 'No se puede completar la operación por referencias activas.',
    };
  }
  if (
    msg.includes('CHECK constraint failed') ||
    msg.includes('NOT NULL constraint failed')
  ) {
    return { status: 400, error: 'Datos inválidos para la base de datos.' };
  }
  return { status: 409, error: 'Conflicto de integridad en la base de datos.' };
}

/**
 * Manejador global de errores: garantiza siempre respuesta JSON uniforme.
 */
function errorMiddleware(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message });
  }

  if (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    return res.status(400).json({ error: 'El cuerpo JSON de la petición es inválido.' });
  }

  if (err.code === 'SQLITE_CONSTRAINT') {
    const mapped = mapSqliteConstraintError(err);
    return res.status(mapped.status).json({ error: mapped.error });
  }

  const statusCode = Number(err.statusCode || err.status) || 500;
  if (statusCode >= 500) {
    console.error('[error]', err);
  }

  return res.status(statusCode).json({
    error:
      statusCode >= 500
        ? 'Error interno del servidor.'
        : err.message || 'Error en la solicitud.',
  });
}

module.exports = errorMiddleware;
module.exports.AppError = AppError;
module.exports.asyncHandler = asyncHandler;
