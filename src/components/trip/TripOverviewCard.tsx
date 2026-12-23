"use client";

import { ClockIcon, RouteIcon, SparkIcon } from "@/components/icons";
import type { SummaryState } from "@/components/SummaryCard";
import { Card, CardSkeleton, Notice, SectionUnavailable, Spinner, cx } from "@/components/ui";
import { useI18n } from "@/i18n/I18nProvider";
import type { Confidence, TripReport } from "@/lib/types";

const CONFIDENCE_STYLE: Record<Confidence, string> = {
  high: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  medium: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  low: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

/** Overview: distance, time, ETA, traffic delay and the main roads. */
export function TripOverviewCard({
  report,
  summary,
}: {
  report: TripReport | undefined;
  summary: SummaryState;
}) {
  const { t, formatDistance, formatDuration, formatClock, formatNumber, formatTime } = useI18n();
  if (!report) {
    return (
      <Card id="trip-overview" title={t("trip.overview")} icon={<RouteIcon />}>
        <CardSkeleton />
      </Card>
    );
  }
  const route = report.route;
  return (
    <Card
      id="trip-overview"
      title={t("trip.overview")}
      icon={<RouteIcon />}
      actions={
        <span
          className={cx(
            "rounded-full px-2.5 py-0.5 text-xs font-medium",
            CONFIDENCE_STYLE[report.confidence],
          )}
          data-testid="trip-confidence"
        >
          {t("confidence.label")}: {t(`confidence.${report.confidence}`)}
        </span>
      }
      className="border-brand-100 bg-gradient-to-b from-brand-50/60 to-white dark:border-slate-800 dark:from-slate-900 dark:to-slate-900"
    >
      {route.status !== "ok" ? (
        <SectionUnavailable section={route} />
      ) : (
        <div className="space-y-4" data-testid="trip-overview">
          <dl className="grid grid-cols-3 gap-3 text-center">
            {[
              [t("trip.distance"), formatDistance(route.data.distanceM)],
              [t("trip.duration"), formatDuration(route.data.durationS)],
              [
                t("trip.eta"),
                formatClock(
                  new Date(
                    Date.parse(report.departureTime) + route.data.durationS * 1000,
                  ).toISOString(),
                ),
              ],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl bg-white px-2 py-2.5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
              >
                <dt className="text-xs text-slate-500">{label}</dt>
                <dd className="text-xl font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <ClockIcon className="text-slate-400" />
            <span className="text-slate-600 dark:text-slate-400" data-testid="trip-departure">
              {report.departureIsNow
                ? t("trip.departNow")
                : t("trip.departAt", { time: formatTime(report.departureTime) })}
              .
            </span>
            {route.data.trafficAware ? (
              <>
                <span className="font-medium text-emerald-700 dark:text-emerald-400">
                  {route.data.trafficKind === "predicted"
                    ? t("trip.withPredictedTraffic")
                    : t("trip.withTraffic")}
                  .
                </span>
                <span className="text-slate-600 dark:text-slate-400">
                  {route.data.trafficDelayS && route.data.trafficDelayS >= 120
                    ? t(
                        route.data.trafficKind === "predicted"
                          ? "trip.predictedDelay"
                          : "trip.delay",
                        {
                          minutes: formatNumber(Math.round(route.data.trafficDelayS / 60)),
                        },
                      )
                    : t("trip.noDelay")}
                </span>
              </>
            ) : (
              <span className="text-amber-800 dark:text-amber-300">
                {t("trip.withoutTraffic")}.
              </span>
            )}
          </p>
          {route.data.roads.length > 0 ? (
            <p className="text-sm">
              <span className="text-slate-500">{t("trip.via")}: </span>
              {route.data.steps.map((step, i) => (
                <span key={`${step.name}-${i}`}>
                  {i > 0 ? <span className="text-slate-400"> › </span> : null}
                  <span className="font-medium">{step.name}</span>
                  <span className="text-xs text-slate-500">
                    {" "}
                    ({formatDistance(step.distanceM)})
                  </span>
                </span>
              ))}
            </p>
          ) : null}
          <p className="text-xs text-slate-500">
            {t("trip.routeBy", { provider: route.data.source.name })} ·{" "}
            {route.data.source.attribution} ·{" "}
            <a
              href="https://www.openstreetmap.org/fixthemap"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              {t("trip.fixMap")}
            </a>
          </p>

          <div data-testid="trip-ai-summary">
            {summary.status === "loading" ? (
              <p className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <Spinner /> {t("trip.generating")}
              </p>
            ) : summary.status === "ok" ? (
              <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
                <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold">
                  <SparkIcon className="text-brand-600" /> {t("trip.summaryTitle")}
                </p>
                <p className="text-[15px] leading-relaxed">{summary.data.text}</p>
                <p className="mt-2 text-xs text-slate-500">
                  {t("summary.generatedBy", {
                    provider: summary.data.provider.name,
                    model: summary.data.provider.model,
                  })}
                </p>
              </div>
            ) : summary.status === "not_configured" ? (
              <Notice>
                <p>{t("summary.notConfigured")}</p>
                <p className="mt-1 text-xs opacity-80">{t("summary.notConfiguredHint")}</p>
              </Notice>
            ) : summary.status === "error" ? (
              <Notice tone="warning">{t("summary.error")}</Notice>
            ) : null}
          </div>

          {report.missing.length > 0 ? (
            <ul className="flex flex-wrap gap-2 text-xs" data-testid="trip-missing">
              {report.missing.map((code) => (
                <li
                  key={code}
                  className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                >
                  {t(`trip.missing.${code}`)}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </Card>
  );
}
