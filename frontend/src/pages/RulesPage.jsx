import React from "react";
import { BarChart2, BookOpen, Calendar, Info, Shield, Trophy } from "lucide-react";
import { POSITION_GROUPS_BY_UNIT, UNIT_ORDER } from "../utils/positionRoles";

const SCORING_RULES = [
  {
    name: "TD — Touchdown",
    points: "6 pts (points)",
    desc: "Running or catching the ball inside the opponent's end zone (the scoring area at each end of the field).",
  },
  {
    name: "PAT — Point After Touchdown (Extra Point)",
    points: "1 pt (point)",
    desc: "Kicking the ball through the goalposts right after scoring a Touchdown (TD).",
  },
  {
    name: "2PT — Two-Point Conversion",
    points: "2 pts (points)",
    desc: "Running or passing the ball into the end zone from the 2-yard line after a Touchdown (TD) instead of kicking a PAT.",
  },
  {
    name: "FG — Field Goal",
    points: "3 pts (points)",
    desc: "Kicking the ball through the goalposts during a normal offensive drive (usually on 4th down when close enough).",
  },
  {
    name: "Safety",
    points: "2 pts (points)",
    desc: "Awarded to the defense when they tackle an offensive ball carrier inside the offense's own end zone.",
  },
];

const METRICS_GUIDE = [
  {
    title: "Games with Recorded Stats",
    definition:
      "Distinct games where a player recorded at least one official statistic (pass, rush, target, tackle, or kick).",
    example:
      "Example: If a player plays 10 snaps (plays) with 0 targets and 0 tackles, that game is not counted here.",
  },
  {
    title: "Y/A — Yards per Attempt",
    definition: "Average passing yards gained for each pass thrown.",
    example:
      "Example: 300 passing yards ÷ 30 pass attempts = 10.0 Yards per Attempt (Y/A).",
  },
  {
    title: "Comp % — Completion Percentage",
    definition: "Percentage of thrown passes that are caught by a teammate.",
    example:
      "Example: 21 completions ÷ 30 pass attempts = 70.0% Completion Percentage (Comp %).",
  },
  {
    title: "Catch Rate (%)",
    definition:
      "Percentage of passes thrown toward a receiver (targets) that result in a catch (reception).",
    example: "Example: 7 receptions ÷ 10 targets = 70.0% Catch Rate.",
  },
  {
    title: "TD / INT — Touchdowns vs. Interceptions",
    definition:
      "Touchdowns (TD) measure scoring plays; Interceptions (INT) are passes caught by the opposing defense.",
    example:
      "Example: 30 passing Touchdowns (TD) and 6 Interceptions (INT) is a strong 5-to-1 ratio.",
  },
  {
    title: "Win % — Win Percentage",
    definition:
      "Share of games won, where a tied game counts as half a win (0.5).",
    example:
      "Example: 7 wins, 8 losses, 1 tie = (7 + 0.5) ÷ 16 = 46.9% Win Percentage (Win %).",
  },
];

