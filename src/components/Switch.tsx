// The prototype's switch: <button type="button" class="sw" role="switch" aria-checked="{{ on }}" aria-label="…" onClick="{{ toggle }}"><span></span></button>
// Used by Notifications, Settings, ManageListing and the Report sheet.
export function Switch({ on, label, onClick }: { on: string; label: string; onClick: () => void }) {
  return <button type="button" className="sw" role="switch" aria-checked={on === 'true'} aria-label={label} onClick={onClick}><span></span></button>;
}
