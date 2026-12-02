// routes/cipcRoutes.js
const express = require('express');
const router = express.Router();
const { isValidRegNumber, lookupCompany } = require('../services/cipcService');

// GET /api/cipc/lookup?registrationNumber=YYYY/NNNNNN/NN
router.get('/lookup', async (req, res) => {
  const { registrationNumber } = req.query;

  if (!registrationNumber) {
    return res.status(400).json({ message: 'Registration number is required.' });
  }

  // 1. Validate the format
  if (!isValidRegNumber(registrationNumber)) {
    return res.status(400).json({
      message: 'Invalid format. Use YYYY/NNNNNN/NN (e.g. 2015/123456/07).'
    });
  }

  // 2. Lookup the company
  try {
    const company = await lookupCompany(registrationNumber);

    if (!company) {
      // Return 404 so the frontend knows this specific number doesn't exist
      return res.status(404).json({
        message: 'No company found with that registration number.'
      });
    }

    // 3. Return the real data
    res.json({
      registrationNumber,
      companyName: company.companyName,
      status: company.status,
      registeredAddress: company.address,
      registrationDate: company.registrationDate,
    });

  } catch (error) {
    console.error('CIPC Lookup Error:', error);
    res.status(500).json({ message: 'Internal server error during lookup.' });
  }
});

module.exports = router;