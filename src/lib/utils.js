import { clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// The design system's type scale (globals.css @theme --text-*). Without this, tailwind-merge reads
// `text-display-xl` as a colour and drops it whenever a `text-<colour>` follows in the same cn().
const twMerge = extendTailwindMerge({
    extend: {
        classGroups: {
            "font-size": [{ text: ["display-2xl", "display-xl", "display-lg", "title", "headline", "body", "caption", "micro"] }],
        },
    },
});

export function cn(...inputs) {
    return twMerge(clsx(inputs));
}
