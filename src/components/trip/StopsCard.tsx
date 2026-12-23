"use client";

import { useState } from "react";
import { FuelIcon, NavigateIcon } from "@/components/icons";
import { Card, CardSkeleton, Notice, SectionUnavailable, Spinner, cx } from "@/components/ui";
import { useI18n } from "@/i18n/I18nProvider";
import type { Section, TripStop } from "@/lib/types";

type StopFilter = "all" | "fuel" | "rest";

export function StopsCard({
  section,
  loading,
  selectedId,
  onSelect,
}: {
  section: Section<TripStop[]> | undefined;
  loading: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const { t, formatNumber, formatDistance } = useI18n();
  const [filter, setFilter] = useState<StopFilter>("all");
  const all = section?.status === "ok" ? section.data : [];
  const items = all.filter((s) =>
    filter === "all"
      ? true
      : filter === "fuel"
        ? s.kind === "fuel" || s.kind === "charging"
        : s.kind === "rest_area" || s.kind === "services",
  );
  return (
    <Card id="trip-stops" title={t("trip.stopsTitle")} icon={<FuelIcon />}>
      {loading && !section ? (
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-sm text-slate-500">
            <Spinner /> {t("trip.stopsLoading")}
          </p>
          <CardSkeleton />
        </div>
      ) : !section ? null : section.status !== "ok" ? (
        <SectionUnavailable section={section} />
      ) : all.length === 0 ? (
        <Notice>{t("trip.stopsNone")}</Notice>
      ) : (
        <div className="space-y-3" data-testid="trip-stops">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-500">{t("trip.stopsCount", { count: all.length })}</p>
            <div
              role="group"
              aria-label={t("trip.stopsFilter.label")}
              className="flex gap-1 rounded-lg bg-slate-100 p-0.5 text-xs dark:bg-slate-800"
            >
              {(["all", "fuel", "rest"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                  className={cx(
                    "rounded-md px-2.5 py-1 font-medium",
                    filter === value
                      ? "bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400",
                  )}
                >
                  {t(`trip.stopsFilter.${value}`)}
                </button>
              ))}
            </div>
          </div>
          <ul className="max-h-96 space-y-1.5 overflow-y-auto pe-1" data-testid="trip-stops-list">
            {items.map((stop) => {
              const selected = stop.id === selectedId;
              const destination = `${stop.lat.toFixed(6)},${stop.lon.toFixed(6)}`;
              return (
                <li
                  key={stop.id}
                  data-stop-id={stop.id}
                  className={cx(
                    "rounded-xl border px-3 py-2",
                    selected
                      ? "border-brand-500 bg-brand-50 dark:bg-slate-800"
                      : "border-slate-200 dark:border-slate-800",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelect(stop.id)}
                      aria-pressed={selected}
                      className="min-w-0 text-start"
                    >
                      <span className="block text-sm font-medium">
                        {stop.name ?? stop.brand ?? t(`trip.stopKind.${stop.kind}`)}
                      </span>
                      <span className="mt-1 flex flex-wrap gap-1.5 text-xs">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {t(`trip.stopKind.${stop.kind}`)}
                        </span>
                        {stop.brand && stop.name ? (
                          <span className="text-slate-500">{stop.brand}</span>
                        ) : null}
                        {stop.facilities.map((f) => (
                          <span
                            key={f}
                            className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          >
                            {t(`trip.facility.${f}`)}
                          </span>
                        ))}
                      </span>
                    </button>
                    <span className="shrink-0 text-end text-xs text-slate-500 tabular-nums">
                      <span className="block font-medium text-slate-700 dark:text-slate-300">
                        {t("trip.atKm", {
                          km: formatNumber(Math.round(stop.distanceAlongM / 1000)),
                        })}
                      </span>
                      {stop.detourM > 50 ? (
                        <span>{t("trip.detour", { distance: formatDistance(stop.detourM) })}</span>
                      ) : null}
                    </span>
                  </div>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    {stop.openingHours ? (
                      <span className="text-slate-500" dir="auto">
                        {t("parking.hours", { hours: stop.openingHours })}
                      </span>
                    ) : null}
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <NavigateIcon /> {t("parking.navigate")}:
                    </span>
                    <a
                      className="font-medium text-brand-700 hover:underline dark:text-brand-500"
                      href={`https://waze.com/ul?ll=${destination}&navigate=yes`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Waze
                    </a>
                    <a
                      className="font-medium text-brand-700 hover:underline dark:text-brand-500"
                      href={`https://www.google.com/maps/dir/?api=1&destination=${destination}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Google Maps
                    </a>
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Card>
  );
}
