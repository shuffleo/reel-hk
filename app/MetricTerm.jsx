import React from "react";
import { Tooltip } from "@lenso/ui";
import { useI18n } from "./i18n";

const metricNames = {
  "Edge density": "edgeDensity",
  "Local contrast": "localContrast",
  IP_EdgeDen: "edgeDensity",
  IP_LocCon: "localContrast",
};

export default function MetricTerm({ metric, local = false, children }) {
  const { t } = useI18n();
  const name = metricNames[metric] ?? (metric === "cosineSimilarity" ? metric : null);
  if (!name) return children;
  const key = local && name === "edgeDensity" ? "localEdgeDensity" : name;
  return (
    <Tooltip.Root toggleable delay={180}>
      <Tooltip.Trigger type="button" data-metric-term="">{children}</Tooltip.Trigger>
      <Tooltip.Content side="top" sideOffset={8} data-metric-tooltip="">
        {t("metric." + key)}
      </Tooltip.Content>
    </Tooltip.Root>
  );
}
