import {listingShareTitle} from "../pelak-listing-share-title.mjs";
import {listingShareCover} from "../pelak-listing-preview.mjs";
import {publicShowroomPreview,showroomPreviewImage,validShowroomSlug} from "../pelak-business-share-preview.mjs";

const supabase = "https://wzhnkciopeqdbnbknwun.supabase.co";
const publicKey = "sb_publishable_e-2nFIThVyoQPcNivWiPRg_qZjnVY3d";
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const escapeHtml = value => String(value).replace(/[&<>"']/g, char =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

export async function onRequestGet({ request, next }) {
  const url = new URL(request.url);
  // Normalize only the empty showroom URL; preserve other app routes.
  if (url.pathname === "/" && url.searchParams.has("showroom") &&
      url.searchParams.getAll("showroom").length === 1 &&
      url.searchParams.get("showroom") === "" &&
      [...url.searchParams.keys()].length === 1) {
    return Response.redirect("https://pelakauto.ir/showrooms/", 301);
  }
  // Preserve the existing interactive showroom URL and public-only metadata.
  // The canonical hostname is the dynamic .ir domain for shares generated on either site.
  const showrooms=url.searchParams.getAll("showroom");
  if(url.pathname==="/"&&showrooms.length===1&&validShowroomSlug(showrooms[0])&&!url.searchParams.has("listing")){
    const slug=showrooms[0];
    try{
      const row=await publicShowroomPreview(slug);
      if(!row)return next();
      const canonical="https://pelakauto.ir/?showroom="+encodeURIComponent(slug);
      const tags=[["og:title",row.name+" | نمایشگاه پلاک"],["og:description",row.name+" · نمایشگاه خودرو · "+row.city],["og:url",canonical],["og:type","website"]];
      const photo=showroomPreviewImage(row);if(photo)tags.push(["og:image",photo]);
      const page=await next();if(!page.ok||!page.headers.get("content-type")?.includes("text/html"))return page;
      const rewriter=new HTMLRewriter();for(const [key] of tags)rewriter.on('meta[property="'+key+'"]',{element(meta){meta.remove();}});
      const result=rewriter.on("link[rel=canonical]",{element(link){link.setAttribute("href",canonical);}}).on("head",{element(head){head.prepend(tags.map(([key,value])=>'<meta property="'+key+'" content="'+escapeHtml(value)+'">').join(""),{html:true});}}).transform(page);
      result.headers.set("Cache-Control","no-store");return result;
    }catch{return next();}
  }
  const ids = url.searchParams.getAll("listing");
  if (ids.length !== 1 || !uuid.test(ids[0])) return next();
  const id = ids[0].toLowerCase();
  // External share links must render a useful listing without booting the
  // entire marketplace. The canonical detail's CTA deliberately omits src=share.
  if (url.pathname === "/" && url.searchParams.get("src") === "share" &&
      url.searchParams.getAll("src").length === 1 &&
      [...url.searchParams.keys()].every(k => k === "listing" || k === "src")) {
    return new Response(null, {status:302, headers:{"Location":"https://pelakauto.ir/ads/" + id + "/?src=share", "Cache-Control":"no-store"}});
  }
  try {
    const endpoint = new URL("/rest/v1/listings", supabase);
    endpoint.search = new URLSearchParams({
      id: "eq." + id, listing_status: "eq.published",
      select: "id,title,make,model,city,image_paths,listing_status,expires_at", limit: "1",
    });
    const headers = { apikey: publicKey };
    const response = await fetch(endpoint, { headers, signal: AbortSignal.timeout(2500) });
    if (!response.ok) return next();
    const [listing] = await response.json();
    if (!listing || listing.id?.toLowerCase() !== id || listing.listing_status !== "published" ||
        (listing.expires_at != null && !(Date.parse(listing.expires_at) > Date.now()))) return next();

    const title = listingShareTitle(listing);
    const tags = [
      ["og:title", title + " | پلاک"],
      ["og:description", listing.city ? "آگهی خودرو در " + listing.city : "مشاهدهٔ آگهی خودرو در پلاک"],
      ["og:url", "https://pelakauto.ir/?listing=" + id],
      ["og:type", "website"],
    ];
    // The same-origin cover rechecks the publication and resizes only the first photo.
    const photo = listingShareCover(id, listing.image_paths);
    if (photo) tags.push(["og:image", photo]);
    const page = await next();
    if (!page.ok || !page.headers.get("content-type")?.includes("text/html")) return page;
    // The homepage now has default Open Graph tags. Replace those on listing links.
    const rewriter = new HTMLRewriter();
    for (const [key] of tags) {
      rewriter.on('meta[property="' + key + '"]', { element(meta) { meta.remove(); } });
    }
    const result = rewriter.on("link[rel=canonical]", {
      element(link) { link.setAttribute("href", "https://pelakauto.ir/ads/" + id.toLowerCase() + "/"); }
    }).on("head", {
      element(head) {
        head.prepend(tags.map(([key, value]) =>
          '<meta property="' + key + '" content="' + escapeHtml(value) + '">'
        ).join(""), { html: true });
      },
    }).transform(page);
    result.headers.set("Cache-Control", "no-store");
    return result;
  } catch {
    return next();
  }
}
