const express = require('express');
const exchangeRateController = require('../controllers/exchangeRate.controller');

const router = express.Router();

router.get('/', exchangeRateController.getRate);

module.exports = router;
