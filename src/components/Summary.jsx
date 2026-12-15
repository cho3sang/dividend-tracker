import { Wallet, Coins, CalendarDays, Percent } from "lucide-react";
import { money, percent } from "../lib/format";

export default function Summary({ summary }) {
  const { value, annual, monthly, weightedYield, base, priced, paying, rows } = summary;
  const metrics = [
    ["Market value", money(value), Wallet, "green", priced],
    ["Est. annual income", money(annual), Coins, "blue", paying],
    ["Monthly average", money(monthly), CalendarDays, "violet", paying],
    ["Portfolio yield", percent(weightedYield), Percent, "amber"],
  ];
  return (
    <dl className="metrics">
      {metrics.map(([title, value, Icon, colour, known]) => (
        <div key={title} className="panel metric">
          <dt>
            <span className={"metric-icon " + colour}>
              <Icon size={18} />
            </span>
            {title}
          </dt>
          <dd>
            {value}
            {known !== undefined && <small>{base}</small>}
          </dd>
          {known < rows.length && (
            <span className="muted">
              {known} of {rows.length} included
            </span>
          )}
        </div>
      ))}
    </dl>
  );
}
