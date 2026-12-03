"use client";

import { exportIconBaseUrl } from "@/config/icons";
import { usePreferences } from "@/i18n";
import { resolveSocialUrl } from "@/lib/signature/social";
import { SOCIAL_IDS, type SocialId, type SocialLinks } from "@/lib/signature/types";
import { Notice, SectionHeading, TextField } from "../ui";

interface Props {
  social: SocialLinks;
  onChange: (updater: (previous: SocialLinks) => SocialLinks) => void;
}

export function SocialPanel({ social, onChange }: Props) {
  const { t } = usePreferences();
  const cdn = exportIconBaseUrl();

  const errorFor = (id: SocialId, value: string): string | null => {
    const result = resolveSocialUrl(id, value);
    if (result.ok || result.reason === "empty") return null;
    if (id === "whatsapp") return t.validation.whatsappInvalid;
    if (id === "website") return t.validation.urlInvalid;
    return result.reason === "host" ? t.validation.socialHost : t.validation.socialInvalid;
  };

  return (
    <div>
      <SectionHeading title={t.social.heading} intro={t.social.intro} />
      <div className="grid gap-4">
        {SOCIAL_IDS.map((id) => {
          const value = social[id];
          const resolved = resolveSocialUrl(id, value);
          return (
            <div key={id} className="grid grid-cols-[28px_minmax(0,1fr)] items-start gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- static local icon */}
              <img src={`/icons/social/${id}.png`} alt="" width={28} height={28} className="mt-[31px] size-7" />
              <TextField
                label={t.social.platforms[id]}
                value={value}
                placeholder={t.social.placeholders[id]}
                onValueChange={(next) => onChange((previous) => ({ ...previous, [id]: next }))}
                maxLength={id === "whatsapp" ? 40 : 2048}
                inputMode={id === "whatsapp" ? "tel" : "url"}
                error={errorFor(id, value)}
                hint={
                  resolved.ok ? (
                    <span className="break-all">
                      {t.social.resolvesTo}: <span className="text-ink-2">{resolved.url}</span>
                    </span>
                  ) : undefined
                }
              />
            </div>
          );
        })}
      </div>
      <Notice className="mt-6">{cdn ? t.social.iconsCdnNote : t.social.iconsNote}</Notice>
    </div>
  );
}
