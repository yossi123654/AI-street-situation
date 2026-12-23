"use client";

import { IncidentsCard } from "@/components/IncidentsCard";
import { ParkingCard } from "@/components/ParkingCard";
import { CamerasAlongCard } from "@/components/trip/CamerasAlongCard";
import { StopsCard } from "@/components/trip/StopsCard";
import { TrafficAlongCard } from "@/components/trip/TrafficAlongCard";
import { WeatherAlongCard } from "@/components/trip/WeatherAlongCard";
import { useI18n } from "@/i18n/I18nProvider";
import type { Section, TripReport, TripStop } from "@/lib/types";

/** All trip cards below the overview. */
export function TripDetails({
  report,
  stops,
  stopsLoading,
  selectedStopId,
  onSelectStop,
  parkingRadiusM,
  selectedParkingId,
  onSelectParking,
  selectedCameraId,
  onSelectCamera,
  aiEnabled,
}: {
  report: TripReport | undefined;
  stops: Section<TripStop[]> | undefined;
  stopsLoading: boolean;
  selectedStopId: string | null;
  onSelectStop: (id: string) => void;
  parkingRadiusM: number;
  selectedParkingId: string | null;
  onSelectParking: (id: string) => void;
  selectedCameraId: string | null;
  onSelectCamera: (id: string) => void;
  aiEnabled: boolean;
}) {
  const { t } = useI18n();
  const totalM = report?.route.status === "ok" ? report.route.data.distanceM : 0;
  return (
    <>
      <CamerasAlongCard
        section={report?.cameras}
        departureIsNow={report?.departureIsNow ?? true}
        selectedId={selectedCameraId}
        onSelect={onSelectCamera}
        aiEnabled={aiEnabled}
      />
      <WeatherAlongCard section={report?.weatherAlong} />
      <TrafficAlongCard section={report?.trafficAlong} totalM={totalM} />
      <IncidentsCard section={report?.incidents} along />
      <StopsCard
        section={stops}
        loading={stopsLoading}
        selectedId={selectedStopId}
        onSelect={onSelectStop}
      />
      <ParkingCard
        section={report?.destinationParking}
        loading={!report}
        radiusM={parkingRadiusM}
        selectedId={selectedParkingId}
        onSelect={onSelectParking}
        title={t("trip.parkingTitle")}
      />
    </>
  );
}
