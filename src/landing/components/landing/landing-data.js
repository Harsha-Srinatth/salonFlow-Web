import { CircleHelp, Gift, Route, Scissors } from "lucide-react";
import { iconForCategory } from "@/lib/service-icons";

/** In-page sections shown in the navbar (icon + short label). */
export const NAV_LINKS = [
  { id: "services", label: "Services", icon: Scissors },
  { id: "how", label: "How it works", icon: Route },
  { id: "rewards", label: "Rewards", icon: Gift },
  { id: "faq", label: "FAQ", icon: CircleHelp },
];

/** Where every "Book" button goes. Guests sign in (or sign up) first; GuestOnlyRoute bounces signed-in users to their portal. */
export const BOOK_HREF = "/auth/login";
export const SIGNUP_HREF = "/auth/signup";

const pexels = (id, w) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${w}`;

/** Responsive image props for a Pexels photo (explicit size so nothing shifts while it loads). */
export function photo(id, alt) {
  return {
    src: pexels(id, 640),
    srcSet: `${pexels(id, 420)} 420w, ${pexels(id, 640)} 640w, ${pexels(id, 900)} 900w`,
    alt,
    width: 640,
    height: 800,
  };
}

const galleryPhoto = (asset, alt) => {
  const url = (width) => `https://res.cloudinary.com/dqfykfugz/image/upload/f_auto,q_auto,w_${width}/sahasra/services/generated/${asset}`;
  return { src: url(640), srcSet: [420, 640, 900].map((width) => `${url(width)} ${width}w`).join(", "), alt, width: 1448, height: 1086 };
};

export const SERVICE_CATEGORIES = [
  {"id": "cuts", "title": "Haircuts & styling", "audience": "UNISEX", "asset": "layer-trim-149cd6b01d46.webp", "alt": "Soft graduated layers in dark hair", "menPhoto": ["hair-cut-7e989032d847.webp", "A man with a tapered haircut"]},
  {"id": "colour", "title": "Colour & highlights", "audience": "UNISEX", "asset": "streak-small-15cbf3b71399.webp", "alt": "Warm caramel ribbons through dark hair", "menPhoto": ["add-on-bond-strengthener-with-hair-color-7a1c7aa42693.webp", "A stylist prepares hair colour"]},
  {"id": "skin", "title": "Facial & skin care", "audience": "UNISEX", "asset": "ladies-professional-institutions-facial-627308f446ec.webp", "alt": "A woman receiving a facial", "menPhoto": ["omg-charcoal-cd8a8e82f097.webp", "A man receiving a charcoal facial"]},
  {"id": "spa", "title": "Spa & relaxation", "audience": "UNISEX", "asset": "steam-bath-b42781dcc327.webp", "alt": "A softly lit salon steam room"},
  {"id": "beard", "title": "Beard & grooming", "audience": "MEN", "asset": "beard-coloring-bd856b4f1d14.webp", "alt": "A stylist brushes tint onto a beard"},
  {"id": "bridal", "title": "Bridal makeup", "audience": "WOMEN", "asset": "picture-perfect-hd-air-brush-b974416e346e.webp", "alt": "A makeup artist applies bridal makeup with an airbrush"},
  {"id": "nails", "title": "Nail art", "audience": "UNISEX", "asset": "nail-art-fingers-eadceb166628.webp", "alt": "Burgundy floral nail art"},
  {"id": "kids", "title": "Kids? haircuts", "audience": "BOY", "asset": "boy-hair-cut-c391e0567a2b.webp", "alt": "A boy with a neatly finished side-part haircut"},
  {"id": "kids-fringe", "title": "Kids? fringe cuts", "audience": "GIRL", "asset": "kids-cut-fringe-cut-745cae95dac9.webp", "alt": "A girl with a neatly trimmed fringe"},
].map(({ asset, alt, menPhoto, ...item }) => ({
  ...item,
  image: galleryPhoto(asset, alt),
  menImage: menPhoto ? galleryPhoto(...menPhoto) : undefined,
  icon: iconForCategory(item.title),
}));

export const HERO_PHOTO = photo("3065171", "Salon chair in a calm, bright salon");
