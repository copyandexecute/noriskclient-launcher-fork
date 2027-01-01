export interface AccountAccents<Color> {
  ownerId: string | null;
  colors: Record<string, Color>;
}

export const NO_ACCOUNT_ACCENTS: AccountAccents<never> = { ownerId: null, colors: {} };

export function switchAccountAccent<Color>(
  { ownerId, colors }: AccountAccents<Color>,
  accountId: string,
  current: Color,
): { accents: AccountAccents<Color>; color: Color } {
  if (!ownerId || ownerId === accountId) {
    return { accents: { ownerId: accountId, colors }, color: current };
  }
  return {
    accents: { ownerId: accountId, colors: { ...colors, [ownerId]: current } },
    color: colors[accountId] ?? current,
  };
}
