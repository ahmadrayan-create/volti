import { useMemo, useState } from 'react';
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
  compact?: boolean;
}

interface SectorNode {
  key: string;
  label: string;
  x: number;
  y: number;
  feederCode: string;
}

const MULTAN_SECTORS: SectorNode[] = [
  { key: 'Northern Bypass', label: 'Northern Bypass', x: 268, y: 42, feederCode: 'MEPCO-F14' },
  { key: 'Buch Villas', label: 'Buch Villas', x: 382, y: 80, feederCode: 'MEPCO-F08' },
  { key: 'Gate 2', label: 'Gate 2', x: 256, y: 128, feederCode: 'MEPCO-F14' },
  { key: 'Gate 1', label: 'AU Gate 1', x: 192, y: 148, feederCode: 'MEPCO-F14' },
  { key: 'Bosan Road', label: 'Bosan Road', x: 136, y: 194, feederCode: 'MEPCO-F14' },
  { key: 'Gulgasht', label: 'Gulgasht', x: 78, y: 242, feederCode: 'MEPCO-F08' },
];

function resolveSectorCoords(zone: string | null | undefined): { x: number; y: number; label: string } {
  const normalized = (zone ?? '').toLowerCase();
  const match = MULTAN_SECTORS.find(
    (s) =>
      normalized.includes(s.key.toLowerCase()) ||
      (s.key === 'Gate 1' && (normalized.includes('air university') || normalized.includes('multan'))),
  );
  return match ?? { x: 192, y: 148, label: 'AU Gate 1' };
}

