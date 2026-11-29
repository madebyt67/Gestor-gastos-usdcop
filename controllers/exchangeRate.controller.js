const ExchangeRateModel = require('../models/exchangeRate.model');
const { asyncHandler } = require('../middlewares/error.middleware');

const getRate = asyncHandler(async (req, res) => {
  const forceRefresh = req.query.refresh === 'true';
  const rateInfo = await ExchangeRateModel.getUsdToCopRate({ forceRefresh });
  res.status(200).json(rateInfo);
});

module.exports = { getRate };
