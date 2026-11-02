import type { EnquiryInput } from "@/lib/simply-admission";

/** Google Ads lead form webhook body. Answers live in user_column_data. */
export type GoogleAdsLeadBody = {
  lead_id?: unknown;
  user_column_data?: unknown;
  form_id?: unknown;
  campaign_id?: unknown;
  is_test?: unknown;
  gcl_id?: unknown;
  adgroup_id?: unknown;
  creative_id?: unknown;
};

type Field = "name" | "first" | "last" | "email" | "phone" | "grade";

const FIELD_BY_KEY: Record<string, Field> = {
  full_name: "name",
  name: "name",
  first_name: "first",
  last_name: "last",
  email: "email",
  user_email: "email",
  work_email: "email",
  phone_number: "phone",
  phone: "phone",
  user_phone: "phone",
  work_phone: "phone",
  mobile: "phone",
  which_class_do_you_need_admission_for: "grade",
  class: "grade",
  grade: "grade",
};

function columnKey(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .toLowerCase()
    .replace(/\?+$/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

function fieldOf(key: string): Field | undefined {
  if (!key) return undefined;
  return FIELD_BY_KEY[key] ?? (key.includes("which_class") || key.includes("admission_for") ? "grade" : undefined);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function idText(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return String(value);
  return text(value);
}

type Column = { id: string; name: string; label: string; value: string };

function columns(payload: GoogleAdsLeadBody): Column[] {
  if (!Array.isArray(payload.user_column_data)) return [];
  const out: Column[] = [];
  for (const item of payload.user_column_data) {
    if (item == null || typeof item !== "object") continue;
    const row = item as { column_id?: unknown; column_name?: unknown; string_value?: unknown };
    const value = text(row.string_value);
    if (!value) continue;
    const id = columnKey(row.column_id);
    const name = columnKey(row.column_name);
    const label = text(row.column_name) || text(row.column_id) || "field";
    out.push({ id, name, label, value });
  }
  return out;
}

/** Maps a Google Ads lead form body onto the website enquiry the CRM already accepts. */
export function enquiryFromGoogleAds(payload: unknown): { ok: true; enquiry: EnquiryInput } | { ok: false; error: string } {
  if (payload == null || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, error: "Google Ads lead body was empty." };
  }
  const lead = payload as GoogleAdsLeadBody;
  const found: Partial<Record<Field, string>> = {};
  const extras: string[] = [];
  for (const column of columns(lead)) {
    const field = fieldOf(column.id) || fieldOf(column.name);
    if (field && !found[field]) found[field] = column.value;
    else if (!field) extras.push(`${column.label}: ${column.value}`);
  }

  const name = found.name || [found.first, found.last].filter(Boolean).join(" ");
  if (!name) return { ok: false, error: "Google Ads lead has no name." };
  if (!found.phone && !found.email) return { ok: false, error: "Google Ads lead has no phone or email." };
  if (!found.grade) return { ok: false, error: "Google Ads lead has no class." };

  const note = [
    lead.is_test === true ? "Google Ads test lead" : "",
    idText(lead.lead_id) ? `lead ${idText(lead.lead_id)}` : "",
    idText(lead.form_id) ? `form ${idText(lead.form_id)}` : "",
    idText(lead.campaign_id) ? `campaign ${idText(lead.campaign_id)}` : "",
    idText(lead.adgroup_id) ? `ad group ${idText(lead.adgroup_id)}` : "",
    idText(lead.creative_id) ? `creative ${idText(lead.creative_id)}` : "",
    ...extras,
  ]
    .filter(Boolean)
    .join(" · ");

  const gclid = text(lead.gcl_id);
  return {
    ok: true,
    enquiry: {
      name,
      phone: found.phone ?? "",
      email: found.email,
      grade: found.grade,
      sourceName: "Quick Enquiry",
      sectionName: "Google Ads",
      formName: "Google Ads Lead Form",
      internationalPhone: true,
      note,
      utm: {
        utm_source: "google",
        ...(gclid ? { gclid } : {}),
      },
    },
  };
}
