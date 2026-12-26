/**
 * Verb forms that show the user's gender, such as "karunga", "aa rahi hoon" or "करूँगी".
 * The app does not know it, so these must not reach anyone. "Kya tum la sakti ho?" is fine: that is the other person.
 */
export const GENDERED =
  /\b\w*(unga|ungi|oonga|oongi)\b|\b(raha|rahi|gaya|gayi|aaya|aayi|chuka|chuki|wala|wali|\w+t[ai])\s+(hoon|hun|hu)\b|[\u0900-\u097f]*[ूुऊउ][ँं]ग[ाी]|(रहा|रही|गया|गयी|गई|आया|आयी|आई|चुका|चुकी|वाला|वाली|[\u0900-\u097f]*त[ाी])\s+ह[ूु][ँं]/i;
