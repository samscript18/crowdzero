/** Abstract diagrams explain the product; they contain no market measurements. */
export function EvidenceArt({ variant = "overview" }: { variant?: string }) {
  const kind = [
    "traders",
    "following",
    "reputation",
    "account",
    "settings",
  ].includes(variant)
    ? "reputation"
    : ["exposure", "my-exposure", "watchlist"].includes(variant)
      ? "exposure"
      : ["proof", "methodology", "security"].includes(variant)
        ? "proof"
        : [
              "reports",
              "saved",
              "notifications",
              "alerts",
              "intelligence",
            ].includes(variant)
          ? "intelligence"
          : "consensus";
  return (
    <div className={`evidence-art art-${kind}`} aria-hidden="true">
      <div className="art-grid" />
      <svg viewBox="0 0 400 260" fill="none">
        <defs>
          <linearGradient
            id={`art-${variant}`}
            x1="0"
            y1="0"
            x2="400"
            y2="260"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#d5fa87" />
            <stop offset="1" stopColor="#6ebba8" />
          </linearGradient>
        </defs>
        {kind === "exposure" ? (
          <>
            {[
              [70, 70],
              [200, 40],
              [330, 80],
              [100, 210],
              [290, 210],
            ].map(([x, y], i) => (
              <g key={i}>
                <path className="art-path" d={`M200 130 L${x} ${y}`} />
                <circle className="art-node" cx={x} cy={y} r={16 + i * 2} />
                <circle cx={x} cy={y} r="4" fill="#d5fa87" />
              </g>
            ))}
            <circle className="art-halo" cx="200" cy="130" r="46" />
            <circle className="art-node" cx="200" cy="130" r="25" />
          </>
        ) : kind === "reputation" ? (
          <>
            {[80, 115, 150, 185].map((y, i) => (
              <g key={y}>
                <circle className="art-node" cx="65" cy={y} r="10" />
                <path className="art-path" d={`M90 ${y} H${230 + i * 25}`} />
                <circle cx={230 + i * 25} cy={y} r="4" fill="#d5fa87" />
              </g>
            ))}
            <circle className="art-halo" cx="290" cy="95" r="50" />
            <path className="art-check" d="m267 95 15 15 29-32" />
          </>
        ) : kind === "proof" ? (
          <>
            {[60, 100, 140, 180, 220].map((y) => (
              <path key={y} className="art-rule" d={`M40 ${y} H360`} />
            ))}
            <path
              className="art-trace"
              stroke={`url(#art-${variant})`}
              d="M40 195 80 170 120 185 160 125 200 140 240 80 280 100 320 50 360 65"
            />
            <path
              className="art-path art-baseline"
              d="M40 195 80 185 120 175 160 165 200 155 240 145 280 135 320 125 360 115"
            />
          </>
        ) : kind === "intelligence" ? (
          <>
            {[0, 1, 2].map((i) => (
              <g key={i} className={`art-document art-document-${i}`}>
                <rect
                  x={65 + i * 35}
                  y={40 + i * 26}
                  width="205"
                  height="135"
                  rx="12"
                  className="art-node"
                />
                <path
                  className="art-path"
                  d={`M${90 + i * 35} ${75 + i * 26} h100 M${90 + i * 35} ${95 + i * 26} h150 M${90 + i * 35} ${115 + i * 26} h120`}
                />
              </g>
            ))}
          </>
        ) : (
          <>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <g
                key={i}
                className="art-bar"
                style={{ animationDelay: `${i * 0.12}s` }}
              >
                <rect
                  x={44 + i * 37}
                  y={130 - (i % 4) * 22}
                  width="14"
                  height={35 + (i % 4) * 22}
                  rx="4"
                  fill="#d5fa87"
                />
                <rect
                  x={61 + i * 37}
                  y={130 + (i % 3) * 7}
                  width="9"
                  height={40 - (i % 3) * 7}
                  rx="3"
                  fill="#74aa99"
                  opacity=".55"
                />
              </g>
            ))}
            <path className="art-rule" d="M25 130 H380" />
          </>
        )}
      </svg>
      <span className="art-caption">
        CROWDZERO /{" "}
        {
          (
            {
              reputation: "TRADER RECORDS",
              exposure: "SHARED RISKS",
              proof: "PAST RESULTS",
              intelligence: "MARKET UPDATES",
              consensus: "TRADER VIEWS",
            } as Record<string, string>
          )[kind]
        }
        <span>ILLUSTRATION</span>
      </span>
    </div>
  );
}
