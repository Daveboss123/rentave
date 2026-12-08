// Illustrative local pricing, not a market quote or a conversion from test tokens.
const rentNaira = 400_000n;
const reserveMonths = 2;
const reserveNaira = rentNaira * BigInt(reserveMonths);

export const lagosExample = { rentNaira, reserveMonths, reserveNaira, moveInNaira: rentNaira + reserveNaira };
