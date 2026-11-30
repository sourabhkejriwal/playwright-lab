import { PreferencesForm } from './FormControls';
import { CopyLink, HoverMenu, PhoneTooltip, Shortcuts } from './FormExtras';

export default function FormsLab() {
  return (
    <>
      <PreferencesForm />
      <div className="grid gap-5 md:grid-cols-2">
        <HoverMenu />
        <PhoneTooltip />
        <CopyLink />
        <Shortcuts />
      </div>
    </>
  );
}
