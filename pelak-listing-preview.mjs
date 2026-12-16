const origin = "https://wzhnkciopeqdbnbknwun.supabase.co";
const publicKey = "sb_publishable_e-2nFIThVyoQPcNivWiPRg_qZjnVY3d";
const imageRoute = "/object/sign/car-images/";
const renderedRoute = "/render/image/sign/car-images/";

export async function publicListingPreview(paths, fetcher, {thumbnail=false}={}) {
  const path = Array.isArray(paths) ? paths[0] : null;
  if (typeof path !== "string" || !path ||
      path.split("/").some(part => !part || part === "." || part === "..")) return null;
  try {
    const object = path.split("/").map(encodeURIComponent).join("/");
    const response = await fetcher(origin + "/storage/v1" + imageRoute + object, {
      method: "POST",
      headers: {apikey: publicKey, "Content-Type": "application/json"},
      body: JSON.stringify(thumbnail
        ? {expiresIn: 120, transform: {width: 640, quality: 68, resize: "contain"}}
        : {expiresIn: 86400}),
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return null;
    const {signedURL} = await response.json();
    if (typeof signedURL !== "string") return null;
    if (!thumbnail) return signedURL.startsWith(imageRoute) ? origin + "/storage/v1" + signedURL : null;
    const prefix = renderedRoute + object;
    if (!signedURL.startsWith(prefix + "?")) return null;
    const result = new URL(origin + "/storage/v1" + signedURL);
    if (result.origin === origin && result.pathname === "/storage/v1" + prefix &&
        result.searchParams.get("token")) return result.href;
  } catch { /* The listing remains available without its photo. */ }
  return null;
}
