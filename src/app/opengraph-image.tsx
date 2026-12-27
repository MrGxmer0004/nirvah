import { ImageResponse } from "next/og";
import { APP_LINE, APP_NAME } from "@/lib/config";
import { GREEN, Name } from "@/lib/logo";

export const alt = `${APP_NAME}. ${APP_LINE}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The picture a chat app shows for any Nirvah link. It is the same for every link, so it gives nothing away. */
export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 56,
          padding: 96,
          background: GREEN,
          color: "white",
          fontSize: 52,
          lineHeight: 1.3,
        }}
      >
        <Name height={150} />
        <div style={{ display: "flex", maxWidth: 900 }}>{APP_LINE}</div>
      </div>
    ),
    size,
  );
}
