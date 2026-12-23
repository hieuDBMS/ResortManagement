/** How long ago an order came, for the kitchen: "vừa gửi", "12 phút trước", "2 giờ 5 phút trước". */
export function waitedText(minutes: number): string {
  if (minutes < 1) return "vừa gửi";
  if (minutes < 60) return `${minutes} phút trước`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} giờ${rest > 0 ? ` ${rest} phút` : ""} trước`;
}
