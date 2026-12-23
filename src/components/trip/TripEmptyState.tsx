"use client";

import { RouteIcon } from "@/components/icons";
import { useI18n } from "@/i18n/I18nProvider";

/** Shown in trip mode until a trip is planned. */
export function TripEmptyState() {
  const { t } = useI18n();
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
      <RouteIcon className="mx-auto mb-3 text-4xl text-brand-500" />
      <h2 className="mb-2 text-lg font-semibold">{t("trip.emptyTitle")}</h2>
      <p className="mx-auto max-w-prose text-sm text-slate-600 dark:text-slate-400">
        {t("trip.emptyBody")}
      </p>
    </div>
  );
}