export function MicroGridRadar({
  hosts,
  feeders,
  sessions,
  logs,
  riderZone,
  riderRangeKm,
  selectedHostId,
  compact = false,
}: MicroGridRadarProps) {
  const { t } = useVoltiPreferences();
  const [inspectedHostId, setInspectedHostId] = useState<string | null>(null);

  const feederMap = useMemo(
    () => new Map(feeders.map((f) => [f.feeder_code, f])),
    [feeders],
  );

  // Filter Multan hosts for the Multan 6-sector SVG radar
  const multanHosts = useMemo(() => {
    const inMultan = hosts.filter((h) => h.city.toLowerCase() === 'multan');
    const seenZones = new Map<string, number>();
    return inMultan.map((host) => {
      const base = resolveSectorCoords(host.zone_area);
      const count = seenZones.get(host.zone_area) ?? 0;
      seenZones.set(host.zone_area, count + 1);
      const offsetX = count * 14;
      const offsetY = count * -10;
      return {
        host,
        x: base.x + offsetX,
        y: base.y + offsetY,
      };
    });
  }, [hosts]);

  // Derive real autonomous reroute arc strictly from the latest trigger_autonomous_reroute log
  const activeRerouteArc = useMemo(() => {
    const rerouteLog = [...logs]
      .reverse()
      .find(
        (l) =>
          l.agent_name === 'agent_3_escrow_guardian' &&
          l.tool_called === 'trigger_autonomous_reroute' &&
          typeof l.decision_output?.new_host_id === 'string' &&
          typeof l.decision_output?.old_session_id === 'string',
      );

    if (!rerouteLog) return null;

    const oldSessionId = String(rerouteLog.decision_output.old_session_id);
    const newHostId = String(rerouteLog.decision_output.new_host_id);
    const oldSession = sessions.find((s) => s.id === oldSessionId);
    const fromPin =
      multanHosts.find((m) => m.host.id === oldSession?.host_id) ??
      multanHosts.find(
        (m) =>
          m.host.inverter_type === 'grid_tied' &&
          feederMap.get(m.host.feeder_code)?.current_status === 'outage',
      );
    const toPin = multanHosts.find((m) => m.host.id === newHostId);

    if (!fromPin || !toPin || fromPin.host.id === toPin.host.id) {
      return null;
    }

    const midX = (fromPin.x + toPin.x) / 2;
    const midY = Math.min(fromPin.y, toPin.y) - 34;

    return {
      from: fromPin,
      to: toPin,
      pathD: `M ${fromPin.x} ${fromPin.y} Q ${midX} ${midY} ${toPin.x} ${toPin.y}`,
    };
  }, [feederMap, logs, multanHosts, sessions]);

  // Feeder outage pulse zones (driven by live disco_feeders status)
  const outageZones = useMemo(() => {
    const zones: Array<{ feederCode: string; x: number; y: number }> = [];
    const f08 = feederMap.get('MEPCO-F08');
    if (f08?.current_status === 'outage') {
      zones.push({ feederCode: 'MEPCO-F08', x: 78, y: 242 });
    }
    const f14 = feederMap.get('MEPCO-F14');
    if (f14?.current_status === 'outage') {
      zones.push({ feederCode: 'MEPCO-F14', x: 136, y: 194 });
    }
    return zones;
  }, [feederMap]);

  const showRider = Boolean(riderZone || typeof riderRangeKm === 'number');
  const riderCoords = resolveSectorCoords(riderZone ?? 'Gate 1');
  const effectiveRangeKm = riderRangeKm ?? 8.0;
  const riderRingRadius = Math.max(20, Math.min(110, effectiveRangeKm * 3.8));

  const inspectedHost =
    multanHosts.find((m) => m.host.id === (inspectedHostId ?? selectedHostId))?.host ??
    null;

  return (
    <div
      className={`rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] ${
        compact ? 'p-3.5' : 'p-4'
      } space-y-3`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-[var(--volti-ink)]">
            {t.radarTitle}
          </h3>
          {!compact && (
            <p className="text-[11px] text-[var(--volti-ink-muted)]">
              {t.radarSubtitle}
            </p>
          )}
        </div>
        <span className="font-mono-tabular text-[11px] font-semibold text-[var(--volti-ink-muted)]">
          MEPCO-F14 / MEPCO-F08
        </span>
      </div>

      <div className="relative overflow-hidden rounded-lg border border-[var(--volti-border)] bg-[#070b11] text-slate-200">
        <svg
          viewBox="0 0 460 280"
          className={compact ? 'h-48 w-full' : 'h-64 w-full'}
          role="img"
          aria-label="Multan Micro-Grid Radar showing 6 sectors, host pins, feeder outage wave, and autonomous reroute arc"
        >
          <defs>
            <marker
              id="volti-reroute-arrow"
              markerWidth="7"
              markerHeight="7"
              refX="6"
              refY="3.5"
              orient="auto"
            >
              <polygon points="0 0, 7 3.5, 0 7" fill="#10b981" />
            </marker>
          </defs>

          {/* Subtle coordinate grid */}
          {[70, 140, 210].map((y) => (
            <line
              key={`h-${y}`}
              x1="0"
              y1={y}
              x2="460"
              y2={y}
              stroke="#1e293b"
              strokeWidth="0.8"
            />
          ))}
          {[115, 230, 345].map((x) => (
            <line
              key={`v-${x}`}
              x1={x}
              y1="0"
              x2={x}
              y2="280"
              stroke="#1e293b"
              strokeWidth="0.8"
            />
          ))}

          {/* Multan arterial corridor (Gulgasht -> Bosan Road -> Gate 1 -> Gate 2 -> Northern Bypass -> Buch Villas) */}
          <polyline
            points="78,242 136,194 192,148 256,128 268,42 382,80"
            fill="none"
            stroke="#334155"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Expanding crimson radar wave on active feeder outages */}
          {outageZones.map((zone) => (
            <g key={`wave-${zone.feederCode}`}>
              <circle
                cx={zone.x}
                cy={zone.y}
                r="24"
                fill="none"
                stroke="#ef4444"
                strokeWidth="2"
                opacity="0.7"
              >
                <animate
                  attributeName="r"
                  values="12;64"
                  dur="2.2s"
                  repeatCount="indefinite"
                />
                <animate
                  attributeName="opacity"
                  values="0.85;0"
                  dur="2.2s"
                  repeatCount="indefinite"
                />
              </circle>
              <circle
                cx={zone.x}
                cy={zone.y}
                r="18"
                fill="#ef4444"
                fillOpacity="0.14"
              />
            </g>
          ))}

          {/* Rider range ring & pin (driven by estimate_remaining_range) */}
          {showRider && (
            <g>
              <circle
                cx={riderCoords.x}
                cy={riderCoords.y}
                r={riderRingRadius}
                fill="#38bdf8"
                fillOpacity="0.08"
                stroke="#38bdf8"
                strokeWidth="1.25"
                strokeDasharray="4 4"
              />
              <circle
                cx={riderCoords.x}
                cy={riderCoords.y}
                r="5.5"
                fill="#38bdf8"
                stroke="#070b11"
                strokeWidth="1.5"
              />
              <text
                x={riderCoords.x}
                y={riderCoords.y - 10}
                textAnchor="middle"
                fill="#7dd3fc"
                fontSize="9.5"
                fontWeight="700"
              >
                {t.radarRiderPin} ({effectiveRangeKm.toFixed(1)} km)
              </text>
            </g>
          )}

          {/* Real autonomous reroute arc (driven strictly by Agent 3 trigger_autonomous_reroute) */}
          {activeRerouteArc && (
            <path
              d={activeRerouteArc.pathD}
              fill="none"
              stroke="#10b981"
              strokeWidth="2.4"
              strokeDasharray="6 4"
              markerEnd="url(#volti-reroute-arrow)"
            />
          )}

          {/* Sector labels */}
          {MULTAN_SECTORS.map((sec) => (
            <text
              key={sec.key}
              x={sec.x}
              y={sec.y + 18}
              textAnchor="middle"
              fill="#94a3b8"
              fontSize="9.5"
              fontWeight="600"
            >
              {sec.label}
            </text>
          ))}

          {/* Solar Host pins color-coded by inverter + live feeder status */}
          {multanHosts.map(({ host, x, y }) => {
            const feederStatus = feederMap.get(host.feeder_code)?.current_status ?? 'online';
            const isHybrid = host.inverter_type === 'hybrid_storage';
            const isGridOutage = !isHybrid && feederStatus === 'outage';
            const isSelected = host.id === selectedHostId || host.id === inspectedHostId;

            const fill = isHybrid
              ? '#10b981'
              : isGridOutage
                ? '#ef4444'
                : '#f59e0b';

            return (
              <g
                key={host.id}
                role="button"
                tabIndex={0}
                aria-label={`${host.host_name} (${host.inverter_type}, feeder ${feederStatus})`}
                onClick={() => setInspectedHostId(host.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setInspectedHostId(host.id);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                {isHybrid && (
                  <circle
                    cx={x}
                    cy={y}
                    r="11"
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="1.4"
                    opacity="0.65"
                  >
                    <animate
                      attributeName="r"
                      values="7;14"
                      dur="2s"
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="opacity"
                      values="0.8;0"
                      dur="2s"
                      repeatCount="indefinite"
                    />
                  </circle>
                )}

                {isGridOutage && (
                  <circle
                    cx={x}
                    cy={y}
                    r="12"
                    fill="none"
                    stroke="#ef4444"
                    strokeWidth="2"
                  >
                    <animate
                      attributeName="opacity"
                      values="1;0.15;1"
                      dur="0.8s"
                      repeatCount="indefinite"
                    />
                  </circle>
                )}

                <circle
                  cx={x}
                  cy={y}
                  r={isSelected ? 7.5 : 6}
                  fill={fill}
                  stroke={isSelected ? '#ffffff' : '#070b11'}
                  strokeWidth={isSelected ? 2 : 1.5}
                />
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legend & Real Reroute Status */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--volti-ink-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" aria-hidden="true" />
            <span>{t.radarHybridLegend}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" aria-hidden="true" />
            <span>{t.radarGridTiedLegend}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500" aria-hidden="true" />
            <span>{t.radarOutageLegend}</span>
          </span>
          {activeRerouteArc && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--volti-emerald)]">
              <span>- - {t.radarRerouteArcLegend}</span>
            </span>
          )}
        </div>

        <span className="font-mono-tabular text-[11px]">
          {activeRerouteArc
            ? `${t.radarActiveReroutePrefix} ${activeRerouteArc.from.host.zone_area} → ${activeRerouteArc.to.host.zone_area}`
            : inspectedHost
              ? `${inspectedHost.host_name} · Rs ${inspectedHost.price_per_kwh_pkr}/kWh`
              : t.radarNoRerouteYet}
        </span>
      </div>
    </div>
  );
}
