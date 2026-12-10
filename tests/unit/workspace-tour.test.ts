import { describe, expect, it } from "vitest";
import {
  DESKTOP_SPOTLIGHT_STOPS,
  getTourSlidesForRole,
} from "@/lib/workspace-tour-steps";

describe("Role-aware workspace onboarding tour", () => {
  const roles = ["PRINCIPAL", "ASSOCIATE", "CLERK", "ACCOUNTANT"] as const;

  it("generates 5 plain-English slides for every chamber role without raw enum leaks", () => {
    for (const role of roles) {
      const slides = getTourSlidesForRole({
        role,
        userName: "Adaeze Okafor",
        chamberName: "Okafor & Associates",
        chamberCount: 1,
      });

      expect(slides).toHaveLength(5);
      const joined = slides
        .map((s) => `${s.eyebrow} ${s.title} ${s.summary} ${s.bullets.join(" ")}`)
        .join(" ");

      expect(joined).toContain("Adaeze");
      expect(joined).toContain("Okafor & Associates");
      expect(joined).not.toContain("PRINCIPAL");
      expect(joined).not.toContain("ASSOCIATE");
      expect(joined).not.toContain("ACCOUNTANT");
      expect(joined).not.toContain("LANDLORD_TRUST");
    }
  });

  it("tailors the role-tools slide to payouts & CSV for Accountants and legal notices for Counsel", () => {
    const accountantSlides = getTourSlidesForRole({
      role: "ACCOUNTANT",
      userName: "Chidi Eze",
      chamberName: "Okafor & Associates",
      chamberCount: 1,
    });
    const principalSlides = getTourSlidesForRole({
      role: "PRINCIPAL",
      userName: "Adaeze Okafor",
      chamberName: "Okafor & Associates",
      chamberCount: 3,
    });

    const accTools = accountantSlides.find((s) => s.id === "role-tools");
    expect(accTools?.visual).toBe("role-finance");
    expect(accTools?.title.toLowerCase()).toContain("csv");

    const prinTools = principalSlides.find((s) => s.id === "role-tools");
    expect(prinTools?.visual).toBe("role-legal");
    expect(prinTools?.bullets.join(" ")).toContain("Team & roles");

    // Multi-chamber copy appears when user belongs to 2+ chambers
    expect(principalSlides[0].bullets.join(" ")).toContain("3 chambers");
  });

  it("defines 5 desktop spotlight landmarks with valid data-tour selectors", () => {
    expect(DESKTOP_SPOTLIGHT_STOPS).toHaveLength(5);
    for (const stop of DESKTOP_SPOTLIGHT_STOPS) {
      expect(stop.selector).toMatch(/^\[data-tour="[a-z-]+"\]$/);
    }
  });
});
