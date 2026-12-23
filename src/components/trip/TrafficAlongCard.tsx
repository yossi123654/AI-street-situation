"use client";

import { CarIcon } from "@/components/icons";
import { Card, CardSkeleton, FreshnessBadge, SectionUnavailable, cx } from "@/components/ui";
import { useI18n } from "@/i18n/I18nProvider";
import type {
  IncidentSeverity,
  RouteTrafficSample,
  RouteTrafficSection,
  Section,
  TrafficLevel,
} from "@/lib/types";

const SEVERITY_BAR: Record<IncidentSeverity, string> = {
  major: "bg-red-600",
  moderate: "bg-orange-500",
  minor: "bg-amber-400",
  unknown: "bg-slate-400",
};

const LEVEL_TEXT: Record<TrafficLevel, string> = {
  free: "text-emerald-700 dark:text-emerald-400",
  moderate: "text-amber-700 dark:text-amber-400",
  heavy: "text-orange-700 dark:text-orange-400",
  severe: "text-red-700 dark:text-red-400",
  closed: "text-slate-900 dark:text-slate-100",
  unknown: "text-slate-500",
};

/** Slow sections from a traffic-aware router, or sampled flow otherwise. */
export function TrafficAlongCard({
  section,
  totalM,
}: {
  section: Section<{ sections: RouteTrafficSection[]; samples: RouteTrafficSample[] }> | undefined;
  totalM: number;
}) {
  const { t, formatNumber, formatDistance } = useI18n();
  return (
    <Card
      id="trip-traffic"
      title={t("trip.trafficTitle")}
      icon={<CarIcon />}
      actions={
        section?.status === "ok" ? (
          <FreshnessBadge freshness={section.freshness} time={section.sources[0]?.observedAt} />
        ) : null
      }
    >
      {!section ? (
        <CardSkeleton />
      ) : section.status !== "ok" ? (
        <SectionUnavailable section={section} />
      ) : section.data.sections.length > 0 ? (
        <div data-testid="trip-traffic">
          <p className="mb-2 text-sm text-slate-500">
            {t("trip.trafficSections", {
              count: section.data.sections.length,
              minutes: formatNumber(
                Math.round(section.data.sections.reduce((sum, s) => sum + s.delayS, 0) / 60),
              ),
            })}
          </p>
          {/* Route bar with slow sections marked */}
          <div
            className="relative mb-3 h-2.5 overflow-hidden rounded-full bg-emerald-200 dark:bg-emerald-900"
            role="presentation"
          >
            {section.data.sections.map((s) => (
              <span
                key={`${s.startIndex}-${s.endIndex}`}
                className={cx("absolute top-0 h-full", SEVERITY_BAR[s.severity])}
                style={{
                  insetInlineStart: `${(s.distanceAlongM / Math.max(1, totalM)) * 100}%`,
                  width: `${Math.max(0.8, (s.lengthM / Math.max(1, totalM)) * 100)}%`,
                }}
              />
            ))}
          </div>
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {section.data.sections.map((s) => (
              <li
                key={`${s.startIndex}-${s.endIndex}-row`}
                className="flex items-center justify-between gap-2 py-1.5"
              >
                <span>
                  <span
                    className={cx(
                      "me-1.5 inline-block size-2 rounded-full align-middle",
                      SEVERITY_BAR[s.severity],
                    )}
                  />
                  <span className="font-medium">{t(`trip.category.${s.category}`)}</span>
                  <span className="text-slate-500">
                    {" "}
                    ·{" "}
                    {t("trip.sectionAt", {
                      km: formatNumber(Math.round(s.distanceAlongM / 1000)),
                      length: formatDistance(s.lengthM),
                    })}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-slate-500 tabular-nums">
                  {s.effectiveSpeedKmh !== null
                    ? `${t("trip.effectiveSpeed", { speed: formatNumber(s.effectiveSpeedKmh) })} · `
                    : ""}
                  {t("units.minutes", { value: formatNumber(Math.round(s.delayS / 60)) })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : section.data.samples.length > 0 ? (
        <div data-testid="trip-traffic">
          <p className="mb-2 text-sm text-slate-500">
            {t("trip.trafficSampled", { count: section.data.samples.length })}
          </p>
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {section.data.samples.map((s) => (
              <li key={s.distanceAlongM} className="flex items-center justify-between gap-2 py-1.5">
                <span>
                  <span className="text-slate-500">
                    {t("trip.atKm", { km: formatNumber(Math.round(s.distanceAlongM / 1000)) })}
                  </span>
                  {s.roadName ? (
                    <span className="text-slate-600 dark:text-slate-400"> · {s.roadName}</span>
                  ) : null}
                </span>
                <span className={cx("font-medium", LEVEL_TEXT[s.flow.level])}>
                  {t(`traffic.level.${s.flow.level}`)}
                  {s.flow.currentSpeedKmh !== null ? (
                    <span className="text-xs font-normal text-slate-500">
                      {" "}
                      · {t("trip.effectiveSpeed", { speed: formatNumber(s.flow.currentSpeedKmh) })}
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-emerald-700 dark:text-emerald-400" data-testid="trip-traffic">
          {t("trip.trafficClear")}
        </p>
      )}
    </Card>
  );
}
