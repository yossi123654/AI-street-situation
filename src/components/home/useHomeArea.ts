"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import { apiGet } from "@/lib/apiClient";
import { roundToArea } from "@/lib/geo";
import { areaForTimeZone, browserTimeZone } from "@/lib/timezoneAreas";
import type { LatLon, Place } from "@/lib/types";

type AreaSource = "precise" | "timezone" | "default";

interface HomeArea extends LatLon {
  source: AreaSource;
  label?: string;
}

const noopSubscribe = () => () => undefined;

const GEOLOCATION_OPTIONS = {
  enableHighAccuracy: false,
  timeout: 10_000,
  maximumAge: 10 * 60_000,
};

/** Rounded in the browser: the exact location is never sent to the server. */
const toArea = ({ coords }: GeolocationPosition) =>
  roundToArea({ lat: coords.latitude, lon: coords.longitude });

/**
 * Where "your area" is: the precise location when the visitor has already
 * allowed it (or asks for it), otherwise a city picked from the browser's
 * time zone, otherwise the map's default centre. Never prompts on its own.
 */
export function useHomeArea(defaultCenter: [number, number]) {
  const { locale } = useI18n();
  const timeZone = useSyncExternalStore(noopSubscribe, browserTimeZone, () => undefined);
  const [precise, setPrecise] = useState<LatLon | null>(null);
  const [preciseLabel, setPreciseLabel] = useState<string | undefined>(undefined);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState(false);

  const locate = () => {
    if (!("geolocation" in navigator)) {
      setGeoError(true);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        setGeoError(false);
        setPrecise(toArea(position));
      },
      () => {
        setLocating(false);
        setGeoError(true);
      },
      GEOLOCATION_OPTIONS,
    );
  };

  // Use the precise location only when permission was already granted earlier.
  useEffect(() => {
    let cancelled = false;
    navigator.permissions
      ?.query({ name: "geolocation" as PermissionName })
      .then((status) => {
        if (cancelled || status.state !== "granted") return;
        navigator.geolocation.getCurrentPosition(
          (position) => {
            if (cancelled) return;
            setPrecise(toArea(position));
          },
          () => undefined,
          GEOLOCATION_OPTIONS,
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // A readable name for the precise location (rounded to ~1 km).
  useEffect(() => {
    if (!precise) return;
    const controller = new AbortController();
    apiGet<{ place: Place | null }>(
      `/api/reverse?lat=${precise.lat}&lon=${precise.lon}&lang=${locale}`,
      { signal: controller.signal },
    )
      .then(({ place }) => setPreciseLabel(place?.label))
      .catch(() => undefined);
    return () => controller.abort();
  }, [precise, locale]);

  const zoneArea = areaForTimeZone(timeZone);
  const area: HomeArea = precise
    ? { ...precise, source: "precise", label: preciseLabel }
    : zoneArea
      ? {
          lat: zoneArea.lat,
          lon: zoneArea.lon,
          source: "timezone",
          label: `${zoneArea.city[locale]}, ${zoneArea.region[locale]}`,
        }
      : { lat: defaultCenter[0], lon: defaultCenter[1], source: "default" };
  return { area, locate, locating, geoError };
}
