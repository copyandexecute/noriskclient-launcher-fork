import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { SegmentedControl } from "../ui/SegmentedControl";

export function MediaSwitch({ active }: { active: "clips" | "screenshots" }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <SegmentedControl
      value={active}
      onChange={(page) => navigate(`/${page}`)}
      options={[
        { value: "clips", label: t("nav.clips") },
        { value: "screenshots", label: t("nav.screenshots") },
      ]}
    />
  );
}
