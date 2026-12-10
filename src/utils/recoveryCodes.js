const RECOVERY_CODE_COUNT = 10;
const BYTES_PER_CODE = 8;

export const createRecoveryCodes = () => {
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error("Secure code generation is not available in this browser.");
  }

  const bytes = new Uint8Array(RECOVERY_CODE_COUNT * BYTES_PER_CODE);
  globalThis.crypto.getRandomValues(bytes);

  return Array.from({ length: RECOVERY_CODE_COUNT }, (_, index) => {
    const start = index * BYTES_PER_CODE;
    const code = Array.from(bytes.slice(start, start + BYTES_PER_CODE), (byte) =>
      byte.toString(16).padStart(2, "0")
    ).join("").toUpperCase();

    return code.match(/.{4}/g).join("-");
  });
};
