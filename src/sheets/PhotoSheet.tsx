import type { View } from '@/lib/view';
import { CameraIcon, ShieldIcon } from '@/components/icons';
import { Sheet } from '@/components/Sheet';

// Port of <sc-if value="{{ shPhoto }}"> in design/Final-P0.dc.html. Reference: 42-sheet-photo.png.
// The file input keeps the prototype's FileReader behavior (pickPhoto in view.ts).
export function PhotoSheet({ v }: { v: View }) {
  return (
    <Sheet label="Profile photo" onClose={v.closeSheet}>
      <div className="between"><h2 className="h2">Profile photo</h2><button type="button" className="link" onClick={v.closeSheet}>Cancel</button></div>
      <div className="avatar" style={{ width: 120, height: 120, fontSize: 40, alignSelf: 'center', backgroundColor: 'var(--ink)', backgroundImage: v.avatarImg, backgroundSize: 'cover', backgroundPosition: 'center', color: 'var(--on-accent)' }}>{v.avatarText}</div>
      <p className="sub" style={{ textAlign: 'center' }}>Classmates see it on your Studio, listings and deals. A clear photo of you builds trust at meetups.</p>
      {v.photoErrOn && (<div role="alert" className="meta" style={{ color: 'var(--danger)', fontWeight: 600, textAlign: 'center' }}>{v.photoErr}</div>)}
      <label className="btn" style={{ cursor: 'pointer', position: 'relative' }}><CameraIcon size={22} /> Choose from your device<input type="file" accept="image/*" onChange={v.pickPhoto} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%' }} /></label>
      <button type="button" className="ghost" style={{ minHeight: 52, fontSize: 16 }} onClick={v.samplePhoto}>Use a sample photo</button>
      {v.hasPhoto && (<button type="button" className="link" onClick={v.removePhoto} style={{ alignSelf: 'center', color: 'var(--danger)' }}>Remove photo</button>)}
      <div className="meta row" style={{ justifyContent: 'center' }}><ShieldIcon size={16} /> Only verified CUNY students can see it. JPG or PNG, up to 5 MB.</div>
    </Sheet>
  );
}
