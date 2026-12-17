// src/data/session.js
// Everything the app saves about a signed-in person.
// The active store is included so the next person on this device never inherits it.

export const SESSION_KEYS = [
  "token",
  "role",
  "userName",
  "userSurname",
  "userEmail",
  "companyName",
  "activeStoreId",
  "activeStoreName",
];

export const clearSession = (extraKeys = []) => {
  [...SESSION_KEYS, ...extraKeys].forEach((key) => localStorage.removeItem(key));
};