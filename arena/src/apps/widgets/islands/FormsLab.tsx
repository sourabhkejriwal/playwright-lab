import { ready } from './ui';
import { PreferencesForm } from './FormControls';
import { CopyLink, HoverMenu, PhoneTooltip, Shortcuts } from './FormExtras';

function FormsLab() {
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

export default ready(FormsLab);
