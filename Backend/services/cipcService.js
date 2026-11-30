// services/cipcService.js

// CIPC registration numbers look like 2015/123456/07
const REG_NUMBER_REGEX = /^\d{4}\/\d{6}\/\d{2}$/;

function isValidRegNumber(regNumber) {
  return REG_NUMBER_REGEX.test(regNumber);
}

// Fake company data for testing (replaced by the real CIPC provider later).
// registrationDate is test data too.
const MOCK_COMPANIES = {
  '2015/123456/07': {
    companyName: 'Ixopo Traders (Pty) Ltd',
    status: 'In Business',
    address: '12 Main Road, Ixopo, KwaZulu-Natal, 3276',
    registrationDate: '2015-03-12',
  },
  '2018/654321/07': {
    companyName: 'Umzimkhulu Supplies (Pty) Ltd',
    status: 'Deregistered',
    address: '5 Church Street, Umzimkhulu, KwaZulu-Natal, 3297',
    registrationDate: '2018-07-04',
  },
  // NEW TEST COMPANY:
  '2025/555555/07': {
    companyName: 'Kgotso Logistics (Pty) Ltd',
    status: 'In Business',
    address: '45 Kgotso Avenue, Sandton, Gauteng, 2196',
    registrationDate: '2025-01-20',
  },
};

async function lookupCompany(regNumber) {
  const company = MOCK_COMPANIES[regNumber];
  return company || null; // null means "company not found"
}

module.exports = { isValidRegNumber, lookupCompany };