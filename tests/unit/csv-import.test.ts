import { describe, expect, it } from "vitest";
import { CSV_TEMPLATE_SAMPLE, parsePortfolioCsv } from "@/modules/import/parser";

describe("Portfolio CSV importer parser", () => {
  it("parses the built-in template sample cleanly (1 occupied, 1 vacant)", () => {
    const preview = parsePortfolioCsv(CSV_TEMPLATE_SAMPLE);
    expect(preview.errors).toHaveLength(0);
    expect(preview.validRows).toHaveLength(2);
    expect(preview.summary.uniqueClients).toBe(1);
    expect(preview.summary.uniqueProperties).toBe(1);
    expect(preview.summary.unitsCount).toBe(2);
    expect(preview.summary.tenanciesCount).toBe(1);
    expect(preview.validRows[0].tenancy?.agreedRentMinor).toBe("450000000");
    expect(preview.validRows[1].tenancy).toBeNull();
  });

  it("rejects invalid dates, invalid rent, and duplicate units with line numbers", () => {
    const csv = [
      "client_name,client_phone,client_email,property_title,property_address,property_city,property_state,property_type,unit_label,tenant_name,tenant_phone,tenancy_type,agreed_rent_major,currency,cycle_start,cycle_end",
      "Chief Bello,+2348011111111,,Bello Plaza,10 Allen Ave,Ikeja,Lagos,COMMERCIAL_PLAZA,Shop 1,Ada Obi,+2348022222222,YEARLY,1200000,NGN,2026-01-01,2026-12-31",
      "Chief Bello,+2348011111111,,Bello Plaza,10 Allen Ave,Ikeja,Lagos,COMMERCIAL_PLAZA,Shop 1,Dup Tenant,+2348033333333,YEARLY,1200000,NGN,2026-01-01,2026-12-31",
      "Chief Bello,+2348011111111,,Bello Plaza,10 Allen Ave,Ikeja,Lagos,COMMERCIAL_PLAZA,Shop 2,Bad Date,+2348044444444,YEARLY,1200000,NGN,2026-12-31,2026-01-01",
      "Chief Bello,+2348011111111,,Bello Plaza,10 Allen Ave,Ikeja,Lagos,COMMERCIAL_PLAZA,Shop 3,Bad Rent,+2348055555555,YEARLY,-500,NGN,2026-01-01,2026-12-31",
    ].join("\n");

    const preview = parsePortfolioCsv(csv);
    expect(preview.validRows).toHaveLength(1);
    expect(preview.errors).toHaveLength(3);
    expect(preview.errors[0]).toMatchObject({ rowNumber: 3 });
    expect(preview.errors[0].message).toContain("Duplicate unit");
    expect(preview.errors[1]).toMatchObject({ rowNumber: 4 });
    expect(preview.errors[1].message).toContain("cycle_end must be after cycle_start");
    expect(preview.errors[2]).toMatchObject({ rowNumber: 5 });
    expect(preview.errors[2].message).toContain("Invalid agreed_rent_major");
  });
});
