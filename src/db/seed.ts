import "dotenv/config";
import { eq } from "drizzle-orm";
import { createDirectClient } from "./direct";
import {
  chamberMemberships,
  chambers,
  clients,
  properties,
  units,
  users,
} from "./schema";

async function seed() {
  const url = process.env.DATABASE_DIRECT_URL;
  if (!url) {
    throw new Error("DATABASE_DIRECT_URL is required for seeding.");
  }

  const { client, db } = createDirectClient(url);

  try {
    const existingChamber = await db
      .select()
      .from(chambers)
      .where(eq(chambers.slug, "adebayo-and-co-chambers"))
      .limit(1);

    if (existingChamber.length > 0) {
      console.log("Demo chamber already seeded; skipping.");
      return;
    }

    const [demoUser] = await db
      .insert(users)
      .values({
        fullName: "Chukwudi Adebayo, SAN",
        email: "principal@adebayochambers.example.ng",
        emailVerified: true,
        scnNumber: "SCN042918",
      })
      .onConflictDoNothing()
      .returning();

    const userId =
      demoUser?.id ??
      (
        await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.email, "principal@adebayochambers.example.ng"))
          .limit(1)
      )[0].id;

    const [chamber] = await db
      .insert(chambers)
      .values({
        name: "Adebayo & Co. Legal Practitioners",
        slug: "adebayo-and-co-chambers",
        rcNumber: "BN-2948102",
        email: "chambers@adebayochambers.example.ng",
        phone: "+234 803 555 0101",
        address: "14 Adeola Odeku Street, Victoria Island, Lagos",
        letterheadHeader: "ADEBAYO & CO. — BARRISTERS, SOLICITORS & PROPERTY TRUSTEES",
        letterheadFooter: "14 Adeola Odeku Street, Victoria Island, Lagos | Client Trust Account",
        bankName: "Guaranty Trust Bank (GTBank)",
        bankAccountNumber: "0123456789",
        bankAccountName: "Adebayo & Co. Client Trust Account",
        defaultCurrency: "NGN",
        defaultCommissionBps: 1000,
      })
      .returning();

    await db.insert(chamberMemberships).values({
      chamberId: chamber.id,
      userId,
      role: "PRINCIPAL",
    });

    const [landlord1, landlord2] = await db
      .insert(clients)
      .values([
        {
          chamberId: chamber.id,
          clientType: "INDIVIDUAL",
          fullName: "Engr. Babatunde Ogunleye",
          email: "b.ogunleye@example.ng",
          phone: "+234 802 555 0199",
          residentialAddress: "22 Admiralty Way, Lekki Phase 1, Lagos",
          preferredCurrency: "NGN",
          bankName: "Zenith Bank",
          accountNumber: "2001234567",
          accountName: "Babatunde Ogunleye",
          customCommissionBps: 1000,
        },
        {
          chamberId: chamber.id,
          clientType: "ESTATE_TRUST",
          fullName: "Estate of Late Chief O. Nwachukwu",
          email: "trustees@nwachukwuestate.example.ng",
          phone: "+44 7700 900123",
          residentialAddress: "London, UK (Diaspora Trustees)",
          preferredCurrency: "NGN",
          bankName: "Access Bank",
          accountNumber: "0045678901",
          accountName: "Estate of Chief O. Nwachukwu",
          customCommissionBps: 1250,
        },
      ])
      .returning();

    const [prop1, prop2] = await db
      .insert(properties)
      .values([
        {
          chamberId: chamber.id,
          clientId: landlord1.id,
          title: "Ogunleye Court (Block of 4 Flats)",
          propertyType: "BLOCK_OF_FLATS",
          addressLine: "Plot 18, Freedom Way, Ikate",
          lga: "Eti-Osa",
          city: "Lekki",
          state: "Lagos",
          titleDocumentType: "Certificate of Occupancy (C of O)",
          titleRegistrationDetails: "Reg. No. 42/42/2018B Lagos Land Registry",
          surveyPlanNumber: "LS/D/LA2910",
        },
        {
          chamberId: chamber.id,
          clientId: landlord2.id,
          title: "Nwachukwu Detached Duplex",
          propertyType: "DUPLEX",
          addressLine: "7 Bourdillon Close, Old Ikoyi",
          lga: "Eti-Osa",
          city: "Ikoyi",
          state: "Lagos",
          titleDocumentType: "Deed of Assignment (Governor's Consent)",
          titleRegistrationDetails: "Consent Ref. GC/2021/8834",
        },
      ])
      .returning();

    await db.insert(units).values([
      {
        chamberId: chamber.id,
        propertyId: prop1.id,
        unitLabel: "Flat 1A (Ground Floor)",
        unitCategory: "RESIDENTIAL",
        currency: "NGN",
        targetAnnualRentMinor: 350000000n,
      },
      {
        chamberId: chamber.id,
        propertyId: prop1.id,
        unitLabel: "Flat 1B (Ground Floor)",
        unitCategory: "RESIDENTIAL",
        currency: "NGN",
        targetAnnualRentMinor: 350000000n,
      },
      {
        chamberId: chamber.id,
        propertyId: prop1.id,
        unitLabel: "Flat 2A (Upper Floor)",
        unitCategory: "RESIDENTIAL",
        currency: "NGN",
        targetAnnualRentMinor: 400000000n,
      },
      {
        chamberId: chamber.id,
        propertyId: prop1.id,
        unitLabel: "Flat 2B (Upper Floor)",
        unitCategory: "RESIDENTIAL",
        currency: "NGN",
        targetAnnualRentMinor: 400000000n,
      },
      {
        chamberId: chamber.id,
        propertyId: prop2.id,
        unitLabel: "Main Premises",
        unitCategory: "RESIDENTIAL",
        currency: "NGN",
        targetAnnualRentMinor: 1800000000n,
      },
    ]);

    console.log(`Seeded demo chamber "${chamber.name}" with 2 clients, 2 properties, and 5 units.`);
  } finally {
    await client.end();
  }
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
