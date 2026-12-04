"use client";
import type { PanelRole } from "@/lib/paneles";
import { useDashboard } from "./dashboard/useDashboard";
import DashboardSidebar from "./dashboard/DashboardSidebar";
import DashboardHeader from "./dashboard/DashboardHeader";
import DashboardContent from "./dashboard/DashboardContent";
import Workspace from "./Workspace";
import PublicFooter from "@/components/General-frames/PublicFooter";
import styles from "./UserDashboard.module.css";

export default function UserDashboard({ role }: { role: PanelRole }) {
  const {
    modules,
    data,
    error,
    notice,
    loading,
    section,
    tab,
    branch,
    setBranch,
    selectsActiveBranch,
    needsActiveBranch,
    switchingBranch,
    mobileOpen,
    setMobileOpen,
    expanded,
    current,
    activeTabLabel,
    title,
    navigate,
    mutate,
    logout,
    retryLoad,
    refreshData,
    toggleSection,
  } = useDashboard(role);

  return (
    <div className={styles.shell}>
      <div className={styles.layout}>
        <a className={styles.skip} href="#workspace">
          Saltar al contenido
        </a>
        <DashboardSidebar
          modules={modules}
          section={section}
          tab={tab}
          mobileOpen={mobileOpen}
          expanded={expanded}
          onClose={() => setMobileOpen(false)}
          onToggleSection={toggleSection}
          navigate={navigate}
          logout={logout}
        />
        <div className={styles.main}>
          <DashboardHeader
            role={role}
            title={title}
            user={data?.usuario}
            showAlerts={modules.some((m) => m.id === "notificaciones")}
            onOpenMenu={() => setMobileOpen(true)}
            navigate={navigate}
          />
          <DashboardContent
            data={data}
            role={role}
            current={current}
            title={title}
            section={section}
            tab={tab}
            branch={branch}
            selectsActiveBranch={selectsActiveBranch}
            needsActiveBranch={needsActiveBranch}
            notice={notice}
            error={error}
            loading={loading}
            switchingBranch={switchingBranch}
            onBranchChange={(event) => void setBranch(event.target.value)}
            onRefresh={retryLoad}
            navigate={navigate}
          >
            {data && (
              <Workspace
                key={`${section}-${tab}-${branch}`}
                data={data}
                section={section}
                tab={tab}
                tabTitle={activeTabLabel}
                branch={branch}
                mutate={mutate}
                navigate={navigate}
                refreshData={refreshData}
              />
            )}
          </DashboardContent>
        </div>
      </div>
      <PublicFooter variant="sgap" />
    </div>
  );
}
