"use client";

import { CloudIcon } from "@/components/icons";
import { Card, CardSkeleton, SectionUnavailable } from "@/components/ui";
import { useI18n } from "@/i18n/I18nProvider";
import type { RoutePointWeather, Section } from "@/lib/types";
import { describeWeatherCode } from "@/lib/weatherCodes";

/** Weather at each sampled point, as a horizontal timeline. */
export function WeatherAlongCard({
  section,
}: {
  section: Section<RoutePointWeather[]> | undefined;
}) {
  const { t, formatNumber, formatClock } = useI18n();
  return (
    <Card id="trip-weather" title={t("trip.weatherTitle")} icon={<CloudIcon />}>
      {!section ? (
        <CardSkeleton />
      ) : section.status !== "ok" ? (
        <SectionUnavailable section={section} />
      ) : (
        <div data-testid="trip-weather">
          <ol className="flex gap-2 overflow-x-auto pb-2">
            {section.data.map((p) => {
              const { key, emoji } = describeWeatherCode(p.weatherCode, p.isDay);
              return (
                <li
                  key={p.distanceAlongM}
                  className="flex min-w-[6.5rem] shrink-0 flex-col items-center rounded-xl border border-slate-200 px-2 py-2 text-center dark:border-slate-800"
                >
                  <span className="text-xs text-slate-500">
                    {t("trip.atKm", { km: formatNumber(Math.round(p.distanceAlongM / 1000)) })}
                  </span>
                  <span className="text-2xl" aria-hidden="true">
                    {emoji}
                  </span>
                  <span className="text-lg font-semibold tabular-nums">
                    {p.temperatureC === null ? "—" : `${formatNumber(Math.round(p.temperatureC))}°`}
                  </span>
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    {t(`wmo.${key}`)}
                  </span>
                  {p.precipitationMm ? (
                    <span className="text-xs text-sky-700 dark:text-sky-400">
                      {t("units.mm", { value: formatNumber(p.precipitationMm) })}
                    </span>
                  ) : null}
                  <span className="mt-1 text-[11px] text-slate-500">
                    {formatClock(p.forecastFor)} ·{" "}
                    {p.kind === "current" ? t("trip.current") : t("trip.forecast")}
                  </span>
                  {p.roadName ? (
                    <span
                      className="mt-0.5 max-w-full truncate text-[11px] text-slate-400"
                      title={p.roadName}
                    >
                      {p.roadName}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ol>
          <p className="mt-1 text-xs text-slate-500">{t("trip.weatherHint")}</p>
        </div>
      )}
    </Card>
  );
}
