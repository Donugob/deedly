import Papa from "papaparse";
import { z } from "zod";
import { parseMajorToMinor } from "@/lib/money";

export const CSV_TEMPLATE_HEADERS = [
  "client_name",
  "client_phone",
  "client_email",
  "property_title",
  "property_address",
  "property_city",
  "property_state",
  "property_type",
  "unit_label",
  "tenant_name",
  "tenant_phone",
  "tenancy_type",
  "agreed_rent_major",
  "currency",
  "cycle_start",
  "cycle_end",
] as const;

export const CSV_TEMPLATE_SAMPLE = [
  CSV_TEMPLATE_HEADERS.join(","),
  '"Chief Adewale Okafor","+2348031234567","adewale@example.com","Adewale Court","14 Bourdillon Road, Ikoyi","Lagos","Lagos","BLOCK_OF_FLATS","Flat 1A","Chinedu Eze","+2348098765432","YEARLY","4500000","NGN","2026-01-01","2026-12-31"',
  '"Chief Adewale Okafor","+2348031234567","adewale@example.com","Adewale Court","14 Bourdillon Road, Ikoyi","Lagos","Lagos","BLOCK_OF_FLATS","Flat 2B","","","","","","",""',
].join("\n");

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const rawRowSchema = z.object({
  client_name: z.string().trim().min(2, "client_name is required"),
  client_phone: z.string().trim().min(5, "client_phone is required"),
  client_email: z.string().trim().email("invalid client_email").optional().or(z.literal("")),
  property_title: z.string().trim().min(2, "property_title is required"),
  property_address: z.string().trim().min(2, "property_address is required"),
  property_city: z.string().trim().min(2, "property_city is required"),
  property_state: z.string().trim().min(2, "property_state is required"),
  property_type: z
    .enum([
      "BLOCK_OF_FLATS",
      "DUPLEX",
      "BUNGALOW",
      "COMMERCIAL_PLAZA",
      "WAREHOUSE",
      "BARE_LAND",
    ])
    .default("BLOCK_OF_FLATS"),
  unit_label: z.string().trim().min(1, "unit_label is required"),
  tenant_name: z.string().trim().optional().or(z.literal("")),
  tenant_phone: z.string().trim().optional().or(z.literal("")),
  tenancy_type: z
    .enum(["YEARLY", "HALF_YEARLY", "QUARTERLY", "MONTHLY", "FIXED_TERM"])
    .optional()
    .or(z.literal("")),
  agreed_rent_major: z.string().trim().optional().or(z.literal("")),
  currency: z.enum(["NGN", "USD", "GBP", "EUR"]).default("NGN"),
  cycle_start: z.string().trim().optional().or(z.literal("")),
  cycle_end: z.string().trim().optional().or(z.literal("")),
});

export interface ParsedImportRow {
  rowNumber: number;
  clientName: string;
  clientPhone: string;
  clientEmail: string | null;
  propertyTitle: string;
  propertyAddress: string;
  propertyCity: string;
  propertyState: string;
  propertyType:
    | "BLOCK_OF_FLATS"
    | "DUPLEX"
    | "BUNGALOW"
    | "COMMERCIAL_PLAZA"
    | "WAREHOUSE"
    | "BARE_LAND";
  unitLabel: string;
  tenancy: {
    tenantName: string;
    tenantPhone: string;
    tenancyType: "YEARLY" | "HALF_YEARLY" | "QUARTERLY" | "MONTHLY" | "FIXED_TERM";
    agreedRentMinor: string; // serialized bigint string for RSC/action transport
    currency: "NGN" | "USD" | "GBP" | "EUR";
    cycleStart: string;
    cycleEnd: string;
  } | null;
}

export interface CsvRowError {
  rowNumber: number;
  message: string;
}

export interface CsvImportPreview {
  validRows: ParsedImportRow[];
  errors: CsvRowError[];
  summary: {
    totalRows: number;
    validRowCount: number;
    errorRowCount: number;
    uniqueClients: number;
    uniqueProperties: number;
    unitsCount: number;
    tenanciesCount: number;
  };
}

