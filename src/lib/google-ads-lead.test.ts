import { describe, expect, it } from "vitest";
import { enquiryFromGoogleAds } from "./google-ads-lead";
import { prepareLead } from "./simply-admission";

const lead = {
  lead_id: "lead-1",
  api_version: "1.0",
  form_id: 11,
  campaign_id: 22,
  google_key: "secret",
  is_test: false,
  gcl_id: "click-123",
  adgroup_id: 33,
  creative_id: 44,
  user_column_data: [
    { column_name: "Full Name", string_value: "Asha Patel", column_id: "FULL_NAME" },
    { column_name: "User Email", string_value: "asha@example.com", column_id: "EMAIL" },
    { column_name: "User Phone", string_value: "+91 98765 43210", column_id: "PHONE_NUMBER" },
    { string_value: "Junior KG", column_id: "which_class_do_you_need_admission_for?" },
    { column_name: "City", string_value: "Vadodara", column_id: "CITY" },
  ],
};

describe("enquiryFromGoogleAds", () => {
  it("reads answers by column_id when column_name is missing", () => {
    const mapped = enquiryFromGoogleAds(lead);
    expect(mapped.ok).toBe(true);
    if (!mapped.ok) return;
    expect(mapped.enquiry).toMatchObject({
      name: "Asha Patel",
      phone: "+91 98765 43210",
      email: "asha@example.com",
      grade: "Junior KG",
      sourceName: "Quick Enquiry",
      sectionName: "Google Ads",
      formName: "Google Ads Lead Form",
      utm: { utm_source: "google", gclid: "click-123" },
    });
    expect(mapped.enquiry.note).toContain("lead lead-1");
    expect(mapped.enquiry.note).toContain("City: Vadodara");
    expect(mapped.enquiry.note).not.toContain("secret");
  });

  it("builds a Simply Admission lead marked as Google Ads", () => {
    const mapped = enquiryFromGoogleAds(lead);
    expect(mapped.ok).toBe(true);
    if (!mapped.ok) return;
    const prepared = prepareLead(mapped.enquiry);
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;
    expect(prepared.body).toMatchObject({
      name: "Asha Patel",
      mobileNo: "9876543210",
      emailId: "asha@example.com",
      className: "Junior KG",
      sourceName: "Quick Enquiry",
      udf_JQFIQWACOKFZASGRXBKHANWJNAVWDA: "Google Ads",
      udf_MENENADGOKAXDHCXHBPRKRQYRWKARQ: "Google Ads Lead Form",
      udf_OGLFUXYRCBMQWKOBHPKIPXTGHTRFAP: "Google Ads",
      udf_TLWZSXLNVEBCGGZEPBASLNZRLZRIRC: "click-123",
      utm_source: "google",
    });
  });

  it("joins first and last name", () => {
    const mapped = enquiryFromGoogleAds({
      user_column_data: [
        { column_id: "FIRST_NAME", string_value: "Asha" },
        { column_id: "LAST_NAME", string_value: "Patel" },
        { column_id: "PHONE_NUMBER", string_value: "9876543210" },
        { column_id: "which_class_do_you_need_admission_for?", string_value: "Grade 1" },
      ],
    });
    expect(mapped.ok && mapped.enquiry.name).toBe("Asha Patel");
  });

  it("keeps a non-Indian country code on the CRM phone", () => {
    const mapped = enquiryFromGoogleAds({
      gcl_id: "click-uae",
      user_column_data: [
        { column_id: "FULL_NAME", string_value: "Asha Patel" },
        { column_id: "EMAIL", string_value: "asha@example.com" },
        { column_id: "PHONE_NUMBER", string_value: "+971 50 123 4567" },
        { column_id: "which_class_do_you_need_admission_for?", string_value: "Grade 2" },
      ],
    });
    expect(mapped.ok).toBe(true);
    if (!mapped.ok) return;
    const prepared = prepareLead(mapped.enquiry);
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;
    expect(prepared.body["mobileNo"]).toBe("+971501234567");
    expect(prepared.body["className"]).toBe("Grade 2");
  });

  it("rejects a lead that has no class answer", () => {
    const mapped = enquiryFromGoogleAds({
      user_column_data: [
        { column_id: "FULL_NAME", string_value: "Asha Patel" },
        { column_id: "PHONE_NUMBER", string_value: "9876543210" },
      ],
    });
    expect(mapped).toEqual({ ok: false, error: "Google Ads lead has no class." });
  });
});
