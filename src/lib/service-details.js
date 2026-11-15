import { CheckCircle2, ClipboardList, HeartHandshake, Info, ShieldAlert, Sparkles, UserCheck, UserX } from "lucide-react";

/** Display order, labels and icons for the long-form service sections (matches the backend keys). */
export const SERVICE_DETAIL_SECTIONS = [
  { key: "overview", label: "What it is", icon: Info, hint: "Explain the service in plain words." },
  { key: "benefits", label: "Why it helps", icon: Sparkles, hint: "The main benefits." },
  { key: "suitableFor", label: "Good for", icon: UserCheck, hint: "Who this service suits." },
  { key: "notRecommendedFor", label: "Not recommended for", icon: UserX, hint: "Who should avoid it or check first." },
  { key: "precautions", label: "Precautions", icon: ShieldAlert, hint: "Allergies, patch tests, requirements." },
  { key: "expectedResult", label: "What to expect", icon: CheckCircle2, hint: "The experience and typical result." },
  { key: "preparation", label: "Before your visit", icon: ClipboardList, hint: "How to prepare." },
  { key: "aftercare", label: "Aftercare", icon: HeartHandshake, hint: "What to do afterwards." },
];

export const SERVICE_DETAIL_LIMITS = {
  overview: 1500,
  benefits: 1500,
  suitableFor: 1000,
  notRecommendedFor: 1000,
  precautions: 1500,
  expectedResult: 1000,
  preparation: 1000,
  aftercare: 1500,
};

export const MAX_GALLERY_IMAGES = 8;

/** Photo audience tags (mirror of the backend's PHOTO_AUDIENCES). Untagged = everyone. */
export const PHOTO_AUDIENCES = [
  ["", "Everyone"],
  ["MEN", "Men"],
  ["WOMEN", "Women"],
  ["BOY", "Boy"],
  ["GIRL", "Girl"],
];

const photoTags = (service, url) => service?.photoMeta?.[url] ?? null;

/** A photo suits a viewer when it is untagged, tagged for them, or (for "KIDS") tagged boy or girl. */
function suitsAudience(tag, audience) {
  if (!tag || !audience) return true;
  return audience === "KIDS" ? tag === "BOY" || tag === "GIRL" : tag === audience;
}

/**
 * Whose photos to show: the picker's audience filter when one is chosen, otherwise the service's
 * own audience. Returns "" (no filtering), "MEN", "WOMEN", "BOY", "GIRL" or "KIDS".
 */
export function photoAudience(service, filter = "ALL", child = "ALL") {
  if (filter === "MEN" || filter === "WOMEN") return filter;
  if (filter === "CHILDREN") return child === "BOY" || child === "GIRL" ? child : "KIDS";
  const own = `${service?.gender ?? ""}`.toUpperCase();
  return ["MEN", "WOMEN", "BOY", "GIRL"].includes(own) ? own : "";
}

/**
 * Cover image first, then gallery photos, de-duplicated (same rule as the backend). With an
 * `audience`, photos tagged for someone else are left out, unless that would leave nothing.
 */
export function serviceImages(service, audience = "") {
  const all =
    Array.isArray(service?.images) && service.images.length
      ? service.images
      : [service?.image, ...(Array.isArray(service?.gallery) ? service.gallery : [])].filter(
          (url, index, list) => typeof url === "string" && url && list.indexOf(url) === index
        );
  if (!audience) return all;
  const suited = all.filter((url) => suitsAudience(photoTags(service, url)?.audience, audience));
  return suited.length ? suited : all;
}

/** Photos tagged for one option of the service, for this audience. */
export function variantImages(service, variantName, audience = "") {
  const wanted = `${variantName ?? ""}`.trim().toLowerCase();
  if (!wanted) return [];
  return serviceImages(service, audience).filter((url) => `${photoTags(service, url)?.variant ?? ""}`.trim().toLowerCase() === wanted);
}

/** The service's photos with the chosen option's photos moved to the front. */
export function imagesForVariant(service, variantName, audience = "") {
  const all = serviceImages(service, audience);
  const first = variantImages(service, variantName, audience);
  return first.length ? [...first, ...all.filter((url) => !first.includes(url))] : all;
}

/** Splits a section into paragraphs / bullet lines ("- " or "• " prefixes become bullets). */
export function sectionBlocks(text) {
  const lines = `${text ?? ""}`.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const blocks = [];
  for (const line of lines) {
    const bullet = /^[-•*]\s+/.test(line);
    const value = line.replace(/^[-•*]\s+/, "");
    const last = blocks[blocks.length - 1];
    if (bullet && last?.type === "list") last.items.push(value);
    else if (bullet) blocks.push({ type: "list", items: [value] });
    else blocks.push({ type: "p", text: value });
  }
  return blocks;
}