export function parsePortfolioCsv(csvText: string): CsvImportPreview {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim().toLowerCase().replaceAll(/\s+/g, "_"),
  });

  const validRows: ParsedImportRow[] = [];
  const errors: CsvRowError[] = [];
  const seenUnits = new Set<string>();

  if (parsed.data.length === 0) {
    return {
      validRows: [],
      errors: [{ rowNumber: 1, message: "CSV contains no data rows." }],
      summary: {
        totalRows: 0,
        validRowCount: 0,
        errorRowCount: 1,
        uniqueClients: 0,
        uniqueProperties: 0,
        unitsCount: 0,
        tenanciesCount: 0,
      },
    };
  }

  for (let i = 0; i < parsed.data.length; i++) {
    const rowNumber = i + 2; // 1-indexed + header line
    const raw = parsed.data[i];

    const normalized = {
      client_name: raw.client_name ?? "",
      client_phone: raw.client_phone ?? "",
      client_email: raw.client_email ?? "",
      property_title: raw.property_title ?? "",
      property_address: raw.property_address ?? "",
      property_city: raw.property_city ?? "",
      property_state: raw.property_state ?? "",
      property_type: (raw.property_type?.trim().toUpperCase() || "BLOCK_OF_FLATS") as string,
      unit_label: raw.unit_label ?? "",
      tenant_name: raw.tenant_name ?? "",
      tenant_phone: raw.tenant_phone ?? "",
      tenancy_type: (raw.tenancy_type?.trim().toUpperCase() || "") as string,
      agreed_rent_major: raw.agreed_rent_major ?? "",
      currency: (raw.currency?.trim().toUpperCase() || "NGN") as string,
      cycle_start: raw.cycle_start ?? "",
      cycle_end: raw.cycle_end ?? "",
    };

    const res = rawRowSchema.safeParse(normalized);
    if (!res.success) {
      errors.push({
        rowNumber,
        message: res.error.issues.map((iss) => iss.message).join("; "),
      });
      continue;
    }

    const v = res.data;
    const unitKey = `${v.client_name.toLowerCase()}::${v.property_title.toLowerCase()}::${v.unit_label.toLowerCase()}`;
    if (seenUnits.has(unitKey)) {
      errors.push({
        rowNumber,
        message: `Duplicate unit "${v.unit_label}" for property "${v.property_title}" in CSV.`,
      });
      continue;
    }
    seenUnits.add(unitKey);

    let tenancy: ParsedImportRow["tenancy"] = null;
    const hasAnyTenantField = Boolean(
      v.tenant_name || v.agreed_rent_major || v.cycle_start || v.cycle_end,
    );

    if (hasAnyTenantField) {
      if (!v.tenant_name || !v.tenant_phone) {
        errors.push({
          rowNumber,
          message:
            "tenant_name and tenant_phone are both required when importing an occupied unit.",
        });
        continue;
      }
      if (!v.cycle_start || !ISO_DATE.test(v.cycle_start)) {
        errors.push({
          rowNumber,
          message: "cycle_start must be in YYYY-MM-DD format.",
        });
        continue;
      }
      if (!v.cycle_end || !ISO_DATE.test(v.cycle_end)) {
        errors.push({
          rowNumber,
          message: "cycle_end must be in YYYY-MM-DD format.",
        });
        continue;
      }
      if (v.cycle_end <= v.cycle_start) {
        errors.push({
          rowNumber,
          message: "cycle_end must be after cycle_start.",
        });
        continue;
      }

      let rentMinor: bigint;
      try {
        rentMinor = parseMajorToMinor(v.agreed_rent_major || "");
        if (rentMinor <= 0n) {
          throw new Error("Rent must be greater than zero.");
        }
      } catch (err) {
        errors.push({
          rowNumber,
          message: `Invalid agreed_rent_major: ${(err as Error).message}`,
        });
        continue;
      }

      tenancy = {
        tenantName: v.tenant_name,
        tenantPhone: v.tenant_phone,
        tenancyType:
          (v.tenancy_type as
            | "YEARLY"
            | "HALF_YEARLY"
            | "QUARTERLY"
            | "MONTHLY"
            | "FIXED_TERM") || "YEARLY",
        agreedRentMinor: rentMinor.toString(),
        currency: v.currency,
        cycleStart: v.cycle_start,
        cycleEnd: v.cycle_end,
      };
    }

    validRows.push({
      rowNumber,
      clientName: v.client_name,
      clientPhone: v.client_phone,
      clientEmail: v.client_email || null,
      propertyTitle: v.property_title,
      propertyAddress: v.property_address,
      propertyCity: v.property_city,
      propertyState: v.property_state,
      propertyType: v.property_type,
      unitLabel: v.unit_label,
      tenancy,
    });
  }

  const clientKeys = new Set(validRows.map((r) => r.clientName.toLowerCase()));
  const propertyKeys = new Set(
    validRows.map(
      (r) => `${r.clientName.toLowerCase()}::${r.propertyTitle.toLowerCase()}`,
    ),
  );

  return {
    validRows,
    errors,
    summary: {
      totalRows: parsed.data.length,
      validRowCount: validRows.length,
      errorRowCount: errors.length,
      uniqueClients: clientKeys.size,
      uniqueProperties: propertyKeys.size,
      unitsCount: validRows.length,
      tenanciesCount: validRows.filter((r) => r.tenancy !== null).length,
    },
  };
}