export function RulesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          NFL (National Football League) Information &amp; Rules Guide
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          A simple guide to NFL (National Football League) games, player positions, and performance statistics.
        </p>
      </div>

      {/* Beginner-Friendly NFL Overview */}
      <section
        id="nfl-overview"
        className="rounded-xl border border-blue-200 bg-blue-50/50 p-5 shadow-xs"
      >
        <div className="flex items-center gap-2.5 text-blue-800">
          <Info className="h-5 w-5" />
          <h3 className="text-base font-semibold text-slate-900">
            What is the NFL (National Football League)?
          </h3>
        </div>
        <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
          The <strong>NFL (National Football League)</strong> is the top professional American football league in the United States, featuring <strong>32 teams</strong> divided into two conferences: the <strong>AFC (American Football Conference)</strong> and the <strong>NFC (National Football Conference)</strong>. Each season runs from September to February—starting with a 17-game <strong>Regular Season (REG)</strong> (plus 1 rest week called a <strong>Bye Week</strong>) and ending with single-elimination <strong>Playoffs (POST)</strong> and the <strong>Super Bowl (SB)</strong> championship.
        </p>
        <p className="mt-2 text-sm leading-relaxed text-slate-700">
          During a game, <strong>11 players per team</strong> are on the field at a time across three specialized units: <strong>Offense</strong> (tries to advance the ball and score), <strong>Defense</strong> (tries to stop the offense or take the ball away), and <strong>Special Teams (SPEC)</strong> (handles kicks, field goals, and punts).
        </p>
      </section>

      {/* Game Structure & Season/Playoffs */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section
          id="game-structure"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center gap-2.5 text-blue-800">
            <BookOpen className="h-5 w-5" />
            <h3 className="text-base font-semibold text-slate-900">
              Game Structure &amp; Downs
            </h3>
          </div>
          <ul className="mt-3 space-y-2 text-sm text-slate-600">
            <li>• Every NFL (National Football League) game has four <strong>15-minute quarters</strong> (60 minutes of game clock, plus halftime).</li>
            <li>• The offense gets <strong>4 downs (chances)</strong> to move the ball at least <strong>10 yards</strong> down the field.</li>
            <li>• Gaining 10 or more yards resets the count to a fresh <strong>1st Down</strong> (1st &amp; 10).</li>
            <li>• On <strong>4th down</strong>, teams usually <strong>punt</strong> (kick the ball far away to push the opponent back) or try a <strong>Field Goal (FG)</strong> if close enough.</li>
            <li>• A <strong>Sack</strong> happens when the defense tackles the Quarterback (QB) behind the starting line (line of scrimmage) before a pass is thrown.</li>
            <li>• If tied after 4 quarters, a short <strong>Overtime (OT)</strong> period decides the winner (or ends in a rare Regular Season tie).</li>
          </ul>
        </section>

        <section
          id="season-playoffs"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center gap-2.5 text-blue-800">
            <Calendar className="h-5 w-5" />
            <h3 className="text-base font-semibold text-slate-900">
              Season &amp; Playoffs
            </h3>
          </div>
          <ul className="mt-3 space-y-2 text-sm text-slate-600">
            <li>• The league has <strong>32 teams</strong> split into the <strong>AFC (American Football Conference)</strong> and <strong>NFC (National Football Conference)</strong>.</li>
            <li>• <strong>REG — Regular Season:</strong> Each team plays 17 games (16 games before 2021) over 18 weeks to qualify for the playoffs.</li>
            <li>• <strong>POST — Post Season (Playoffs):</strong> Single-elimination rounds — <strong>WC (Wild Card)</strong>, <strong>DIV (Divisional Round)</strong>, and <strong>CON (Conference Championship)</strong>.</li>
            <li>• <strong>SB — Super Bowl:</strong> The AFC (American Football Conference) champion plays the NFC (National Football Conference) champion for the NFL championship.</li>
          </ul>
        </section>
      </div>

      {/* Scoring */}
      <section
        id="scoring-rules"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="flex items-center gap-2.5 text-blue-800">
          <Trophy className="h-5 w-5" />
          <h3 className="text-base font-semibold text-slate-900">
            How Points Are Scored
          </h3>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {SCORING_RULES.map((rule) => (
            <div key={rule.name} className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-xs font-semibold uppercase text-blue-800">{rule.points}</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{rule.name}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{rule.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Positions by Unit: Offense, Defense, Special Teams */}
      <section
        id="player-positions"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="flex items-center gap-2.5 text-blue-800">
          <Shield className="h-5 w-5" />
          <h3 className="text-base font-semibold text-slate-900">
            Player Positions by Unit (Offense, Defense &amp; Special Teams)
          </h3>
        </div>

        <div className="mt-4 space-y-6">
          {UNIT_ORDER.map((unit) => (
            <div key={unit} className="space-y-3">
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    unit === "Offense"
                      ? "bg-blue-50 text-blue-800"
                      : unit === "Defense"
                      ? "bg-slate-100 text-slate-800"
                      : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {unit}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {POSITION_GROUPS_BY_UNIT[unit].map((pos) => (
                  <div
                    key={pos.group}
                    className="rounded-lg border border-slate-200 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900">
                        {pos.group} — {pos.name}
                      </p>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {pos.responsibility}
                    </p>
                    {pos.keyStats.length > 0 && (
                      <div className="mt-2.5 border-t border-slate-100 pt-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Key Tracked Stats
                        </p>
                        <p className="mt-0.5 text-xs text-slate-700">
                          {pos.keyStats.join(" · ")}
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-blue-100 bg-blue-50/70 p-3.5 text-xs text-slate-700">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
          <p>
            <strong>Available vs. Untracked Statistics:</strong> This platform tracks official passing, rushing, receiving, defensive tackles, sacks, Interceptions (INT), Passes Defended (PD), and placekicking—Field Goals (FG) and Extra Points (PAT – Point After Touchdown). Offensive Line (OL) blocking grades, snap counts, punting yards, and kick/punt return yards are not included in the historical box-score dataset.
          </p>
        </div>
      </section>

      {/* Analytics Metrics Explained */}
      <section
        id="metrics-guide"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="flex items-center gap-2.5 text-blue-800">
          <BarChart2 className="h-5 w-5" />
          <h3 className="text-base font-semibold text-slate-900">
            Analytics Metrics Explained (With Simple Examples)
          </h3>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {METRICS_GUIDE.map((item) => (
            <div key={item.title} className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
              <p className="text-sm font-semibold text-slate-900">{item.title}</p>
              <p className="mt-1 text-xs text-slate-600">{item.definition}</p>
              <p className="mt-2 rounded bg-white px-2.5 py-1.5 text-xs font-medium text-blue-900 border border-blue-100">
                {item.example}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
