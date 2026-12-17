// services/cipcService.js
//
// Every lookup returns the same standard shape (or null when not found):
//   {
//     companyName, companyType, registrationDate, status, address,
//     source            // 'mock' or 'live'
//   }
//
// CIPC_PROVIDER (in your .env) picks where the data comes from:
//   mock  (default)  built-in test companies below
//   live             your real CIPC data provider: fill in lookupLive()

// CIPC registration numbers look like 2015/123456/07
const REG_NUMBER_REGEX = /^\d{4}\/\d{6}\/\d{2}$/;

const PROVIDER = (process.env.CIPC_PROVIDER || 'mock').toLowerCase();

function isValidRegNumber(regNumber) {
  return REG_NUMBER_REGEX.test(regNumber);
}

// ---------------------------------------------------------------------------
// MOCK DATA (testing only)
// ---------------------------------------------------------------------------
const MOCK_COMPANIES = {
  '2015/123456/07': {
    companyName: 'Ixopo Traders (Pty) Ltd',
    companyType: null,
    status: 'In Business',
    address: '12 Main Road, Ixopo, KwaZulu-Natal, 3276',
    registrationDate: '2015-03-12',
  },
  '2018/654321/07': {
    companyName: 'Umzimkhulu Supplies (Pty) Ltd',
    companyType: null,
    status: 'Deregistered',
    address: '5 Church Street, Umzimkhulu, KwaZulu-Natal, 3297',
    registrationDate: '2018-07-04',
  },
  '2025/555555/07': {
    companyName: 'Kgotso Logistics (Pty) Ltd',
    companyType: null,
    status: 'In Business',
    address: '45 Kgotso Avenue, Sandton, Gauteng, 2196',
    registrationDate: '2025-01-20',
  },
};

async function lookupMock(regNumber) {
  const company = MOCK_COMPANIES[regNumber];
  return company ? { ...company } : null;
}

// ---------------------------------------------------------------------------
// LIVE LOOKUP (real CIPC data)
//
// Connect your chosen CIPC data provider here. It must:
//   1. call the provider with `regNumber` (use process.env for the API key,
//      never hardcode it),
//   2. return null when the provider says the company does not exist,
//   3. otherwise return { companyName, companyType, registrationDate,
//      status, address } mapped from the provider's response fields,
//   4. throw an Error when the provider is down or the request fails
//      (the supplier then sees "We could not check CIPC right now").
//
// The mapping depends on the provider's response format, so it is left for
// you to complete once you have chosen one.
// ---------------------------------------------------------------------------
async function lookupLive(regNumber) {
  throw new Error(
    'CIPC_PROVIDER is "live" but no provider is connected yet. ' +
      'Complete lookupLive() in services/cipcService.js.'
  );
}

async function lookupCompany(regNumber) {
  if (PROVIDER === 'mock') {
    const company = await lookupMock(regNumber);
    return company ? { ...company, source: 'mock' } : null;
  }
  const company = await lookupLive(regNumber);
  return company ? { ...company, source: 'live' } : null;
}

module.exports = { isValidRegNumber, lookupCompany, provider: PROVIDER };