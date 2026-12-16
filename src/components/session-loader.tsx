import { BrandMark } from "./brand-mark";
import { ShieldCheck } from "lucide-react";

export function SessionLoader({
  inline = false,
  title = "Getting your workspace ready",
  description = "Making sure you’re signed in and loading your saved work.",
}: {
  inline?: boolean;
  title?: string;
  description?: string;
}) {
  if (inline)
    return (
      <div className="session-loading-inline" role="status" aria-busy="true">
        <span className="session-loading-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span>{title}</span>
      </div>
    );
  return (
    <div className="session-loading-stage" role="status" aria-busy="true">
      <div className="session-loading-card">
        <div className="session-loading-brand">
          <BrandMark />
          <span>
            CROWDZERO<small>YOUR MARKET WORKSPACE</small>
          </span>
        </div>
        <div className="session-loading-preview" aria-hidden="true">
          <div className="session-preview-avatar">
            <ShieldCheck size={25} />
          </div>
          <div className="session-preview-lines">
            <span />
            <span />
          </div>
          <div className="session-preview-badge" />
        </div>
        <h2>{title}</h2>
        <p>{description}</p>
        <div className="session-loading-track" aria-hidden="true">
          <span />
        </div>
        <span className="session-loading-caption">Thanks for waiting.</span>
      </div>
    </div>
  );
}
