// controllers/storeRegistrationController.js
const { isValidRegNumber, lookupCompany } = require('../services/cipcService');

exports.lookupCompanyByRegNumber = async (req, res) => {
  try {
    const regNumber = (req.body.registrationNumber || '').trim();

    // 1. Check the format
    if (!isValidRegNumber(regNumber)) {
      return res.status(400).json({
        message: 'Invalid registration number. Use the format YYYY/NNNNNN/NN.',
      });
    }

    // 2. Try the automated CIPC lookup
    //    In the MVP this always returns null because there is no free CIPC API.
    //    A real provider will be wired in during Phase 2.
    const company = await lookupCompany(regNumber);

    if (!company) {
      // 3a. Format is valid but automated lookup is unavailable.
      //     Allow the owner to proceed — the Admin verifies at approval.
      return res.status(200).json({
        registrationNumber: regNumber,
        companyName: null,
        status: 'Pending manual verification',
        registeredAddress: null,
        verificationMethod: 'manual',
        message:
          'The registration number format is valid. Your store will be verified by the Admin against the CIPC portal before approval.',
      });
    }

    // 3b. Real CIPC provider returned data (Phase 2 path)
    return res.status(200).json({
      registrationNumber: regNumber,
      companyName: company.companyName,
      status: company.status,
      registeredAddress: company.address,
      verificationMethod: 'cipc',
    });
  } catch (error) {
    console.error('LOOKUP COMPANY ERROR:', error);
    return res.status(500).json({
      message: 'Something went wrong while verifying the registration number. Please try again.',
    });
  }
};