import type { DiscoFeeder, SolarHostWithFeeder } from '../../../lib/types';

interface HostPortalPlaceholderProps {
  hosts: SolarHostWithFeeder[];
  feeders: DiscoFeeder[];
  storageMode: 'supabase' | 'in_memory_fallback' | 'loading';
}

export function HostPortalPlaceholder({
  hosts,
  feeders,
  storageMode,
}: HostPortalPlaceholderProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[var(--volti-emerald)]">
            Workspace C · Homeowner & Campus Supply Registry
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--volti-ink)] sm:text-3xl text-balance">
            Solar Homeowner & Campus Host Portal
          </h1>
        </div>
        <p className="text-sm text-[var(--volti-ink-muted)]">
          NEPRA 2026 Buyback: <span className="font-mono-tabular font-semibold text-[var(--volti-ink)]">Rs 8.13/kWh</span> · Data:{' '}
          <span className="font-semibold text-[var(--volti-ink)]">
            {storageMode === 'supabase'
              ? 'Supabase Postgres'
              : storageMode === 'in_memory_fallback'
                ? 'In-Memory Seed'
                : 'Loading'}
          </span>
        </p>
      </div>

      {/* Seeded DISCO Feeder Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {feeders.map((feeder) => {
          const statusColor =
            feeder.current_status === 'online'
              ? 'text-[var(--volti-emerald)]'
              : feeder.current_status === 'voltage_sag'
                ? 'text-[var(--volti-amber)]'
                : 'text-[var(--volti-crimson)]';
          const statusLabel =
            feeder.current_status === 'online'
              ? 'Online'
              : feeder.current_status === 'voltage_sag'
                ? 'Voltage Sag'
                : 'Outage Active';

          return (
            <div
              key={feeder.feeder_code}
              className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tabular text-xs font-bold text-[var(--volti-ink)]">
                  {feeder.feeder_code} · {feeder.disco_name}
                </span>
                <span className={`text-xs font-semibold ${statusColor}`}>
                  {statusLabel}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-[var(--volti-ink-muted)] truncate">
                {feeder.zone_name}
              </p>
              <p className="mt-2 font-mono-tabular text-sm font-semibold text-[var(--volti-ink)]">
                {feeder.ambient_temp_c.toFixed(1)} °C ambient
              </p>
            </div>
          );
        })}
      </div>

      {/* Host List Table (Read-only placeholder in Prompt 1) */}
      <div className="overflow-hidden rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--volti-border)] px-6 py-4">
          <h2 className="font-display text-base font-bold text-[var(--volti-ink)]">
            Seeded Solar Host Outlets ({hosts.length})
          </h2>
          <span className="text-xs text-[var(--volti-ink-muted)]">
            Outlet controls & live payouts wire in Prompt 4
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--volti-border)] bg-[var(--volti-surface-alt)] text-xs font-semibold text-[var(--volti-ink-muted)]">
                <th className="px-6 py-3">Host & Zone</th>
                <th className="px-4 py-3">Feeder</th>
                <th className="px-4 py-3">Inverter Class</th>
                <th className="px-4 py-3 text-right">Surplus</th>
                <th className="px-4 py-3 text-right">Rate</th>
                <th className="px-4 py-3 text-right">Max Safe</th>
                <th className="px-6 py-3 text-right">Earthing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--volti-border)]">
              {hosts.map((host) => {
                const isHybrid = host.inverter_type === 'hybrid_storage';
                const feederStatus = host.feeder?.current_status ?? 'online';

                return (
                  <tr
                    key={host.id}
                    className="transition-colors hover:bg-[var(--volti-surface-alt)]/60"
                  >
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-[var(--volti-ink)]">
                        {host.host_name}
                      </p>
                      <p className="text-xs text-[var(--volti-ink-muted)]">
                        {host.zone_area} · {host.city}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-mono-tabular text-xs font-semibold text-[var(--volti-ink)]">
                        {host.feeder_code}
                      </span>
                      <p
                        className={`text-xs font-medium ${
                          feederStatus === 'outage'
                            ? 'text-[var(--volti-crimson)]'
                            : feederStatus === 'voltage_sag'
                              ? 'text-[var(--volti-amber)]'
                              : 'text-[var(--volti-ink-muted)]'
                        }`}
                      >
                        {feederStatus === 'outage'
                          ? 'Feeder Outage'
                          : feederStatus === 'voltage_sag'
                            ? 'Voltage Sag'
                            : 'Feeder Online'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`text-xs font-semibold ${
                          isHybrid
                            ? 'text-[var(--volti-emerald)]'
                            : 'text-[var(--volti-amber)]'
                        }`}
                      >
                        {isHybrid ? 'Hybrid Storage · Safe' : 'Grid-Tied · At Risk'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-tabular font-semibold text-[var(--volti-ink)]">
                      {host.solar_surplus_kw.toFixed(1)} kW
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-tabular font-semibold text-[var(--volti-ink)]">
                      Rs {host.price_per_kwh_pkr.toFixed(0)}/kWh
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-tabular text-[var(--volti-ink)]">
                      {host.max_safe_amps.toFixed(0)} A
                    </td>
                    <td className="px-6 py-3.5 text-right text-xs font-semibold">
                      <span
                        className={
                          host.earthing_verified
                            ? 'text-[var(--volti-emerald)]'
                            : 'text-[var(--volti-crimson)]'
                        }
                      >
                        {host.earthing_verified ? 'Verified' : 'Unverified'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
