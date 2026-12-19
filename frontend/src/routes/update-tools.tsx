import { createFileRoute } from "@tanstack/react-router";
import UpdateToolsPage from "@/pages/updateTools";

export const Route = createFileRoute("/update-tools")({
    component: UpdateToolsPage,
});
