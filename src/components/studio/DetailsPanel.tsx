"use client";

import { usePreferences } from "@/i18n";
import { normalizePhone } from "@/lib/phone";
import { normalizeEmail, normalizeWebsiteUrl } from "@/lib/security/url";
import { LIMITS } from "@/lib/signature/defaults";
import type { DetailField, SignatureDetails } from "@/lib/signature/types";
import { Button, Group, SectionHeading, TextAreaField, TextField } from "../ui";

interface Props {
  details: SignatureDetails;
  onChange: (updater: (previous: SignatureDetails) => SignatureDetails) => void;
}

export function DetailsPanel({ details, onChange }: Props) {
  const { t } = usePreferences();
  const v = t.validation;
  const set = (field: DetailField) => (value: string) => onChange((previous) => ({ ...previous, [field]: value }));

  const phoneError = (value: string) => {
    const result = normalizePhone(value);
    if (result.ok || result.reason === "empty") return null;
    return result.reason === "missingCountryCode" ? v.phoneMissingCountryCode : v.phoneInvalid;
  };
  const emailResult = normalizeEmail(details.email);
  const websiteResult = normalizeWebsiteUrl(details.website);

  return (
    <div>
      <SectionHeading title={t.details.heading} intro={t.details.intro} />
      <div className="grid gap-7">
        <Group title={t.details.personal}>
          <TextField label={t.details.fullName} value={details.fullName} onValueChange={set("fullName")} maxLength={LIMITS.text} autoComplete="name" />
          <TextField label={t.details.jobTitle} value={details.jobTitle} onValueChange={set("jobTitle")} maxLength={LIMITS.text} autoComplete="organization-title" />
        </Group>

        <Group title={t.details.company}>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label={t.details.companyName} value={details.company} onValueChange={set("company")} maxLength={LIMITS.text} autoComplete="organization" />
            <TextField label={t.details.department} value={details.department} onValueChange={set("department")} maxLength={LIMITS.text} />
          </div>
          <TextAreaField label={t.details.address} value={details.address} onValueChange={set("address")} maxLength={LIMITS.address} rows={2} autoComplete="street-address" />
        </Group>

        <Group title={t.details.contact}>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={t.details.workPhone}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder={t.details.phonePlaceholder}
              value={details.workPhone}
              onValueChange={set("workPhone")}
              maxLength={40}
              error={phoneError(details.workPhone)}
            />
            <TextField
              label={t.details.mobilePhone}
              type="tel"
              inputMode="tel"
              placeholder={t.details.phonePlaceholder}
              value={details.mobilePhone}
              onValueChange={set("mobilePhone")}
              maxLength={40}
              error={phoneError(details.mobilePhone)}
            />
          </div>
          <p className="-mt-1 text-[13px] leading-snug text-ink-3">{t.details.phoneHint}</p>
          <TextField
            label={t.details.email}
            type="email"
            inputMode="email"
            autoComplete="email"
            value={details.email}
            onValueChange={set("email")}
            maxLength={254}
            error={!emailResult.ok && emailResult.reason === "invalid" ? v.emailInvalid : null}
          />
          <TextField
            label={t.details.website}
            type="url"
            inputMode="url"
            autoComplete="url"
            placeholder="example.com"
            value={details.website}
            onValueChange={set("website")}
            maxLength={LIMITS.url}
            error={!websiteResult.ok && websiteResult.reason !== "empty" ? v.urlInvalid : null}
          />
        </Group>

        <Group title={t.details.extra}>
          <TextField label={t.details.tagline} value={details.tagline} onValueChange={set("tagline")} maxLength={LIMITS.tagline} />
          <TextAreaField
            label={t.details.disclaimer}
            hint={t.details.disclaimerHint}
            value={details.disclaimer}
            onValueChange={set("disclaimer")}
            maxLength={LIMITS.disclaimer}
            rows={3}
            trailing={<span className="text-[12px] tabular-nums text-ink-3">{details.disclaimer.length}/{LIMITS.disclaimer}</span>}
          />
          <div className="rounded-md border border-dashed border-line px-3 py-3">
            <p className="text-[13px] font-medium text-ink-2">{t.details.disclaimerTemplates}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => set("disclaimer")(t.details.disclaimerSamples.short)}>
                {t.details.disclaimerShort}
              </Button>
              <Button size="sm" onClick={() => set("disclaimer")(t.details.disclaimerSamples.full)}>
                {t.details.disclaimerFull}
              </Button>
            </div>
            <p className="mt-2 text-[12.5px] leading-snug text-ink-3">{t.details.disclaimerLegal}</p>
          </div>
        </Group>
      </div>
    </div>
  );
}
