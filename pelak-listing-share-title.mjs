const clean = value => typeof value === "string" ?
  value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/gu, " ").trim() : "";

export function listingShareTitle(row = {}) {
  const title = clean(row.title) || [clean(row.make), clean(row.model)].filter(Boolean).join(" ") || "آگهی خودرو";
  const characters = Array.from(title);
  return characters.length <= 120 ? title : characters.slice(0, 119).join("").trimEnd() + "…";
}
