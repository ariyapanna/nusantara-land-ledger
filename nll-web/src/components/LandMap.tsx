"use client";

import React, { useEffect } from "react";
import {
  MapContainer,
  TileLayer,
  Polygon,
  Polyline,
  CircleMarker,
  Popup,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import type { LatLngBoundsExpression, LatLngExpression } from "leaflet";
import type { CertificateDTO, PointDTO } from "@/types/land";

export interface LandMapProps {
  certificates: CertificateDTO[];
  draftPoints?: PointDTO[];
  draftLabel?: string;
  interactive?: boolean;
  onAddPoint?: (point: PointDTO) => void;
  fitTrigger?: number;
  heightClass?: string;
}

const DEFAULT_CENTER: [number, number] = [-6.2493, 106.6107];
const DEFAULT_ZOOM = 17;

function MapClickHandler({
  interactive,
  onAddPoint,
}: {
  interactive?: boolean;
  onAddPoint?: (point: PointDTO) => void;
}) {
  useMapEvents({
    click(e) {
      if (interactive && onAddPoint) {
        onAddPoint({
          lat: Number(e.latlng.lat.toFixed(6)),
          lng: Number(e.latlng.lng.toFixed(6)),
        });
      }
    },
  });
  return null;
}

function FitBoundsController({
  certificates,
  draftPoints,
  fitTrigger,
}: {
  certificates: CertificateDTO[];
  draftPoints?: PointDTO[];
  fitTrigger?: number;
}) {
  const map = useMap();

  useEffect(() => {
    const points: [number, number][] = [];
    for (const c of certificates) {
      if (c.polygon && c.polygon.length >= 3) {
        for (const p of c.polygon) {
          points.push([p.lat, p.lng]);
        }
      } else {
        points.push([c.area.minLat, c.area.minLng]);
        points.push([c.area.maxLat, c.area.maxLng]);
      }
    }
    if (draftPoints && draftPoints.length >= 1) {
      for (const p of draftPoints) {
        if (Number.isFinite(p.lat) && Number.isFinite(p.lng)) {
          points.push([p.lat, p.lng]);
        }
      }
    }

    if (points.length >= 2) {
      map.fitBounds(points as LatLngBoundsExpression, {
        padding: [42, 42],
        maxZoom: 18,
      });
    }
    // Only auto-fit when fitTrigger or registered certificates count changes (avoid jumping during click-to-draw)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, fitTrigger, certificates.length]);

  return null;
}

function getParcelColor(cert: CertificateDTO): { stroke: string; fill: string; statusText: string } {
  if (cert.isDisputed) {
    return { stroke: "#dc2626", fill: "#ef4444", statusText: "SENGKETA (Diblokir MA/PTUN)" };
  }
  if (cert.isMortgaged) {
    return { stroke: "#d97706", fill: "#f59e0b", statusText: "DIAGUNKAN (Hak Tanggungan)" };
  }
  return { stroke: "#15803d", fill: "#22c55e", statusText: "AKTIF / BERSIH" };
}

export default function LandMap({
  certificates,
  draftPoints = [],
  draftLabel = "Preview Poligon Input",
  interactive = false,
  onAddPoint,
  fitTrigger = 0,
  heightClass = "h-[480px]",
}: LandMapProps) {
  const validDraftPoints = draftPoints.filter(
    (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng)
  );
  const draftLatLngs: LatLngExpression[] = validDraftPoints.map((p) => [p.lat, p.lng]);

  return (
    <div className="space-y-2">
      <div
        className={`w-full ${heightClass} rounded-xl overflow-hidden border border-slate-200 shadow-inner bg-slate-100 ${
          interactive ? "cursor-crosshair" : ""
        }`}
      >
        <MapContainer
          center={DEFAULT_CENTER}
          zoom={DEFAULT_ZOOM}
          scrollWheelZoom={true}
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <MapClickHandler interactive={interactive} onAddPoint={onAddPoint} />
          <FitBoundsController
            certificates={certificates}
            draftPoints={validDraftPoints}
            fitTrigger={fitTrigger}
          />

          {/* Registered On-Chain Polygons */}
          {certificates.map((cert) => {
            const color = getParcelColor(cert);
            const positions: LatLngExpression[] =
              cert.polygon && cert.polygon.length >= 3
                ? cert.polygon.map((p) => [p.lat, p.lng])
                : [
                    [cert.area.minLat, cert.area.minLng],
                    [cert.area.minLat, cert.area.maxLng],
                    [cert.area.maxLat, cert.area.maxLng],
                    [cert.area.maxLat, cert.area.minLng],
                  ];

            return (
              <Polygon
                key={cert.nib}
                positions={positions}
                pathOptions={{
                  color: color.stroke,
                  fillColor: color.fill,
                  fillOpacity: 0.36,
                  weight: 2.5,
                }}
              >
                <Tooltip sticky direction="top">
                  <div className="text-xs font-medium">
                    <span className="font-bold">{cert.nib}</span> — {cert.ownerName} ({positions.length} titik)
                  </div>
                </Tooltip>
                <Popup>
                  <div className="text-xs space-y-1 min-w-[220px]">
                    <div className="font-bold text-slate-900 text-sm">{cert.nib}</div>
                    <div>
                      <span className="text-slate-500">Pemilik:</span>{" "}
                      <span className="font-semibold">{cert.ownerName}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">Status:</span>{" "}
                      <span className="font-semibold">{color.statusText}</span>
                    </div>
                    {cert.isMortgaged && cert.mortgagedToLabel && (
                      <div>
                        <span className="text-slate-500">Pemegang Agunan:</span>{" "}
                        <span className="font-semibold text-amber-700">{cert.mortgagedToLabel}</span>
                      </div>
                    )}
                    <div className="pt-1 border-t border-slate-200 text-[11px] text-slate-600">
                      Bentuk: <span className="font-semibold">Poligon ({positions.length} titik sudut)</span>
                    </div>
                    <div className="font-mono text-[10px] text-slate-500 truncate">
                      SHA-256: {cert.pdfHash.slice(0, 22)}...
                    </div>
                  </div>
                </Popup>
              </Polygon>
            );
          })}

          {/* Draft Polygon / Polyline Preview */}
          {draftLatLngs.length === 2 && (
            <Polyline
              positions={draftLatLngs}
              pathOptions={{
                color: "#2563eb",
                weight: 2.5,
                dashArray: "6 6",
              }}
            />
          )}

          {draftLatLngs.length >= 3 && (
            <Polygon
              positions={draftLatLngs}
              pathOptions={{
                color: "#2563eb",
                fillColor: "#3b82f6",
                fillOpacity: 0.22,
                weight: 2.5,
                dashArray: "6 6",
              }}
            >
              <Tooltip permanent direction="center" className="text-xs font-semibold">
                {draftLabel} ({draftLatLngs.length} titik)
              </Tooltip>
            </Polygon>
          )}

          {/* Numbered Vertex Markers for Draft Polygon */}
          {validDraftPoints.map((pt, idx) => (
            <CircleMarker
              key={`${idx}-${pt.lat}-${pt.lng}`}
              center={[pt.lat, pt.lng]}
              radius={5.5}
              pathOptions={{
                color: "#1d4ed8",
                fillColor: "#ffffff",
                fillOpacity: 1,
                weight: 2.5,
              }}
            >
              <Tooltip permanent direction="top" offset={[0, -6]} className="text-[10px] font-mono font-bold">
                T{idx + 1}
              </Tooltip>
            </CircleMarker>
          ))}
        </MapContainer>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 px-1">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-emerald-500/50 border border-emerald-700 inline-block" />
          Aktif / Bersih
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-amber-500/50 border border-amber-700 inline-block" />
          Diagunkan (Bank)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-rose-500/50 border border-rose-700 inline-block" />
          Sengketa (MA/PTUN)
        </span>
        {interactive && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-blue-500/25 border border-dashed border-blue-600 inline-block" />
            Draft Poligon (Klik peta untuk menambah titik T1..T20)
          </span>
        )}
      </div>
    </div>
  );
}
