import Card from "../ui/Card";
import type { WorkspaceView } from "../workspace-view";

export default function VistaPaquetes({
  workspace,
}: {
  workspace: WorkspaceView;
}) {
  const { tab, tabTitle, packageTable, packages } = workspace;

  return (
    <Card title={tabTitle}>
      {packageTable(
        packages.filter((p) =>
          tab === "Activos"
            ? p.estado !== "entregado"
            : tab === "Historial"
              ? p.estado === "entregado"
              : true,
        ),
      )}
    </Card>
  );
}
