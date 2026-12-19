import { createFileRoute } from "@tanstack/react-router";
import HKRPGSystemsPage from "@/pages/hkrpgSystems";

export const Route = createFileRoute("/hkrpg-systems")({
    component: () => <HKRPGSystemsPage />,
});
