import { useMemo } from 'react';
import type {
  AgentExecutionLog,
  DiscoFeeder,
  EscrowSession,
  SolarHostWithFeeder,
} from '../../lib/types';
import { useVoltiPreferences } from '../contexts/VoltiPreferencesContext';

interface MicroGridRadarProps {
  hosts: SolarHostWithFeeder[];
  feeders: DiscoFeeder[];
  sessions: EscrowSession[];
  logs: AgentExecutionLog[];
  riderZone?: string | null;
  riderRangeKm?: number | null;
  selectedHostId?: string | null;
}

const MULTAN_BOUNDS = {
  minLat: 30.185,
  maxLat: 30.278,
  minLng: 71.43,
  maxLng: 71.54,
};

function projectToSvg(lat: number, lng: number): { x: number; y: number } {
  const xNorm =
    (lng - MULTAN_BOUNDS.minLng) / (MULTAN_BOUNDS.maxLng - MULTAN_BOUNDS.minLng);
  const yNorm =
    1 - (lat - MULTAN_BOUNDS.minLat) / (MULTAN_BOUNDS.maxLat - MULTAN_BOUNDS.minLat);
  return {
    x: Math.round(48 + Math.max(0, Math.min(1, xNorm)) * 424),
    y: Math.round(36 + Math.max(0, Math.min(1, yNorm)) * 208),
  };
}

