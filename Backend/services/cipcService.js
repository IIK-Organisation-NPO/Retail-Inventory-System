// services/cipcService.js

const REG_NUMBER_REGEX = /^\d{4}\/\d{6}\/\d{2}$/;

function isValidRegNumber(regNumber) {
  return REG_NUMBER_REGEX.test(regNumber);
}

// Demo numbers only return the STATUS, not the name or address.
// The user will type the name and address themselves.
const DEMO_COMPANIES = {
  "2023/999888/07": { status: "In Business" },
  "2015/123456/07": { status: "In Business" },
  "2025/555555/07": { status: "In Business" },
  "2018/654321/07": { status: "Deregistered" },
};

async function lookupCompany(regNumber) {
  const demo = DEMO_COMPANIES[regNumber];
  if (demo) {
    return demo;
  }
  return null; // Not in demo list, defer to manual admin verification
}

module.exports = { isValidRegNumber, lookupCompany };