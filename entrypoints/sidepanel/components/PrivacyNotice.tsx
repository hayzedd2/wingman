import type { Settings } from '../../../lib/types';
import { getPreset } from '../../../lib/presets';
import { Button, Card, SectionLabel, cn } from './ui';

interface PrivacyNoticeProps {
  settings: Settings;
  onAcknowledge: () => void;
  onOpenSettings: () => void;
}

export default function PrivacyNotice({
  settings,
  onAcknowledge,
  onOpenSettings,
}: PrivacyNoticeProps) {
  const preset = getPreset(settings.presetId);
  if (settings.acknowledgedWarnings[preset.id]) return null;

  const isGemini = preset.id === 'gemini';

  return (
    <Card className={cn(isGemini && 'border-warm/40 bg-warm/[0.04]')}>
      <div className="min-w-0 flex-1">
        <SectionLabel>{isGemini ? 'Privacy warning' : 'Where your data goes'}</SectionLabel>
        <p className="mt-1 text-sm font-medium leading-snug text-ink">
          {isGemini ? 'Gemini’s free tier may train on your CV.' : `Using ${preset.name}.`}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          {isGemini
            ? preset.warning
            : 'Your CV stays in chrome.storage.local. Only the trimmed CV and job text needed for a request are sent to your chosen provider. There are no accounts, analytics, or telemetry.'}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant={isGemini ? 'danger' : 'primary'} onClick={onAcknowledge}>
            {isGemini ? 'I understand — use Gemini' : 'Understood'}
          </Button>
          <Button size="sm" variant="ghost" onClick={onOpenSettings}>
            Provider settings
          </Button>
        </div>
      </div>
    </Card>
  );
}