export function MicroGridRadar({
  hosts,
  feeders,
  sessions,
  riderZone,
  riderRangeKm,
  selectedHostId,
}: MicroGridRadarProps) {
  const { t } = useVoltiPreferences();

  const multanHosts = useMemo(
    () => hosts.filter((h) => h.city === 'Multan'),
    [hosts],
  );

  const feederMap = useMemo(
    () => new Map(feeders.map((f) => [f.feeder_code, f])),
    [feeders],
  );

  const latestRerouted = useMemo(
    () => [...sessions].reverse().find((s) => s.status === 'rerouted'),
    [sessions],
  );
  const latestActiveAfterReroute = useMemo(
    () =>
      latestRerouted
        ? [...sessions]
            .reverse()
            .find((s) => s.status === 'active' && s.host_id !== latestRerouted.host_id)
        : undefined,
    [latestRerouted, sessions],
  );

  const originCoords = useMemo(() => {
    const z = (riderZone ?? '').toLowerCase();
    if (z.includes('gulgasht')) return projectToSvg(30.2248, 71.4829);
    if (z.includes('buch')) return projectToSvg(30.2682, 71.5318);
    if (z.includes('bosan')) return projectToSvg(30.2441, 71.4912);
    return projectToSvg(30.257, 71.497);
  }, [riderZone]);

  const rerouteFromHost = multanHosts.find(
    (h) => h.id === latestRerouted?.host_id,
  );
  const rerouteToHost = multanHosts.find(
    (h) => h.id === latestActiveAfterReroute?.host_id,
  );

  return (
    <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-[var(--volti-ink)]">
            {t.radarTitle}
          </h3>
          <p className="text-xs text-[var(--volti-ink-muted)]">
            {t.radarSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[var(--volti-ink-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--volti-sky)]" />
            {t.radarRiderBadge}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--volti-emerald)]" />
            Hybrid Safe
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--volti-amber)]" />
            Grid-Tied
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--volti-crimson)]" />
            {t.radarOutageBadge}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <div className="overflow-hidden rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface)] xl:col-span-7">
          <svg
            viewBox="0 0 520 280"
            role="img"
            aria-label="Multan Micro-Grid Spatial Radar showing numbered solar hosts and feeder states"
            className="h-56 w-full"
          >
            {/* Subtle coordinate grid */}
            <g stroke="currentColor" strokeOpacity="0.08" strokeWidth="1">
              {[70, 140, 210].map((y) => (
                <line key={`hy-${y}`} x1="0" y1={y} x2="520" y2={y} />
              ))}
              {[104, 208, 312, 416].map((x) => (
                <line key={`vx-${x}`} x1={x} y1="0" x2={x} y2="280" />
              ))}
            </g>

            {/* Rider remaining range ring */}
            <circle
              cx={originCoords.x}
              cy={originCoords.y}
              r={Math.min(115, Math.max(36, (riderRangeKm ?? 8) * 6))}
              fill="none"
              stroke="var(--volti-sky)"
              strokeOpacity="0.38"
              strokeDasharray="4 4"
              strokeWidth="1.5"
            />

            {/* Autonomous Reroute Arc when active */}
            {rerouteFromHost && rerouteToHost && (() => {
              const p1 = projectToSvg(rerouteFromHost.lat, rerouteFromHost.lng);
              const p2 = projectToSvg(rerouteToHost.lat, rerouteToHost.lng);
              const cx = (p1.x + p2.x) / 2;
              const cy = Math.min(p1.y, p2.y) - 34;
              return (
                <g>
                  <path
                    d={`M ${p1.x} ${p1.y} Q ${cx} ${cy} ${p2.x} ${p2.y}`}
                    fill="none"
                    stroke="var(--volti-crimson)"
                    strokeWidth="2.5"
                    strokeDasharray="6 4"
                  />
                  <text
                    x={cx}
                    y={Math.max(18, cy - 6)}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill="var(--volti-crimson)"
                  >
                    {t.radarRerouteBadge}
                  </text>
                </g>
              );
            })()}

            {/* Numbered Host nodes (collision-free) */}
            {multanHosts.map((host, idx) => {
              const pos = projectToSvg(host.lat, host.lng);
              const feeder = feederMap.get(host.feeder_code);
              const isOutage = feeder?.current_status === 'scheduled_outage';
              const isSelected = host.id === selectedHostId;
              const nodeColor =
                isOutage && host.inverter_type === 'grid_tied'
                  ? 'var(--volti-crimson)'
                  : host.inverter_type === 'hybrid_storage'
                    ? 'var(--volti-emerald)'
                    : 'var(--volti-amber)';
              // Stagger overlapping Air University cluster dots cleanly by ~14px when adjacent
              const overlapIndex = multanHosts
                .slice(0, idx)
                .filter((prev) => {
                  const p = projectToSvg(prev.lat, prev.lng);
                  return Math.hypot(p.x - pos.x, p.y - pos.y) < 20;
                }).length;
              const drawX = pos.x + (overlapIndex % 2 === 1 ? 14 : 0);
              const drawY = pos.y + (overlapIndex > 0 ? 14 : 0);

              return (
                <g key={host.id}>
                  {isSelected && (
                    <circle
                      cx={drawX}
                      cy={drawY}
                      r="16"
                      fill="none"
                      stroke="var(--volti-emerald)"
                      strokeWidth="2"
                    />
                  )}
                  <circle
                    cx={drawX}
                    cy={drawY}
                    r="11"
                    fill="var(--volti-surface)"
                    stroke={nodeColor}
                    strokeWidth={isSelected ? '2.5' : '2'}
                  />
                  <text
                    x={drawX}
                    y={drawY + 3.5}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="800"
                    fill={nodeColor}
                  >
                    {idx + 1}
                  </text>
                </g>
              );
            })}

            {/* Rider Origin marker (offset slightly left-up to stay clear of host pins) */}
            <g>
              <circle
                cx={originCoords.x - 16}
                cy={originCoords.y - 12}
                r="10"
                fill="var(--volti-sky)"
              />
              <text
                x={originCoords.x - 16}
                y={originCoords.y - 8.5}
                textAnchor="middle"
                fontSize="10"
                fontWeight="800"
                fill="#ffffff"
              >
                R
              </text>
              <text
                x={originCoords.x - 16}
                y={originCoords.y - 26}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="var(--volti-sky)"
              >
                {riderZone || 'Air University Multan'}
              </text>
            </g>
          </svg>
        </div>

        {/* Numbered Multan Host Legend (eliminates label crowding) */}
        <ol
          aria-label="Multan solar hosts radar legend"
          className="space-y-1.5 xl:col-span-5"
        >
          {multanHosts.map((host, idx) => {
            const feeder = feederMap.get(host.feeder_code);
            const isOutage = feeder?.current_status === 'scheduled_outage';
            const isSelected = host.id === selectedHostId;
            const statusText = isOutage
              ? 'Outage'
              : host.inverter_type === 'hybrid_storage'
                ? 'Hybrid'
                : 'Grid';
            const badgeColor =
              isOutage && host.inverter_type === 'grid_tied'
                ? 'border-[var(--volti-crimson)] text-[var(--volti-crimson)]'
                : host.inverter_type === 'hybrid_storage'
                  ? 'border-[var(--volti-emerald)] text-[var(--volti-emerald)]'
                  : 'border-[var(--volti-amber)] text-[var(--volti-amber)]';

            return (
              <li
                key={host.id}
                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                  isSelected
                    ? 'border-[var(--volti-emerald)] bg-[var(--volti-emerald)]/10'
                    : 'border-[var(--volti-border)] bg-[var(--volti-surface)]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border font-mono-tabular text-[11px] font-bold ${badgeColor}`}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[var(--volti-ink)]">
                      {host.zone_area}
                    </p>
                    <p className="truncate font-mono-tabular text-[11px] text-[var(--volti-ink-muted)]">
                      {host.feeder_code} · {statusText}
                    </p>
                  </div>
                </div>
                <span className="font-mono-tabular text-xs font-bold text-[var(--volti-ink)] whitespace-nowrap shrink-0">
                  Rs {host.price_per_kwh_pkr}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
