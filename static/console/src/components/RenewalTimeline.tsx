import React from "react";

export interface TimelineAuditItem {
  contractId: string;
  vendorName: string;
  ownerTeam: string;
  overchargeUsd: string;
  overchargeCents: number;
  exceedsCap: boolean;
  deadline: {
    optOutDeadlineIso: string;
    renewalDateIso: string;
    daysUntilCutoff: number;
    trapLevel: "LOCKED_IN" | "CRITICAL_TRAP" | "WARNING" | "SAFE";
  };
}

interface RenewalTimelineProps {
  audits: TimelineAuditItem[];
  selectedContractId: string;
  onSelectContract: (contractId: string) => void;
}

const TRAP_COLORS: Record<TimelineAuditItem["deadline"]["trapLevel"], string> = {
  LOCKED_IN: "#7f1d1d",
  CRITICAL_TRAP: "#dc2626",
  WARNING: "#d97706",
  SAFE: "#059669",
};

const TRAP_LABELS: Record<TimelineAuditItem["deadline"]["trapLevel"], string> = {
  LOCKED_IN: "LOCKED IN",
  CRITICAL_TRAP: "CRITICAL",
  WARNING: "WATCH",
  SAFE: "SAFE",
};

export const RenewalTimeline: React.FC<RenewalTimelineProps> = ({
  audits,
  selectedContractId,
  onSelectContract,
}) => {
  const ordered = [...audits].sort(
    (a, b) => a.deadline.daysUntilCutoff - b.deadline.daysUntilCutoff,
  );
  const rowHeight = 38;
  const topPad = 32;
  const width = 860;
  const height = topPad + ordered.length * rowHeight + 22;
  const labelW = 190;
  const rightPad = 230;
  const trackW = width - labelW - rightPad;

  const mapDayToX = (days: number): number => {
    const clamped = Math.max(-5, Math.min(75, days));
    return labelW + ((clamped + 5) / 80) * trackW;
  };

  const todayX = mapDayToX(0);
  const critX = mapDayToX(14);
  const warnX = mapDayToX(45);

  return (
    <svg
      className="timeline-svg"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Contract opt-out deadline countdown timeline"
    >
      <rect x={labelW} y={topPad - 8} width={todayX - labelW} height={height - topPad - 12} fill="#fef2f2" opacity={0.65} />
      <rect x={todayX} y={topPad - 8} width={critX - todayX} height={height - topPad - 12} fill="#fee2e2" opacity={0.55} />
      <rect x={critX} y={topPad - 8} width={warnX - critX} height={height - topPad - 12} fill="#fef3c7" opacity={0.55} />
      <rect x={warnX} y={topPad - 8} width={labelW + trackW - warnX} height={height - topPad - 12} fill="#ecfdf5" opacity={0.55} />

      {[
        { d: 0, label: "Today (0d)" },
        { d: 14, label: "14d Crit" },
        { d: 45, label: "45d Watch" },
        { d: 75, label: "75d+" },
      ].map((tick) => {
        const x = mapDayToX(tick.d);
        return (
          <g key={tick.d}>
            <line
              x1={x}
              y1={topPad - 12}
              x2={x}
              y2={height - 14}
              stroke="#94a3b8"
              strokeDasharray={tick.d === 0 ? undefined : "3 3"}
              strokeWidth={tick.d === 0 ? 1.5 : 1}
            />
            <text x={x} y={14} textAnchor="middle" fontSize="10" fontWeight="600" fill="#475569">
              {tick.label}
            </text>
          </g>
        );
      })}

      {ordered.map((item, idx) => {
        const y = topPad + idx * rowHeight + 18;
        const xEnd = mapDayToX(item.deadline.daysUntilCutoff);
        const color = TRAP_COLORS[item.deadline.trapLevel];
        const isSelected = item.contractId === selectedContractId;
        const barStart = Math.min(todayX, xEnd);
        const barWidth = Math.max(8, Math.abs(xEnd - todayX));

        return (
          <g
            key={item.contractId}
            onClick={() => onSelectContract(item.contractId)}
            style={{ cursor: "pointer" }}
          >
            <rect
              x={4}
              y={y - 16}
              width={width - 8}
              height={32}
              rx={6}
              fill={isSelected ? "#eff6ff" : "transparent"}
              stroke={isSelected ? "#2563eb" : "transparent"}
              strokeWidth={1.2}
            />
            <text x={12} y={y - 2} fontSize="11.5" fontWeight="700" fill="#0f172a">
              {item.vendorName}
            </text>
            <text x={12} y={y + 11} fontSize="10" fill="#64748b">
              {item.ownerTeam} | {item.deadline.optOutDeadlineIso}
            </text>

            <rect
              x={barStart}
              y={y - 6}
              width={barWidth}
              height={10}
              rx={5}
              fill={color}
              opacity={0.28}
            />
            <circle cx={xEnd} cy={y - 1} r={6} fill={color} stroke="#ffffff" strokeWidth={1.5} />

            <text
              x={labelW + trackW + 10}
              y={y + 3}
              fontSize="10.5"
              fontWeight="700"
              fill={color}
            >
              {item.deadline.daysUntilCutoff}d | {TRAP_LABELS[item.deadline.trapLevel]}
              {item.exceedsCap ? ` (${item.overchargeUsd})` : ""}
            </text>
          </g>
        );
      })}
    </svg>
  );
};
