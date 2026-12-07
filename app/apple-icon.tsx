import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';
// The Node build of next/og cannot find its font on Windows; the edge build has no such step.
export const runtime = 'edge';

/** Home-screen icon: the sphere mark on black. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#050505',
        }}
      >
        <div
          style={{
            position: 'relative',
            width: 124,
            height: 124,
            borderRadius: 124,
            background: '#f5f5f3',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div style={{ width: 52, height: 52, borderRadius: 52, border: '10px solid #050505', marginTop: 12, marginRight: 12 }} />
          <div style={{ position: 'absolute', top: 24, right: 24, width: 24, height: 24, borderRadius: 24, background: '#050505' }} />
        </div>
      </div>
    ),
    size,
  );
}
