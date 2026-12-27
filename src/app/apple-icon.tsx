import { iconImage } from "@/lib/logo";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function Icon() {
  return iconImage(size.width);
}
