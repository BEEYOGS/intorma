// Preferensi tampilan tidak menyimpan tanggal lahir atau data pribadi.
// Cukup tahu apakah pengunjung memilih tampilan nyaman (40 tahun ke atas).

export const AGE_CHOICE_COOKIE = "intorma_age_choice";
export const COMFORT_EVENT = "intorma:comfort";

export type AgeChoice = "standard" | "comfort";

export function isAgeChoice(value: string | undefined): value is AgeChoice {
  return value === "standard" || value === "comfort";
}

export function comfortAttribute(choice: AgeChoice | undefined): "1" | "0" {
  return choice === "comfort" ? "1" : "0";
}

export function writeAgeChoiceCookie(choice: AgeChoice): void {
  const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${AGE_CHOICE_COOKIE}=${choice}; path=/; max-age=31536000; samesite=lax${secure}`;
  document.documentElement.dataset.comfort = comfortAttribute(choice);
  document.documentElement.dataset.ageGate = "done";
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(COMFORT_EVENT, { detail: choice }));
  }
}
