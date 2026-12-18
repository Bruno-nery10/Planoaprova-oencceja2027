/**
 * Wiapy Pix fee schedule (official tiered table up to R$ 50,00; R$ 1,49 + 4,99% above R$ 50,00):
 * - <= R$ 10,00 -> R$ 1,00 (100 cents)
 * - R$ 10,01 .. R$ 15,00 -> R$ 1,25 (125 cents)
 * - R$ 15,01 .. R$ 20,00 -> R$ 1,50 (150 cents)
 * - R$ 20,01 .. R$ 25,00 -> R$ 1,75 (175 cents)
 * - R$ 25,01 .. R$ 30,00 -> R$ 2,00 (200 cents)  [Plano Essencial R$ 27,90 -> R$ 25,90 líquido]
 * - R$ 30,01 .. R$ 35,00 -> R$ 2,15 (215 cents)
 * - R$ 35,01 .. R$ 40,00 -> R$ 2,30 (230 cents)  [Plano Completo VIP R$ 37,90 -> R$ 35,60 líquido]
 * - R$ 40,01 .. R$ 45,00 -> R$ 2,40 (240 cents)
 * - R$ 45,01 .. R$ 50,00 -> R$ 2,50 (250 cents)
 * - > R$ 50,00 -> R$ 1,49 + 4,99%
 */
export function calculateWiapyFeeCents(amountCents: number): number {
  if (amountCents <= 0) return 0;

  const envPercent = Number(process.env["WIAPY_FEE_PERCENT"]);
  const envFixedCents = Number(process.env["WIAPY_FEE_FIXED_CENTS"]);
  if (
    process.env["WIAPY_FEE_PERCENT"] !== undefined &&
    !Number.isNaN(envPercent) &&
    !Number.isNaN(envFixedCents)
  ) {
    const calculated = Math.round(amountCents * (envPercent / 100)) + Math.round(envFixedCents);
    return Math.max(0, Math.min(amountCents, calculated));
  }

  if (amountCents <= 1000) return Math.min(amountCents, 100);
  if (amountCents <= 1500) return 125;
  if (amountCents <= 2000) return 150;
  if (amountCents <= 2500) return 175;
  if (amountCents <= 3000) return 200;
  if (amountCents <= 3500) return 215;
  if (amountCents <= 4000) return 230;
  if (amountCents <= 4500) return 240;
  if (amountCents <= 5000) return 250;

  const above50 = 149 + Math.round(amountCents * 0.0499);
  return Math.min(amountCents, above50);
}

export function resolvePaymentAmounts(
  amountCents: number,
  explicitFeeCents?: number | null,
  explicitNetCents?: number | null,
): { amountCents: number; feeCents: number; netAmountCents: number } {
  const safeAmount = Math.max(0, Math.round(amountCents));
  if (typeof explicitNetCents === "number" && explicitNetCents >= 0 && explicitNetCents <= safeAmount) {
    const netAmountCents = Math.round(explicitNetCents);
    const feeCents =
      typeof explicitFeeCents === "number" && explicitFeeCents >= 0
        ? Math.round(explicitFeeCents)
        : safeAmount - netAmountCents;
    return { amountCents: safeAmount, feeCents, netAmountCents };
  }

  const feeCents =
    typeof explicitFeeCents === "number" && explicitFeeCents >= 0 && explicitFeeCents <= safeAmount
      ? Math.round(explicitFeeCents)
      : calculateWiapyFeeCents(safeAmount);

  return {
    amountCents: safeAmount,
    feeCents,
    netAmountCents: Math.max(0, safeAmount - feeCents),
  };
}
