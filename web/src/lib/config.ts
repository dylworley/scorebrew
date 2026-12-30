// These are baked in when the site is built. None of them are secrets
export const config = {
  apiUrl: (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, ""),
  userPoolId: process.env.NEXT_PUBLIC_USER_POOL_ID ?? "",
  userPoolClientId: process.env.NEXT_PUBLIC_USER_POOL_CLIENT_ID ?? "",
  // The bot's number for the "Open WhatsApp" link. Include the country code;
  // spaces, brackets and the plus are stripped, so it can be pasted as written
  whatsappNumber: (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "").replace(/\D/g, ""),
  // Demo mode shows made-up data and never talks to AWS
  demo: process.env.NEXT_PUBLIC_DEMO === "1",
};
