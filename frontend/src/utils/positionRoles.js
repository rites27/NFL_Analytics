/**
 * Verified NFL position-group metadata mapped to Offense, Defense, and Special Teams.
 * Uses only the 9 position_group values present in the project database:
 * QB, RB, WR, TE, OL, DL, LB, DB, SPEC.
 */

export const POSITION_ROLES = {
  QB: {
    group: "QB",
    unit: "Offense",
    name: "Quarterback",
    responsibility:
      "Leads the offensive huddle, throws forward passes, and hands the ball off to runners.",
    keyStats: ["Passing Yards", "Passing Touchdowns", "Completion %", "Interceptions"],
    dataAvailable: true,
  },
  RB: {
    group: "RB",
    unit: "Offense",
    name: "Running Back",
    responsibility:
      "Carries the ball on rushing plays, catches short passes, and helps block.",
    keyStats: ["Rushing Yards", "Yards per Carry", "Rushing Touchdowns", "Receptions"],
    dataAvailable: true,
  },
  WR: {
    group: "WR",
    unit: "Offense",
    name: "Wide Receiver",
    responsibility:
      "Runs pass routes downfield to catch throws from the Quarterback.",
    keyStats: ["Receptions", "Receiving Yards", "Catch Rate %", "Receiving Touchdowns"],
    dataAvailable: true,
  },
  TE: {
    group: "TE",
    unit: "Offense",
    name: "Tight End",
    responsibility:
      "Lines up near the offensive line to both block for runners and catch passes.",
    keyStats: ["Receptions", "Receiving Yards", "Catch Rate %", "Receiving Touchdowns"],
    dataAvailable: true,
  },
  OL: {
    group: "OL",
    unit: "Offense",
    name: "Offensive Line",
    responsibility:
      "Five blockers who protect the Quarterback and create running lanes for Running Backs.",
    keyStats: ["Roster & Season History Only (Blocking stats not tracked)"],
    dataAvailable: false,
  },
  DL: {
    group: "DL",
    unit: "Defense",
    name: "Defensive Line",
    responsibility:
      "Battles at the line of scrimmage to stop runs and pressure or sack the Quarterback.",
    keyStats: ["Solo Tackles", "Assisted Tackles", "Sacks"],
    dataAvailable: true,
  },
  LB: {
    group: "LB",
    unit: "Defense",
    name: "Linebacker",
    responsibility:
      "Defends both the run and short passes while making tackles across the middle of the field.",
    keyStats: ["Solo Tackles", "Sacks", "Interceptions", "Passes Defended"],
    dataAvailable: true,
  },
  DB: {
    group: "DB",
    unit: "Defense",
    name: "Defensive Back",
    responsibility:
      "Covers Wide Receivers and Tight Ends to break up or intercept passes and make open-field tackles.",
    keyStats: ["Solo Tackles", "Interceptions", "Passes Defended"],
    dataAvailable: true,
  },
  SPEC: {
    group: "SPEC",
    unit: "Special Teams",
    name: "Special Teams",
    responsibility:
      "Handles kicking plays such as Field Goals and Extra Points (Kickers), as well as punts and kicks.",
    keyStats: ["Field Goals Made / Attempted", "Field Goal %", "Extra Points Made / Attempted"],
    dataAvailable: true,
  },
};

export const UNIT_ORDER = ["Offense", "Defense", "Special Teams"];

export const POSITION_GROUPS_BY_UNIT = {
  Offense: [
    POSITION_ROLES.QB,
    POSITION_ROLES.RB,
    POSITION_ROLES.WR,
    POSITION_ROLES.TE,
    POSITION_ROLES.OL,
  ],
  Defense: [POSITION_ROLES.DL, POSITION_ROLES.LB, POSITION_ROLES.DB],
  "Special Teams": [POSITION_ROLES.SPEC],
};

export function getPositionRole(positionGroup) {
  if (!positionGroup) {
    return {
      group: "N/A",
      unit: "Unspecified",
      name: "Unspecified Position",
      responsibility: "Player position group is not specified in the roster record.",
      keyStats: [],
      dataAvailable: false,
    };
  }
  const normalized = String(positionGroup).trim().toUpperCase();
  return (
    POSITION_ROLES[normalized] || {
      group: normalized,
      unit: "Unspecified",
      name: normalized,
      responsibility: "NFL roster position.",
      keyStats: [],
      dataAvailable: false,
    }
  );
}
