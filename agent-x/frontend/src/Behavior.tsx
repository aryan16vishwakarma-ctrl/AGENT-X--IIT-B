import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar,
  ResponsiveContainer,
} from "recharts";
import { Activity, ShieldAlert, ShieldCheck } from "lucide-react";
import type { Item } from "./api";

export default function Behavior({ records }: { records: Item[] }) {
  const last = records.find((r) => r.body.risk.requests60s !== undefined);
  if (!last)
    return (
      <section className="panel">
        <h2>
          <Activity />
          Behaviour profile
        </h2>
        <p>
          Send an authorized request to capture its behavioural measurements.
        </p>
      </section>
    );

  const risk = last.body.risk;
  const isReview = risk.category === "review";
  const data = [
    { name: "Request rate", value: risk.requests60s },
    { name: "Denials", value: risk.recentDenials },
    { name: "Resource changes", value: risk.resourceChanges },
  ];

  return (
    <section className="panel">
      <div className="panelhead">
        <h2>
          <Activity />
          Behaviour profile
        </h2>
        <span className={"chip " + (isReview ? "held" : "")}>
          {isReview ? <ShieldAlert size={13} /> : <ShieldCheck size={13} />}
          {isReview ? "ANOMALY SHIELD ACTIVE" : "PERIMETER NOMINAL"}
        </span>
      </div>
      <div className="profile">
        <ResponsiveContainer width="100%" height={210}>
          <RadarChart data={data} outerRadius="64%">
            <PolarGrid stroke="#2B3B2D" />
            <PolarAngleAxis
              dataKey="name"
              tick={{ fill: "#B9CCB5", fontSize: 12 }}
            />
            <Radar
              dataKey="value"
              stroke={isReview ? "#00E5FF" : "#00FF66"}
              fill={isReview ? "#00E5FF" : "#00FF66"}
              fillOpacity={0.24}
            />
          </RadarChart>
        </ResponsiveContainer>
        <div>
          <strong>
            {isReview ? "Owner review recommended" : "Within normal range"}
          </strong>
          <small>Latest evaluated request · preceding 60 seconds</small>
          {data.map((x) => (
            <p key={x.name}>
              {x.name}: <b>{x.value}</b>
            </p>
          ))}
          <small>
            Model confidence: {risk.confidencePct}% · score{" "}
            {risk.scoreBps / 10000}
          </small>
        </div>
      </div>
    </section>
  );
}
