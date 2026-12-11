import React, { lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "./components/layout/AppLayout";

const DashboardPage = lazy(() =>
  import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage }))
);
const RulesPage = lazy(() =>
  import("./pages/RulesPage").then((m) => ({ default: m.RulesPage }))
);
const PlayersPage = lazy(() =>
  import("./pages/PlayersPage").then((m) => ({ default: m.PlayersPage }))
);
const PlayerProfilePage = lazy(() =>
  import("./pages/PlayerProfilePage").then((m) => ({ default: m.PlayerProfilePage }))
);
const ComparePage = lazy(() =>
  import("./pages/ComparePage").then((m) => ({ default: m.ComparePage }))
);
const TeamsPage = lazy(() =>
  import("./pages/TeamsPage").then((m) => ({ default: m.TeamsPage }))
);
const TeamDetailPage = lazy(() =>
  import("./pages/TeamDetailPage").then((m) => ({ default: m.TeamDetailPage }))
);
const SeasonsPage = lazy(() =>
  import("./pages/SeasonsPage").then((m) => ({ default: m.SeasonsPage }))
);
const LeadersPage = lazy(() =>
  import("./pages/LeadersPage").then((m) => ({ default: m.LeadersPage }))
);
const MLAnalyticsPage = lazy(() =>
  import("./pages/MLAnalyticsPage").then((m) => ({ default: m.MLAnalyticsPage }))
);

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true }}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/rules" element={<RulesPage />} />
          <Route path="/players" element={<PlayersPage />} />
          <Route path="/players/:gsisId" element={<PlayerProfilePage />} />
          <Route path="/compare" element={<ComparePage />} />
          <Route path="/teams" element={<TeamsPage />} />
          <Route path="/teams/:teamAbbr" element={<TeamDetailPage />} />
          <Route path="/seasons" element={<SeasonsPage />} />
          <Route path="/leaders" element={<LeadersPage />} />
          <Route path="/ml" element={<MLAnalyticsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
