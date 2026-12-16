import type { ReactNode } from "react";
import { Radio, Users } from "lucide-react";
export function Empty({
  title = "Nothing to show yet",
  text = "This page will update after the first data update is complete.",
  action,
  icon: Icon = Radio,
}: {
  title?: string;
  text?: string;
  action?: ReactNode;
  icon?: typeof Radio;
}) {
  return (
    <div className="empty">
      <span className="empty-icon" aria-hidden="true">
        <Icon size={22} aria-hidden="true" />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}
export function Panel({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title: ReactNode;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      <div className="panel-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
export function Stat({
  label,
  value,
  foot,
  icon: Icon,
}: {
  label: string;
  value: string;
  foot: string;
  icon: typeof Users;
}) {
  return (
    <div className="stat">
      <div className="stat-top">
        {label}
        <Icon size={15} />
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-foot">{foot}</div>
    </div>
  );
}
