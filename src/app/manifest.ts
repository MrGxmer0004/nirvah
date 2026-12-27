import type { MetadataRoute } from "next";
import { APP_LINE, APP_NAME } from "@/lib/config";

/** Lets a phone put Nirvah on its home screen. An iPhone needs that before it shows any alerts. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: APP_LINE,
    start_url: "/",
    display: "standalone",
    background_color: "#f3f6f4", // --color-page in globals.css
    theme_color: "#254d3e",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
