import { ImageResponse } from "next/og";
import { parseTheme, resolveTheme } from "@/lib/theme";
import { isSplashSize, logoSvg, splashColors } from "@/lib/splash";

/**
 * iPhone launch image (lib/splash.ts): the theme's background with the logo
 * centred. Public, no account data; the same query always draws the same
 * picture, so browsers and the CDN may keep it for a year.
 */
export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const width = Number(params.get("w"));
  const height = Number(params.get("h"));
  if (!isSplashSize(width, height)) return new Response("Unknown size", { status: 400 });

  const { background, logo } = splashColors(resolveTheme(parseTheme(params.get("theme"))));
  // The mark is a little wider than tall (408 by 384 with its margin).
  const size = Math.round(width * 0.38);
  const src = `data:image/svg+xml;base64,${Buffer.from(logoSvg(logo)).toString("base64")}`;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} width={size} height={Math.round((size * 384) / 408)} alt="" />
      </div>
    ),
    { width, height, headers: { "Cache-Control": "public, max-age=31536000, immutable" } },
  );
}
