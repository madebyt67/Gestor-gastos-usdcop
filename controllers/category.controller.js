const CategoryModel = require('../models/category.model');
const { AppError, asyncHandler } = require('../middlewares/error.middleware');
const {
  parsePositiveId,
  requireNonEmptyString,
  validateType,
  validateColor,
} = require('../middlewares/validation.middleware');

const list = asyncHandler(async (req, res) => {
  const type = req.query.type !== undefined ? validateType(req.query.type) : null;
  const categories = await CategoryModel.findAllByUser(req.user.id, type);
  res.status(200).json(categories);
});

const create = asyncHandler(async (req, res) => {
  const name = requireNonEmptyString(req.body.name, 'name', 60);
  const type = validateType(req.body.type);
  const color =
    req.body.color !== undefined ? validateColor(req.body.color) : '#0d6efd';

  const category = await CategoryModel.create({
    userId: req.user.id,
    name,
    type,
    color,
  });

  res.status(201).json(category);
});

const update = asyncHandler(async (req, res) => {
  const id = parsePositiveId(req.params.id, 'ID de categoría');
  const current = await CategoryModel.findByIdAndUser(id, req.user.id);

  if (!current) {
    throw new AppError(404, 'Categoría no encontrada.');
  }

  const { name, type, color } = req.body;
  if (name === undefined && type === undefined && color === undefined) {
    throw new AppError(400, 'Debes enviar al menos un campo para actualizar.');
  }

  const nextName =
    name !== undefined ? requireNonEmptyString(name, 'name', 60) : undefined;
  const nextType = type !== undefined ? validateType(type) : undefined;
  const nextColor = color !== undefined ? validateColor(color) : undefined;

  if (nextType && nextType !== current.type) {
    const usedCount = await CategoryModel.countTransactions(id, req.user.id);
    if (usedCount > 0) {
      throw new AppError(
        409,
        'No se puede cambiar el tipo de una categoría con transacciones asociadas.'
      );
    }
  }

  const updated = await CategoryModel.update(id, req.user.id, {
    name: nextName,
    type: nextType,
    color: nextColor,
  });

  res.status(200).json(updated);
});

const remove = asyncHandler(async (req, res) => {
  const id = parsePositiveId(req.params.id, 'ID de categoría');
  const current = await CategoryModel.findByIdAndUser(id, req.user.id);

  if (!current) {
    throw new AppError(404, 'Categoría no encontrada.');
  }

  const usedCount = await CategoryModel.countTransactions(id, req.user.id);
  if (usedCount > 0) {
    throw new AppError(
      409,
      'No se puede eliminar una categoría que tiene transacciones asociadas.'
    );
  }

  await CategoryModel.remove(id, req.user.id);
  res.status(204).send();
});

module.exports = {
  list,
  create,
  update,
  remove,
};
