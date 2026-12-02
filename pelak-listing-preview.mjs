const origin = "https://wzhnkciopeqdbnbknwun.supabase.co";
const publicKey = "sb_publishable_e-2nFIThVyoQPcNivWiPRg_qZjnVY3d";
const imageRoute = "/object/sign/car-images/";

export async function publicListingPreview(paths, fetcher) {
  const path = Array.isArray(paths) ? paths[0] : null;
  if (typeof path !== "string" || !path ||
      path.split("/").some(part => !part || part === "." || part === "..")) return null;
  try {
    const object = path.split("/").map(encodeURIComponent).join("/");
    const response = await fetcher(origin + "/storage/v1" + imageRoute + object, {
      method: "POST",
      headers: {apikey: publicKey, "Content-Type": "application/json"},
      body: JSON.stringify({expiresIn: 86400}),
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return null;
    const {signedURL} = await response.json();
    if (typeof signedURL === "string" && signedURL.startsWith(imageRoute)) {
      return origin + "/storage/v1" + signedURL;
    }
  } catch { /* The listing remains available without its photo. */ }
  return null;
}
