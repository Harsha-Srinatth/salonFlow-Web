const STORAGE_KEY = "sahasra.customer.language";

export function readCustomerLanguage() {
  try {
    return localStorage.getItem(STORAGE_KEY) === "te" ? "te" : "en";
  } catch {
    return "en";
  }
}

export function saveCustomerLanguage(language) {
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // The language still applies for this session.
  }
}

export const english = (en) => en;
export const telugu = (en, te) => te ?? en;

const PAGE_TEXT = {
  Book: "బుక్ చేయండి",
  Booked: "బుకింగ్ అయింది",
  "Book a visit": "బుక్ చేయండి",
  "Your bookings": "మీ బుకింగ్‌లు",
  "Live queue": "వెయిటింగ్ టైమ్",
  Offers: "ఆఫర్లు",
  Rewards: "గిఫ్టులు",
  Membership: "మెంబర్‌షిప్",
  Messages: "మెసేజ్‌లు",
  Profile: "మీ వివరాలు",
  "Wallet credit, referrals and free-service draws": "మీ వాలెట్, స్నేహితులకు లింక్, ఫ్రీ సర్వీసులు",
  "Member prices, combos and priority booking": "మెంబర్లకు తక్కువ ధరలు, కాంబో ఆఫర్లు, ముందు బుకింగ్",
  "Chat with the Sahasra team": "సహస్ర టీమ్‌తో మాట్లాడండి",
  "Deals, combos and member prices": "డిస్కౌంట్లు, కాంబోలు, మెంబర్ ధరలు",
  "Your details and preferences": "మీ వివరాలు, సెట్టింగ్స్",
};

export const customerPageText = (text, language) => language === "te" ? PAGE_TEXT[text] ?? text : text;

export const TELUGU_SHELL = {
  more: "ఇంకా",
  search: "వెతకండి",
  light: "లైట్ మోడ్",
  dark: "డార్క్ మోడ్",
};
