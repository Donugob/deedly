export type NoticeTemplateType =
  | "RENEWAL_DEMAND"
  | "NOTICE_TO_QUIT"
  | "SEVEN_DAY_INTENTION";

export interface NoticeTemplateParams {
  noticeType: NoticeTemplateType;
  chamberName: string;
  landlordName: string;
  tenantName: string;
  propertyTitle: string;
  propertyAddress: string;
  unitLabel: string;
  tenancyType: string;
  jurisdictionState: string;
  expiresDateFormatted: string;
  agreedRentFormatted: string;
}

export function getNoticeHeading(type: NoticeTemplateType): string {
  switch (type) {
    case "NOTICE_TO_QUIT":
      return "STATUTORY NOTICE TO QUIT";
    case "SEVEN_DAY_INTENTION":
      return "NOTICE TO TENANT OF OWNER'S INTENTION TO APPLY TO RECOVER POSSESSION";
    case "RENEWAL_DEMAND":
      return "FORMAL RENT RENEWAL & DEMAND NOTICE";
  }
}

export function generateDefaultNoticeParagraphs(
  params: NoticeTemplateParams,
): string[] {
  const premises = `${params.unitLabel}, ${params.propertyTitle}, situate at ${params.propertyAddress}`;

  if (params.noticeType === "NOTICE_TO_QUIT") {
    const tenancyLabel = params.tenancyType.toLowerCase().replaceAll("_", " ");
    return [
      `WE, ${params.chamberName}, acting as Solicitors and Authorized Agents to ${params.landlordName} (hereinafter referred to as "the Landlord"), hereby give you formal notice to quit and deliver up quiet and peaceable possession of all that demised premises known as ${premises}, which you hold of the Landlord as a ${tenancyLabel} tenant, on or before the ${params.expiresDateFormatted}.`,
      `TAKE NOTICE that upon the expiration of this notice on ${params.expiresDateFormatted}, your tenancy of the said premises shall determine absolutely, and you are required to hand over all keys and settle all outstanding utility and service obligations accrued up to the date of yielding up possession.`,
      `This notice is issued pursuant to the applicable Tenancy and Recovery of Premises Laws of ${params.jurisdictionState} and the express instructions of our Client.`,
    ];
  }

  if (params.noticeType === "SEVEN_DAY_INTENTION") {
    return [
      `WE, ${params.chamberName}, as Solicitors to ${params.landlordName} ("the Owner"), do hereby give you notice that unless peaceable possession of the premises known as ${premises}, which were held of the Owner and which tenancy has duly expired or been determined, is given to the Owner on or before the expiration of seven (7) clear days from the service of this notice (on or before ${params.expiresDateFormatted}), we shall on behalf of the Owner apply to a Court of competent jurisdiction in ${params.jurisdictionState} to issue a summons to recover possession of the said premises and mesne profits.`,
      `TAKE FURTHER NOTICE that you are advised to yield up vacant possession on or before ${params.expiresDateFormatted} to avoid litigation costs and statutory mesne profits.`,
    ];
  }

  return [
    `We write as Solicitors and Managing Agents to ${params.landlordName} in respect of your tenancy of ${premises}. Our records indicate that your current rent cycle expires on ${params.expiresDateFormatted}.`,
    `Should you intend to renew your tenancy for the next term, kindly remit the agreed rent of ${params.agreedRentFormatted} into our Client Trust Account on or before ${params.expiresDateFormatted} and forward evidence of payment for immediate issuance of an official chamber receipt.`,
  ];
}

export function generateDefaultNoticeBody(
  params: NoticeTemplateParams,
): string {
  return generateDefaultNoticeParagraphs(params).join("\n\n");
}

export function splitNoticeBodyParagraphs(body: string): string[] {
  return body
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.replace(/\r?\n/g, " ").trim())
    .filter(Boolean);
}
