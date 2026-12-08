import { ImageResponse } from 'next/og';
import { SITE } from '@/config/site';
import { syncAvailable } from '@/lib/supabase';

export const alt = `${SITE.name} — ${SITE.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
// The Node build of next/og cannot find its font on Windows; the edge build has no such step.
export const runtime = 'edge';

/** The picture shown when a link to the site is shared: the mark, the name, the line. */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 72,
          color: '#f5f5f3',
          background: 'linear-gradient(180deg, #1d1d20 0%, #050505 62%)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, fontSize: 30 }}>
          <div
            style={{
              position: 'relative',
              width: 60,
              height: 60,
              borderRadius: 60,
              background: '#f5f5f3',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div style={{ width: 26, height: 26, borderRadius: 26, border: '5px solid #050505', marginTop: 6, marginRight: 6 }} />
            <div style={{ position: 'absolute', top: 12, right: 12, width: 11, height: 11, borderRadius: 11, background: '#050505' }} />
          </div>
          <div style={{ display: 'flex' }}>
            Cine<span style={{ color: '#9c9ca1' }}>Sphere</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', fontSize: 124, fontWeight: 700, lineHeight: 1, letterSpacing: -5 }}>
          <div>Stop scrolling.</div>
          <div style={{ color: '#8c8c91' }}>Start watching.</div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 26, color: '#9c9ca1' }}>
          <div>A film for every mood, from 1900 to next month.</div>
          <div>{syncAvailable ? 'Free · sign-in optional' : 'Free · no sign-up'}</div>
        </div>
      </div>
    ),
    size,
  );
}
