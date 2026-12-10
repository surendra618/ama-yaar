const asyncHandler = require('../../utils/asyncHandler');
const ApiResponse = require('../../utils/ApiResponse');
const service = require('./productOffer.service');

const listAdmin = asyncHandler(async (req, res) => {
  const items = await service.listAdmin();
  res.status(200).json(new ApiResponse(200, items));
});

const listPublic = asyncHandler(async (req, res) => {
  const items = await service.listPublic();
  res.status(200).json(new ApiResponse(200, items));
});

const getById = asyncHandler(async (req, res) => {
  const item = await service.getById(req.params.id);
  res.status(200).json(new ApiResponse(200, item));
});

const create = asyncHandler(async (req, res) => {
  const item = await service.create(req.body);
  res.status(201).json(new ApiResponse(201, item, 'Offer created'));
});

const update = asyncHandler(async (req, res) => {
  const item = await service.update(req.params.id, req.body);
  res.status(200).json(new ApiResponse(200, item, 'Offer updated'));
});

const remove = asyncHandler(async (req, res) => {
  await service.remove(req.params.id);
  res.status(200).json(new ApiResponse(200, null, 'Offer deleted'));
});

module.exports = {
  listAdmin,
  listPublic,
  getById,
  create,
  update,
  remove,
};
