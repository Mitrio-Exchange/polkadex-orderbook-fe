/**
 * Minimal i18n init so react-i18next hooks used inside @orderbook/core resolve.
 * Keys fall back to themselves; wire real resource bundles later if needed.
 */
import i18n from "i18next";
import { initReactI18next } from "react-i18next";

if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    lng: "en",
    fallbackLng: "en",
    resources: { en: { translation: {} } },
    interpolation: { escapeValue: false },
    returnNull: false,
    parseMissingKeyHandler: (key) => key,
  });
}

export default i18n;
