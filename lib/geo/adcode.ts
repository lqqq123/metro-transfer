/** 直辖市：取前两位补 0000；其他地级市：取前四位补 00 */
export function toCityAdcode(adcode?: string | null): string | undefined {
  if (!adcode || !/^\d{6}$/.test(adcode)) return undefined;
  const province = adcode.slice(0, 2);
  if (['11', '12', '31', '50'].includes(province)) return `${province}0000`;
  return `${adcode.slice(0, 4)}00`;
}
